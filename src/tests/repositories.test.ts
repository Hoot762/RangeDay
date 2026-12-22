import 'fake-indexeddb/auto'
import { beforeEach, afterEach, describe, expect, it } from 'vitest'
import { db } from '../db/database'
import { deleteRifle } from '../db/repositories'

const now = '2026-01-01T10:00:00.000Z'

describe('deleteRifle', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    await db.delete()
  })

  it('prevents deletion when barrel logs reference the rifle', async () => {
    await db.rifles.put({ id: 'rifle', name: 'Test', calibre: '.308', activeBarrelId: 'barrel', expectedBarrelLife: 2500, cleaningInterval: 150, createdAt: now, updatedAt: now })
    await db.barrelLogs.put({ id: 'log', rifleId: 'rifle', barrelId: 'barrel', date: '2026-01-01', source: 'manual', category: 'Shoot', rounds: 10, createdAt: now })

    await expect(deleteRifle('rifle')).rejects.toThrow('Cannot delete a rifle with historical data')
    expect(await db.rifles.get('rifle')).toBeDefined()
  })

  it('prevents deletion when DOPE cards reference the rifle', async () => {
    await db.rifles.put({ id: 'rifle', name: 'Test', calibre: '.308', activeBarrelId: 'barrel', expectedBarrelLife: 2500, cleaningInterval: 150, createdAt: now, updatedAt: now })
    await db.dopeCards.put({ id: 'dope', rifleId: 'rifle', zeroDistance: 100, distanceUnit: 'yds', adjustmentUnit: 'MOA', rows: [], updatedAt: now })

    await expect(deleteRifle('rifle')).rejects.toThrow('Cannot delete a rifle with historical data')
    expect(await db.rifles.get('rifle')).toBeDefined()
  })

  it('deletes an unused rifle', async () => {
    await db.rifles.put({ id: 'rifle', name: 'Test', calibre: '.308', activeBarrelId: 'barrel', expectedBarrelLife: 2500, cleaningInterval: 150, createdAt: now, updatedAt: now })

    await deleteRifle('rifle')
    expect(await db.rifles.get('rifle')).toBeUndefined()
  })
})
