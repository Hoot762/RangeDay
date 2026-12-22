import Dexie from 'dexie'
import { exportDB, importInto, peakImportFile } from 'dexie-export-import'
import { RangeDayDatabase } from './database'
import { rowSchemas } from '../schemas/backup'

type Progress = (percentage: number) => void
export type RestoreMode = 'replace' | 'merge'

function percentage(progress: {completedRows: number; totalRows?: number; done: boolean}) {
  return progress.done ? 100 : progress.totalRows ? Math.floor(progress.completedRows / progress.totalRows * 100) : 0
}

export async function inspectBackup(database: RangeDayDatabase, file: Blob) {
  const info = await peakImportFile(file)
  if (info.formatName !== 'dexie' || info.data.databaseName !== database.name || info.data.databaseVersion !== database.verno)
    throw new Error('This is not a compatible Range Day backup.')
  const expected = new Set(database.tables.map(table => table.name))
  const names = info.data.tables.map(table => table.name)
  if (names.length !== expected.size || new Set(names).size !== expected.size || names.some(name => !expected.has(name)))
    throw new Error('Backup table list does not match this app version.')
  return info
}

export function exportBackup(database: RangeDayDatabase, includePhotos: boolean, onProgress: Progress) {
  return exportDB(database, {
    filter: table => includePhotos || table !== 'photos',
    progressCallback: progress => { onProgress(percentage(progress)); return true },
  })
}

// Validate into an isolated database before any live data is changed. Copy in
// small batches inside one live transaction, so errors cannot leave a partial restore.
export async function restoreBackup(database: RangeDayDatabase, file: Blob, mode: RestoreMode, onProgress: Progress) {
  await inspectBackup(database, file)
  const staging = new RangeDayDatabase(`${database.name}-restore-${crypto.randomUUID()}`)
  const counts = {added: 0, updated: 0, skipped: 0}
  const mergedShoots: {source:'fclass'|'prs'; id:string}[] = []
  const keptShoots = new Set<string>()
  try {
    await importInto(staging, file, {
      acceptNameDiff: true,
      transform: (table, value: unknown) => {
        const schema = rowSchemas[table]
        if (!schema) throw new Error(`Unknown backup table: ${table}`)
        const result = schema.safeParse(value)
        if (!result.success) throw new Error(`Invalid ${table} record: ${result.error.issues[0]?.message ?? 'validation failed'}`)
        return {value: result.data}
      },
      progressCallback: progress => { onProgress(Math.floor(percentage(progress) / 2)); return true },
    })
    const app = await staging.meta.get('app')
    const version = await staging.meta.get('schemaVersion')
    if (app?.value !== 'range-day' || version?.value !== 1)
      throw new Error('Backup is missing Range Day metadata or has an unsupported schema version.')

    await database.transaction('rw', database.tables, async () => {
      const tables = [...database.tables.filter(table => table.name !== 'barrelLogs'), database.table('barrelLogs')]
      for (const table of tables) {
        if (mode === 'replace') await table.clear()
        const source = staging.table<Record<string, unknown>, string>(table.name)
        let offset = 0
        while (true) {
          const batch = await Dexie.waitFor(Dexie.ignoreTransaction(() => source.toCollection().offset(offset).limit(100).toArray()))
          if (!batch.length) break
          for (const row of batch) {
            const key = table.name === 'meta' ? row.key : row.id
            if (typeof key !== 'string' || !key) throw new Error(`Invalid key in ${table.name}.`)
            const previous: unknown = mode === 'merge' ? await table.get(key) : undefined
            if (mode === 'merge' && table.name === 'barrelLogs' && (row.source === 'fclass' || row.source === 'prs') && typeof row.sourceId === 'string' && keptShoots.has(`${row.source}:${row.sourceId}`)) {
              const existing = await database.barrelLogs.where({source:row.source,sourceId:row.sourceId}).first()
              if (existing) {
                counts.skipped++
              } else {
                await table.put(previous === undefined ? row : {...row,id:crypto.randomUUID()})
                mergedShoots.push({source:row.source,id:row.sourceId})
                counts.added++
              }
              continue
            }
            if (previous !== undefined) {
              const oldRow = previous as Record<string, unknown>
              const oldTime = typeof oldRow.updatedAt === 'string' ? Date.parse(oldRow.updatedAt) : NaN
              const newTime = typeof row.updatedAt === 'string' ? Date.parse(row.updatedAt) : NaN
              // Immutable records and records without comparable timestamps keep the local copy.
              if (!Number.isFinite(oldTime) || !Number.isFinite(newTime) || newTime <= oldTime) {
                if (table.name === 'fclassShoots' || table.name === 'prsMatches')
                  keptShoots.add(`${table.name === 'fclassShoots' ? 'fclass' : 'prs'}:${key}`)
                counts.skipped++
                continue
              }
              counts.updated++
            } else counts.added++
            await table.put(row)
            if (mode === 'merge' && (table.name === 'fclassShoots' || table.name === 'prsMatches'))
              mergedShoots.push({source:table.name === 'fclassShoots' ? 'fclass' : 'prs', id:key})
          }
          offset += batch.length
        }
      }
      for (const {source,id} of mergedShoots) {
        const shoot = source === 'fclass' ? await database.fclassShoots.get(id) : await database.prsMatches.get(id)
        if (!shoot) throw new Error('Imported session disappeared during restore.')
        const logs = await database.barrelLogs.where({source,sourceId:id}).toArray()
        const existing = logs[0]
        if (logs.length > 1) await database.barrelLogs.bulkDelete(logs.slice(1).map(log => log.id))
        await database.barrelLogs.put({
          ...existing,
          id: existing?.id ?? crypto.randomUUID(),
          source, sourceId:id, rifleId:shoot.rifleId, barrelId:shoot.barrelId,
          date:shoot.date, rounds:shoot.totalRoundsFired,
          category:existing?.category ?? (source === 'fclass' ? 'Shoot' : 'Match'),
          createdAt:existing?.createdAt ?? shoot.createdAt, isSample:shoot.isSample,
        })
      }
    })
    onProgress(100)
    return counts
  } finally {
    try { await staging.delete() }
    catch (error) { console.error('Could not remove temporary restore database:', error) }
  }
}
