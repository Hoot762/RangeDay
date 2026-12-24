import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/database'
import { getCloudSyncStatus, importShootFile, syncNow } from '../cloud/sync'

const now = '2026-01-01T10:00:00.000Z'
const shoot = {
  date: '2026-01-01',
  rifleId: 'rifle',
  barrelId: 'barrel',
  division: 'F/TR',
  distance: 600,
  distanceUnit: 'yds',
  sightersCount: 2,
  scoringShotsCount: 15,
  convertedMode: 'none',
  blowOffRounds: 0,
  sighterScores: [],
  scoringScores: Array(15).fill(''),
  totalScore: 0,
  totalVs: 0,
  maxScore: 75,
  maxVs: 15,
  totalRoundsFired: 0,
  weather: {},
  ammo: {},
  createdAt: now,
  updatedAt: now,
}

describe('shoot JSON import', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
    vi.stubGlobal('window', { rangeDayConfig: { cloudSyncEnabled: false, apiBasePath: './api' } })
    vi.stubGlobal('location', new URL('http://localhost/'))
  })

  afterEach(async () => {
    vi.unstubAllGlobals()
    await db.delete()
  })

  it('assigns a stable ID on repeat import and stays offline in local mode', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const file = new File([JSON.stringify([shoot])], 'shoots.json', { type: 'application/json' })

    await importShootFile(file)
    const first = await db.fclassShoots.toArray()
    await importShootFile(file)
    const second = await db.fclassShoots.toArray()

    expect(first).toHaveLength(1)
    expect(second).toHaveLength(1)
    expect(second[0]?.id).toBe(first[0]?.id)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('forces GitHub Pages to local-only mode even if cloud sync is enabled', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('window', { rangeDayConfig: { cloudSyncEnabled: true, apiBasePath: '/api' } })
    vi.stubGlobal('location', new URL('https://hoot762.github.io/RangeDay/'))

    await syncNow()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(getCloudSyncStatus().state).toBe('local')
  })

  it('shows Auth Required for a rejected cloud session', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('window', { rangeDayConfig: { cloudSyncEnabled: true, apiBasePath: '/api' } })
    vi.stubGlobal('location', new URL('https://range.example/'))
    vi.stubGlobal('navigator', { onLine: true })

    await syncNow()

    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/me')
    expect(getCloudSyncStatus().state).toBe('auth-required')
  })
})
