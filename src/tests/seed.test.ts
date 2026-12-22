import 'fake-indexeddb/auto'
import './backup.setup'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/database'
import { markSeededOnce, seedIfNeeded } from '../db/seed'
import { exportBackup, restoreBackup } from '../db/backup'

const storage = new Map<string, string>()

describe('seedIfNeeded', () => {
  beforeEach(async () => {
    storage.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, String(value)),
      clear: () => storage.clear(),
    })
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    await db.delete()
    vi.unstubAllGlobals()
  })

  it('keeps an intentional wipe empty so a backup can merge cleanly', async () => {
    await seedIfNeeded()
    const backup = await exportBackup(db, true, () => {})

    await db.delete()
    localStorage.clear()
    markSeededOnce()
    await db.open()
    await seedIfNeeded()

    expect(await db.rifles.count()).toBe(0)

    const counts = await restoreBackup(db, backup, 'merge', () => {})

    expect(counts.added).toBeGreaterThan(0)
    expect(await db.rifles.count()).toBe(2)
    expect(await db.fclassShoots.count()).toBe(3)
    expect(await db.prsMatches.count()).toBe(1)
  })
})
