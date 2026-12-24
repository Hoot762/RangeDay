import { createRemoteJWKSet, jwtVerify } from 'jose'

const MAX_BODY_BYTES = 1_000_000
const MAX_IMPORT_ITEMS = 250
let cachedJwks
let cachedJwksUrl

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

function isValidEmail(value) {
  return typeof value === 'string' && value.length <= 320 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

async function authenticatedEmail(request, env) {
  if (
    env.ENVIRONMENT === 'local' &&
    env.ALLOW_DEV_AUTH === 'true' &&
    isValidEmail(env.DEV_USER_EMAIL)
  ) return env.DEV_USER_EMAIL.toLowerCase()

  const assertion = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!assertion || !env.TEAM_DOMAIN || !env.POLICY_AUD) throw new Response('Unauthorized', { status: 401 })

  let teamUrl
  try { teamUrl = new URL(env.TEAM_DOMAIN) } catch { throw new Response('Unauthorized', { status: 401 }) }
  if (teamUrl.protocol !== 'https:' || teamUrl.username || teamUrl.password || teamUrl.origin !== env.TEAM_DOMAIN)
    throw new Response('Unauthorized', { status: 401 })
  const issuer = env.TEAM_DOMAIN
  const jwksUrl = new URL('/cdn-cgi/access/certs', env.TEAM_DOMAIN).href
  if (cachedJwksUrl !== jwksUrl) {
    cachedJwksUrl = jwksUrl
    cachedJwks = createRemoteJWKSet(new URL(jwksUrl))
  }
  try {
    const { payload } = await jwtVerify(assertion, cachedJwks, {
      algorithms: ['RS256'],
      issuer,
      audience: env.POLICY_AUD,
    })
    if (!isValidEmail(payload.email)) throw new Response('Forbidden', { status: 403 })
    return payload.email.toLowerCase()
  } catch (error) {
    if (error instanceof Response) throw error
    throw new Response('Unauthorized', { status: 401 })
  }
}

async function readJson(request) {
  const length = Number(request.headers.get('content-length'))
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) throw new Response('Payload too large', { status: 413 })
  if (!request.body) throw new Response('Invalid JSON body', { status: 400 })

  const reader = request.body.getReader()
  const chunks = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BODY_BYTES) {
      await reader.cancel()
      throw new Response('Payload too large', { status: 413 })
    }
    chunks.push(value)
  }
  const body = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength }
  try { return JSON.parse(new TextDecoder().decode(body)) } catch {
    throw new Response('Invalid JSON body', { status: 400 })
  }
}

function validateShoot(value, idOverride) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const id = idOverride ?? value.id
  if (typeof id !== 'string' || id.length < 1 || id.length > 200) return null
  if (value.recordType !== undefined && value.recordType !== 'fclass' && value.recordType !== 'prs') return null
  if (typeof value.date !== 'string' || value.date.length < 1 || value.date.length > 100) return null
  if (typeof value.rifleId !== 'string' || value.rifleId.length < 1 || value.rifleId.length > 200) return null
  if (value.recordType === 'fclass' &&
    (typeof value.distance !== 'number' || !Number.isFinite(value.distance) ||
      !Array.isArray(value.scoringScores) || !Array.isArray(value.sighterScores))) return null
  if (value.recordType === 'prs' && (typeof value.name !== 'string' || !Array.isArray(value.stages))) return null
  const serialized = JSON.stringify({ ...value, id })
  if (typeof serialized !== 'string' || serialized.length > MAX_BODY_BYTES) return null
  const now = new Date().toISOString()
  const createdAt = typeof value.createdAt === 'string' && value.createdAt.length <= 100 ? value.createdAt : now
  const updatedAt = typeof value.updatedAt === 'string' && value.updatedAt.length <= 100 ? value.updatedAt : now
  const data = { ...value, id, createdAt, updatedAt }
  return {
    id,
    shootDate: typeof value.date === 'string' ? value.date.slice(0, 100) : null,
    dataJson: JSON.stringify(data),
    createdAt,
    updatedAt,
  }
}

function upsertStatement(env, email, shoot) {
  return env.DB.prepare(`
    INSERT INTO shoots (id, user_email, shoot_date, data_json, created_at, updated_at, deleted_at)
    VALUES (?, ?, ?, ?, ?, ?, NULL)
    ON CONFLICT(id) DO UPDATE SET
      shoot_date = excluded.shoot_date,
      data_json = excluded.data_json,
      updated_at = excluded.updated_at,
      deleted_at = NULL
    WHERE shoots.user_email = excluded.user_email
  `).bind(shoot.id, email, shoot.shootDate, shoot.dataJson, shoot.createdAt, shoot.updatedAt)
}

async function routeApi(request, env, url) {
  const email = await authenticatedEmail(request, env)
  const method = request.method.toUpperCase()
  const path = url.pathname.replace(/\/+$/, '') || '/'

  if (path === '/api/health' && method === 'GET') return json({ ok: true })
  if (path === '/api/me' && method === 'GET') return json({ email })

  if (path === '/api/shoots' && method === 'GET') {
    const result = await env.DB.prepare(
      'SELECT data_json FROM shoots WHERE user_email = ? AND deleted_at IS NULL ORDER BY shoot_date DESC, updated_at DESC',
    ).bind(email).all()
    return json((result.results ?? []).map(row => JSON.parse(row.data_json)))
  }

  if (path === '/api/shoots' && method === 'POST') {
    const shoot = validateShoot(await readJson(request))
    if (!shoot) return json({ error: 'Invalid shoot record.' }, 400)
    await upsertStatement(env, email, shoot).run()
    return json({ ok: true }, 200)
  }

  if (path === '/api/import' && method === 'POST') {
    const rows = await readJson(request)
    if (!Array.isArray(rows) || rows.length > MAX_IMPORT_ITEMS)
      return json({ error: `Import must contain at most ${MAX_IMPORT_ITEMS} shoot records.` }, 400)
    const shoots = rows.map(row => validateShoot(row))
    if (shoots.some(shoot => !shoot)) return json({ error: 'Import contains an invalid shoot record.' }, 400)
    if (shoots.length) await env.DB.batch(shoots.map(shoot => upsertStatement(env, email, shoot)))
    return json({ ok: true, imported: shoots.length })
  }

  const match = path.match(/^\/api\/shoots\/([^/]+)$/)
  if (match) {
    let id
    try { id = decodeURIComponent(match[1]) } catch { return json({ error: 'Invalid shoot ID.' }, 400) }
    if (!id || id.length > 200) return json({ error: 'Invalid shoot ID.' }, 400)
    if (method === 'PUT') {
      const body = await readJson(request)
      if (body && typeof body === 'object' && body.id !== undefined && body.id !== id)
        return json({ error: 'Shoot ID does not match the request path.' }, 400)
      const shoot = validateShoot(body, id)
      if (!shoot) return json({ error: 'Invalid shoot record.' }, 400)
      const result = await env.DB.prepare(`
        UPDATE shoots SET shoot_date = ?, data_json = ?, updated_at = ?, deleted_at = NULL
        WHERE id = ? AND user_email = ?
      `).bind(shoot.shootDate, shoot.dataJson, shoot.updatedAt, id, email).run()
      if (!result.meta?.changes) return json({ error: 'Shoot not found.' }, 404)
      return json({ ok: true })
    }
    if (method === 'DELETE') {
      const result = await env.DB.prepare(
        'UPDATE shoots SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_email = ? AND deleted_at IS NULL',
      ).bind(new Date().toISOString(), new Date().toISOString(), id, email).run()
      if (!result.meta?.changes) return json({ error: 'Shoot not found.' }, 404)
      return json({ ok: true })
    }
  }

  return json({ error: 'Not found.' }, 404)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    try {
      return await routeApi(request, env, url)
    } catch (error) {
      if (error instanceof Response) return error
      return json({ error: 'Internal server error.' }, 500)
    }
  },
}
