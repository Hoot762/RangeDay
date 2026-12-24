import 'fake-indexeddb/auto'
import { beforeEach, afterEach, describe, expect, it } from 'vitest'
import { db } from '../db/database'
import { clearSampleData, deleteRifle, setRifleArchived } from '../db/repositories'

const now = '2026-01-01T10:00:00.000Z'

describe('rifle archiving', () => {
  beforeEach(async () => { await db.delete(); await db.open() })
  afterEach(async () => { await db.delete() })

  it('archives and restores a rifle without changing its history', async () => {
    await db.rifles.put({id:'rifle',name:'Test',calibre:'.308',activeBarrelId:'barrel',expectedBarrelLife:2500,cleaningInterval:150,createdAt:now,updatedAt:now})
    const log = {id:'log',rifleId:'rifle',barrelId:'barrel',date:'2026-01-01',source:'manual' as const,category:'Shoot',rounds:10,createdAt:now}
    await db.barrelLogs.put(log)

    await setRifleArchived('rifle', true)
    expect(await db.rifles.get('rifle')).toMatchObject({archived:true,activeBarrelId:'barrel'})
    expect((await db.rifles.get('rifle'))?.updatedAt).not.toBe(now)
    expect(await db.barrelLogs.get('log')).toEqual(log)
    await expect(deleteRifle('rifle')).rejects.toThrow('Cannot delete a rifle with historical data')

    await setRifleArchived('rifle', false)
    expect(await db.rifles.get('rifle')).toMatchObject({archived:false,activeBarrelId:'barrel'})
    expect(await db.barrelLogs.get('log')).toEqual(log)
  })

  it('reports an attempt to archive a missing rifle', async () => {
    await expect(setRifleArchived('missing', true)).rejects.toThrow('Rifle not found.')
  })
})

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

describe('clearSampleData', () => {
  beforeEach(async () => { await db.delete(); await db.open() })
  afterEach(async () => { await db.delete() })

  it.each(['dope', 'log'] as const)('keeps a sample rifle referenced by a saved %s record', async kind => {
    const rifle = {id:'rifle',name:'Test',calibre:'.308',activeBarrelId:'barrel',expectedBarrelLife:2500,cleaningInterval:150,createdAt:now,updatedAt:now,isSample:true}
    await db.rifles.bulkPut([rifle,{...rifle,id:'unused'}])
    if (kind === 'dope') await db.dopeCards.put({id:'dope',rifleId:'rifle',zeroDistance:100,distanceUnit:'yds',adjustmentUnit:'MOA',rows:[],updatedAt:now})
    else await db.barrelLogs.put({id:'log',rifleId:'rifle',barrelId:'barrel',date:'2026-01-01',source:'manual',category:'Adjustment',rounds:10,createdAt:now})
    await db.barrelLogs.put({id:'sample-log',rifleId:'rifle',barrelId:'barrel',date:'2026-01-01',source:'manual',category:'Adjustment',rounds:1,createdAt:now,isSample:true})

    await clearSampleData()

    expect(await db.rifles.get('rifle')).toMatchObject({id:'rifle',isSample:undefined})
    expect(await db.rifles.get('unused')).toBeUndefined()
    expect(await db.barrelLogs.get('sample-log')).toBeUndefined()
    expect(kind === 'dope' ? await db.dopeCards.get('dope') : await db.barrelLogs.get('log')).toBeDefined()
  })
})
