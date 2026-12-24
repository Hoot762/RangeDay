import { db } from '../db/database'
import { fclassSchema, prsSchema } from '../schemas/backup'
import type { FClassShoot, PRSMatch } from '../types/models'

type RecordType = 'fclass' | 'prs'
type CloudShoot = Record<string, unknown> & { id: string; recordType: RecordType }
type PendingOperation =
  | { opId: string; type: 'upsert'; record: CloudShoot }
  | { opId: string; type: 'delete'; recordType: RecordType; id: string }
export type SyncStatus = { state: 'local' | 'synced' | 'pending' | 'auth-required'; email?: string }
type ClientConfig = { cloudSyncEnabled?: boolean; apiBasePath?: string }

declare global {
  interface Window { rangeDayConfig?: ClientConfig }
}

const pendingKey = 'cloudPending'
const listeners = new Set<() => void>()
let status: SyncStatus = { state: 'local' }
let syncInProgress: Promise<void> | undefined
let syncAgain = false

function config() {
  const clientConfig = window.rangeDayConfig
  const hostname = location.hostname.toLowerCase()
  const githubPages = hostname === 'github.io' || hostname.endsWith('.github.io')
  const localFile = location.protocol === 'file:'
  const enabled = clientConfig?.cloudSyncEnabled === true && !githubPages && !localFile
  return { enabled, apiBasePath: clientConfig?.apiBasePath || './api' }
}

export function getCloudSyncStatus() { return status }

export function subscribeCloudSyncStatus(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function setStatus(next: SyncStatus) {
  status = next
  listeners.forEach(listener => listener())
}

async function loadPending(): Promise<PendingOperation[]> {
  const value = await db.meta.get(pendingKey)
  if (typeof value?.value !== 'string') return []
  const parsed: unknown = JSON.parse(value.value)
  if (!Array.isArray(parsed) || parsed.some(operation =>
    !operation || typeof operation !== 'object' || typeof operation.opId !== 'string' ||
    (operation.type !== 'upsert' && operation.type !== 'delete') ||
    (operation.type === 'upsert' && (!operation.record || !isRecordType(operation.record.recordType) || typeof operation.record.id !== 'string')) ||
    (operation.type === 'delete' && (!isRecordType(operation.recordType) || typeof operation.id !== 'string'))))
    throw new Error('Pending cloud sync queue is invalid.')
  return parsed as PendingOperation[]
}

async function savePending(operations: PendingOperation[]) {
  await db.meta.put({ key: pendingKey, value: JSON.stringify(operations) })
}

function recordKey(recordType: RecordType, id: string) { return `${recordType}:${id}` }

function isRecordType(value: unknown): value is RecordType {
  return value === 'fclass' || value === 'prs'
}

function apiUrl(path: string) {
  const base = config().apiBasePath.replace(/\/+$/, '')
  return `${base}${path}`
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
    credentials: 'same-origin',
  })
  if (response.redirected) throw Object.assign(new Error('Cloud authentication is required'), { status: 401 })
  return response
}

function recordType(record: CloudShoot): RecordType { return record.recordType }

async function getLocalRecords(): Promise<CloudShoot[]> {
  const [fclasses, prs] = await Promise.all([db.fclassShoots.toArray(), db.prsMatches.toArray()])
  return [
    ...fclasses.filter(row => !row.isSample).map(row => ({ ...row, recordType: 'fclass' as const })),
    ...prs.filter(row => !row.isSample).map(row => ({ ...row, recordType: 'prs' as const })),
  ]
}

async function putLocalRecord(record: CloudShoot) {
  const { recordType: kind, ...data } = record
  if (kind === 'fclass') {
    const parsed = fclassSchema.safeParse(data)
    if (!parsed.success) throw new Error('Invalid F-Class record received from cloud.')
    await db.fclassShoots.put(parsed.data)
  } else {
    const parsed = prsSchema.safeParse(data)
    if (!parsed.success) throw new Error('Invalid PRS record received from cloud.')
    await db.prsMatches.put({ ...parsed.data, weather: parsed.data.weather ?? {}, ammo: parsed.data.ammo ?? {} })
  }
}

async function fetchShootList() {
  const response = await request('/shoots')
  if (!response.ok) throw Object.assign(new Error('Cloud request failed'), { status: response.status })
  const data: unknown = await response.json()
  if (!Array.isArray(data)) throw new Error('Invalid cloud response')
  return data.filter((item): item is CloudShoot =>
    !!item && typeof item === 'object' && typeof item.id === 'string' && isRecordType(item.recordType))
}

async function removeCompleted(opId: string) {
  const current = await loadPending()
  await savePending(current.filter(operation => operation.opId !== opId))
}

async function postRecord(record: CloudShoot) {
  const response = await request('/shoots', { method: 'POST', body: JSON.stringify(record) })
  if (!response.ok) throw Object.assign(new Error('Cloud request failed'), { status: response.status })
}

function isAuthError(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error &&
    ((error as { status: number }).status === 401 || (error as { status: number }).status === 403)
}

function publishFailure(error: unknown, email?: string) {
  if (isAuthError(error)) setStatus({ state: 'auth-required' })
  else setStatus({ state: 'pending', email })
}

async function synchronize() {
  const { enabled } = config()
  if (!enabled) { setStatus({ state: 'local' }); return }
  if (typeof navigator !== 'undefined' && !navigator.onLine) { setStatus({ state: 'pending' }); return }

  let email: string | undefined
  try {
    const me = await request('/me')
    if (me.status === 401 || me.status === 403) {
      setStatus({ state: 'auth-required' })
      return
    }
    if (!me.ok) throw new Error('Could not read account status')
    const account: unknown = await me.json()
    email = account && typeof account === 'object' && 'email' in account && typeof account.email === 'string'
      ? account.email : undefined
    if (!email) { setStatus({ state: 'auth-required' }); return }

    const pending = await loadPending()
    for (const operation of pending) {
      try {
        if (operation.type === 'upsert') await postRecord(operation.record)
        else {
          const response = await request(`/shoots/${encodeURIComponent(operation.id)}`, { method: 'DELETE' })
          if (!response.ok && response.status !== 404) throw Object.assign(new Error('Cloud request failed'), { status: response.status })
        }
        await removeCompleted(operation.opId)
      } catch (error) {
        if (isAuthError(error)) throw error
        setStatus({ state: 'pending', email })
        return
      }
    }

    const [remoteRecords, localRecords] = await Promise.all([fetchShootList(), getLocalRecords()])
    const remoteByKey = new Map(remoteRecords.map(record => [recordKey(recordType(record), record.id), record]))
    const localByKey = new Map(localRecords.map(record => [recordKey(recordType(record), record.id), record]))

    for (const remote of remoteRecords) {
      const local = localByKey.get(recordKey(recordType(remote), remote.id))
      const localDate = typeof local?.updatedAt === 'string' ? Date.parse(local.updatedAt) : NaN
      const remoteDate = typeof remote.updatedAt === 'string' ? Date.parse(remote.updatedAt) : NaN
      if (!local || (Number.isFinite(remoteDate) && (!Number.isFinite(localDate) || remoteDate > localDate)))
        await putLocalRecord(remote)
      else if (Number.isFinite(localDate) && (!Number.isFinite(remoteDate) || localDate > remoteDate))
        await postRecord(local)
    }

    for (const [key, local] of localByKey) {
      if (!remoteByKey.has(key)) await postRecord(local)
    }
    setStatus({ state: 'synced', email })
  } catch (error) {
    publishFailure(error, email)
  }
}

export function syncNow() {
  if (syncInProgress) { syncAgain = true; return syncInProgress }
  syncInProgress = synchronize().finally(() => {
    syncInProgress = undefined
    if (syncAgain) { syncAgain = false; void syncNow() }
  })
  return syncInProgress
}

export function initializeCloudSync() {
  if (config().enabled) void syncNow()
  else setStatus({ state: 'local' })
}

export async function queueShootUpsert(kind: RecordType, shoot: FClassShoot | PRSMatch) {
  if (!config().enabled || shoot.isSample) return
  const record = { ...shoot, recordType: kind } as CloudShoot
  const pending = await loadPending()
  const key = recordKey(kind, shoot.id)
  const withoutSame = pending.filter(operation =>
    operation.type === 'delete' ? recordKey(operation.recordType, operation.id) !== key
      : recordKey(operation.record.recordType, operation.record.id) !== key)
  await savePending([...withoutSame, { opId: crypto.randomUUID(), type: 'upsert', record }])
  setStatus({ state: 'pending', email: status.email })
  void syncNow()
}

export async function queueShootDelete(kind: RecordType, id: string) {
  if (!config().enabled) return
  const pending = await loadPending()
  const key = recordKey(kind, id)
  const withoutSame = pending.filter(operation =>
    operation.type === 'delete' ? recordKey(operation.recordType, operation.id) !== key
      : recordKey(operation.record.recordType, operation.record.id) !== key)
  await savePending([...withoutSame, { opId: crypto.randomUUID(), type: 'delete', recordType: kind, id }])
  setStatus({ state: 'pending', email: status.email })
  void syncNow()
}

export async function importShoots(records: CloudShoot[]) {
  const { enabled } = config()
  if (!enabled || records.length === 0) return false
  let pending = await loadPending()
  for (const record of records) {
    const key = recordKey(record.recordType, record.id)
    pending = pending.filter(operation => operation.type === 'delete'
      ? recordKey(operation.recordType, operation.id) !== key
      : recordKey(operation.record.recordType, operation.record.id) !== key)
    pending.push({ opId: crypto.randomUUID(), type: 'upsert', record })
  }
  await savePending(pending)

  for (let offset = 0; offset < records.length; offset += 250) {
    const chunk = records.slice(offset, offset + 250)
    try {
      const response = await request('/import', { method: 'POST', body: JSON.stringify(chunk) })
      if (!response.ok) throw Object.assign(new Error('Cloud import failed'), { status: response.status })
      const keys = new Set(chunk.map(record => recordKey(record.recordType, record.id)))
      pending = (await loadPending()).filter(operation => operation.type === 'delete' ||
        !keys.has(recordKey(operation.record.recordType, operation.record.id)))
      await savePending(pending)
    } catch (error) {
      publishFailure(error, status.email)
      return false
    }
  }
  await syncNow()
  return true
}

export async function importShootFile(file: File, onProgress: (progress: number) => void = () => {}) {
  if (file.size > 25 * 1024 * 1024) throw new Error('JSON file must be 25 MB or smaller.')
  const text = await file.text()
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { throw new Error('The selected file is not valid JSON.') }

  let records: CloudShoot[]
  if (Array.isArray(parsed)) records = await parseShootRows(parsed)
  else if (parsed && typeof parsed === 'object' && 'shoots' in parsed && Array.isArray(parsed.shoots))
    records = await parseShootRows(parsed.shoots)
  else throw new Error('Choose a JSON array of shoot records or an object with a shoots array.')

  await saveImportedRecords(records)
  await importShoots(records)
  onProgress(100)
  return records.length
}

async function parseShootRows(rows: unknown[]): Promise<CloudShoot[]> {
  if (rows.length > 250) throw new Error('Import is limited to 250 shoot records at a time.')
  const parsedRows: CloudShoot[] = []
  for (const [index, row] of rows.entries()) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`Shoot ${index + 1} must be a JSON object.`)
    const source = row as Record<string, unknown>
    const withId = { ...source, id: typeof source.id === 'string' && source.id.trim() ? source.id : await stableImportedId(source, index) }
    const declaredType = 'recordType' in source ? source.recordType : 'kind' in source ? source.kind : undefined
    const types: RecordType[] = isRecordType(declaredType) ? [declaredType] : ['fclass', 'prs']
    let imported: CloudShoot | undefined
    for (const type of types) {
      const parsed = (type === 'fclass' ? fclassSchema : prsSchema).safeParse(withId)
      if (parsed.success) { imported = { ...parsed.data, recordType: type } as CloudShoot; break }
    }
    if (!imported) throw new Error(`Shoot ${index + 1} does not match a supported F-Class, TR, or PRS record.`)
    parsedRows.push(imported)
  }
  return parsedRows
}

async function stableImportedId(row: Record<string, unknown>, index: number) {
  const value = `${index}:${JSON.stringify(row)}`
  const subtle = crypto.subtle
  if (subtle) {
    const digest = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(value))).slice(0, 16)
    digest[6] = ((digest[6] ?? 0) & 0x0f) | 0x50
    digest[8] = ((digest[8] ?? 0) & 0x3f) | 0x80
    const hex = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  let a = 0xdeadbeef ^ value.length
  let b = 0x41c6ce57 ^ value.length
  let c = 0xc0decafe ^ value.length
  let d = 0x9e3779b9 ^ value.length
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
    c = Math.imul(c ^ code, 2246822507)
    d = Math.imul(d ^ code, 3266489909)
  }
  const hex = [a, b, c, d].map(part => (part >>> 0).toString(16).padStart(8, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`
}

async function saveImportedRecords(records: CloudShoot[]) {
  await db.transaction('rw', db.fclassShoots, db.prsMatches, async () => {
    for (const record of records) await putLocalRecord(record)
  })
}

export async function importCurrentLocalShoots() {
  const records = await getLocalRecords()
  const synced = await importShoots(records)
  return { count: records.length, synced }
}
