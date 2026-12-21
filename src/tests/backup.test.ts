import 'fake-indexeddb/auto'
import './backup.setup'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RangeDayDatabase } from '../db/database'
import { exportBackup, inspectBackup, restoreBackup } from '../db/backup'
import type { FClassShoot, PRSMatch, Rifle, DopeCard } from '../types/models'

const now = '2026-01-01T10:00:00.000Z'
const rifle: Rifle = {id:'rifle',name:'Test',calibre:'.308',activeBarrelId:'barrel',expectedBarrelLife:2500,cleaningInterval:150,createdAt:now,updatedAt:now}
const shoot: FClassShoot = {id:'shoot',rifleId:'rifle',barrelId:'barrel',date:'2026-01-01',division:'F/TR',distance:600,distanceUnit:'yds',sightersCount:2,scoringShotsCount:2,convertedMode:'none',blowOffRounds:0,sighterScores:['V','5'],scoringScores:['4','M'],targetDiagram:'bisley-f-class-2026',targetShots:[{phase:'sighter',index:0,x:201.5,y:195.25,score:'V'},{phase:'scoring',index:1,x:250,y:300,score:'M'}],totalScore:4,totalVs:0,maxScore:10,maxVs:2,totalRoundsFired:4,weather:{},ammo:{},createdAt:now,updatedAt:now}
const match: PRSMatch = {id:'match',name:'Match',date:'2026-01-01',rifleId:'rifle',barrelId:'barrel',division:'Open',zeroRounds:2,stages:[{id:'stage',name:'Stage',stageNumber:1,parTime:90,shotsAllowed:10,distances:[300],positions:['Prone'],scoringMode:'quick',shotScores:[],quickHits:1,quickMisses:2,roundsFired:3,points:1}],totalHits:1,totalPossiblePoints:10,totalRoundsFired:5,weather:{},ammo:{},createdAt:now,updatedAt:now}
const card: DopeCard = {id:'dope',rifleId:'rifle',zeroDistance:100,distanceUnit:'yds',adjustmentUnit:'MOA',rows:[{id:'row',distance:600,elevation:'4.2 U',wind:'1.2 R',status:'Verified'}],updatedAt:now}

describe('full backup round trip', () => {
  let db: RangeDayDatabase
  beforeEach(async () => {
    db = new RangeDayDatabase(`test-${crypto.randomUUID()}`)
    await db.meta.bulkPut([{key:'app',value:'range-day'},{key:'schemaVersion',value:1},{key:'appVersion',value:'1.0.0'}])
    await db.rifles.put(rifle)
    await db.fclassShoots.put(shoot)
    await db.prsMatches.put(match)
    await db.dopeCards.put(card)
    await db.photos.put({id:'photo',parentType:'fclass',parentId:'shoot',blob:new Blob(['image bytes'],{type:'image/jpeg'}),mimeType:'image/jpeg',width:10,height:20,caption:'target',createdAt:now})
    await db.barrelLogs.put({id:'log',source:'fclass',sourceId:'shoot',rifleId:'rifle',barrelId:'barrel',date:'2026-01-01',category:'Shoot',rounds:4,createdAt:now})
  })
  afterEach(async () => { await db.delete() })

  it('restores every table, marked coordinates, photo bytes, and exact totals', async () => {
    const backup = await exportBackup(db,true,()=>{})
    expect((await inspectBackup(db,backup)).data.tables).toHaveLength(7)
    for (const table of db.tables) await table.clear()
    await restoreBackup(db,backup,'replace',()=>{})
    expect(await db.fclassShoots.get('shoot')).toEqual(shoot)
    expect(await db.prsMatches.get('match')).toEqual(match)
    expect(await db.rifles.get('rifle')).toEqual(rifle)
    expect(await db.dopeCards.get('dope')).toEqual(card)
    const photo=await db.photos.get('photo')
    expect(await photo?.blob.text()).toBe('image bytes')
    expect(photo?.caption).toBe('target')
    expect((await db.barrelLogs.get('log'))?.rounds).toBe(4)
  })

  it('validates all rows before replacing existing data', async () => {
    await db.table('prsMatches').put({id:'broken',stages:[{}]})
    const backup=await exportBackup(db,true,()=>{})
    await db.table('prsMatches').delete('broken')
    await expect(restoreBackup(db,backup,'replace',()=>{})).rejects.toThrow('Invalid prsMatches record')
    expect(await db.fclassShoots.get('shoot')).toEqual(shoot)
    expect(await db.photos.count()).toBe(1)
  })

  it('rejects invalid target coordinates without modifying live records', async () => {
    await db.table('fclassShoots').put({...shoot,targetShots:[{phase:'scoring',index:0,x:999,y:100,score:'V'}]})
    const backup=await exportBackup(db,true,()=>{})
    await db.fclassShoots.put(shoot)
    await expect(restoreBackup(db,backup,'replace',()=>{})).rejects.toThrow('Invalid fclassShoots record')
    expect(await db.fclassShoots.get('shoot')).toEqual(shoot)
  })

  it('keeps newer local records and records without update timestamps when merging', async () => {
    const backup=await exportBackup(db,true,()=>{})
    await db.rifles.update('rifle',{name:'Local newer',updatedAt:'2026-02-01T00:00:00.000Z'})
    await db.barrelLogs.update('log',{note:'Local ledger'})
    const counts=await restoreBackup(db,backup,'merge',()=>{})
    expect((await db.rifles.get('rifle'))?.name).toBe('Local newer')
    expect((await db.barrelLogs.get('log'))?.note).toBe('Local ledger')
    expect(counts.skipped).toBeGreaterThan(0)
  })

  it('excludes photos from a data-only export but preserves target marks', async () => {
    const backup=await exportBackup(db,false,()=>{})
    for (const table of db.tables) await table.clear()
    await restoreBackup(db,backup,'replace',()=>{})
    expect(await db.photos.count()).toBe(0)
    expect((await db.fclassShoots.get('shoot'))?.targetShots).toEqual(shoot.targetShots)
  })

  it('updates the linked ledger when merging a newer session', async () => {
    await db.fclassShoots.put({...shoot,totalRoundsFired:8,updatedAt:'2026-03-01T00:00:00.000Z'})
    const backup=await exportBackup(db,true,()=>{})
    await db.fclassShoots.put(shoot)
    await restoreBackup(db,backup,'merge',()=>{})
    expect((await db.fclassShoots.get('shoot'))?.totalRoundsFired).toBe(8)
    expect((await db.barrelLogs.get('log'))?.rounds).toBe(8)
    expect((await db.fclassShoots.get('shoot'))?.targetShots).toEqual(shoot.targetShots)
  })

  it('does not import a second linked ledger entry for a newer local session', async () => {
    const backup=await exportBackup(db,true,()=>{})
    await db.barrelLogs.delete('log')
    await db.barrelLogs.put({id:'local-log',source:'fclass',sourceId:'shoot',rifleId:'rifle',barrelId:'barrel',date:'2026-01-01',category:'Shoot',rounds:9,createdAt:now})
    await db.fclassShoots.put({...shoot,totalRoundsFired:9,updatedAt:'2026-03-01T00:00:00.000Z'})
    await restoreBackup(db,backup,'merge',()=>{})
    const logs=await db.barrelLogs.where({source:'fclass',sourceId:'shoot'}).toArray()
    expect(logs).toHaveLength(1)
    expect(logs[0]?.id).toBe('local-log')
    expect(logs[0]?.rounds).toBe(9)
  })
})
