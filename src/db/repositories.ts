import { db } from './database'
import type { BarrelLog, FClassShoot, PRSMatch } from '../types/models'
import { calculateFClass, aggregatePRSStages } from '../utils/scoring'
import { queueShootDelete, queueShootUpsert } from '../cloud/sync'

export async function reconcileBarrels() {
  await db.transaction('rw', db.fclassShoots, db.prsMatches, db.barrelLogs, async () => {
    const fclasses = await db.fclassShoots.toArray(); const prs = await db.prsMatches.toArray()
    for (const shoot of fclasses) {
      const existingRows = await db.barrelLogs.where({source:'fclass',sourceId:shoot.id}).toArray()
      const existing = existingRows[0]
      if (existingRows.length > 1) await db.barrelLogs.bulkDelete(existingRows.slice(1).map(r=>r.id))
      const calc=calculateFClass(shoot)
      const reconciled={...shoot,...calc,updatedAt:shoot.updatedAt}
      await db.fclassShoots.put(reconciled)
      const row: BarrelLog = { id:existing?.id ?? crypto.randomUUID(), rifleId:shoot.rifleId, barrelId:shoot.barrelId, date:shoot.date, source:'fclass', sourceId:shoot.id, category:'Shoot', rounds:calc.totalRoundsFired, createdAt:shoot.createdAt, isSample:shoot.isSample }
      await db.barrelLogs.put(row)
    }
    for (const match of prs) {
      const existingRows = await db.barrelLogs.where({source:'prs',sourceId:match.id}).toArray()
      const existing = existingRows[0]
      if (existingRows.length > 1) await db.barrelLogs.bulkDelete(existingRows.slice(1).map(r=>r.id))
      const agg=aggregatePRSStages(match.stages)
      const reconciled={...match,totalHits:agg.hits,totalPossiblePoints:agg.possible,totalRoundsFired:agg.rounds+match.zeroRounds,updatedAt:match.updatedAt}
      await db.prsMatches.put(reconciled)
      const row: BarrelLog = { id:existing?.id ?? crypto.randomUUID(), rifleId:match.rifleId, barrelId:match.barrelId, date:match.date, source:'prs', sourceId:match.id, category:'Match', rounds:reconciled.totalRoundsFired, createdAt:match.createdAt, isSample:match.isSample }
      await db.barrelLogs.put(row)
    }
  })
}

export async function deleteFClass(id:string) {
  await db.transaction('rw', db.fclassShoots, db.photos, db.barrelLogs, async () => { await db.fclassShoots.delete(id); await db.photos.where('parentId').equals(id).delete(); await db.barrelLogs.where({source:'fclass',sourceId:id}).delete() })
  await queueShootDelete('fclass', id)
}
export async function deletePRS(id:string) {
  await db.transaction('rw', db.prsMatches, db.photos, db.barrelLogs, async () => { await db.prsMatches.delete(id); await db.photos.where('parentId').equals(id).delete(); await db.barrelLogs.where({source:'prs',sourceId:id}).delete() })
  await queueShootDelete('prs', id)
}
export async function saveFClass(shoot:FClassShoot) {
  const calc = calculateFClass(shoot)
  const value = {...shoot, ...calc, updatedAt:new Date().toISOString()}
  await db.transaction('rw', db.fclassShoots, db.barrelLogs, async () => {
    await db.fclassShoots.put(value)
    const existing = await db.barrelLogs.where({source:'fclass',sourceId:value.id}).first()
    await db.barrelLogs.put({ id:existing?.id ?? crypto.randomUUID(), rifleId:value.rifleId, barrelId:value.barrelId, date:value.date, source:'fclass', sourceId:value.id, category:'Shoot', rounds:value.totalRoundsFired, createdAt:value.createdAt, isSample:value.isSample })
  })
  await queueShootUpsert('fclass', value)
}
export async function savePRS(match:PRSMatch) {
  const agg = aggregatePRSStages(match.stages)
  const value = {...match, totalHits:agg.hits, totalPossiblePoints:agg.possible, totalRoundsFired:agg.rounds + match.zeroRounds, updatedAt:new Date().toISOString()}
  await db.transaction('rw', db.prsMatches, db.barrelLogs, async () => {
    await db.prsMatches.put(value)
    const existing = await db.barrelLogs.where({source:'prs',sourceId:value.id}).first()
    await db.barrelLogs.put({ id:existing?.id ?? crypto.randomUUID(), rifleId:value.rifleId, barrelId:value.barrelId, date:value.date, source:'prs', sourceId:value.id, category:'Match', rounds:value.totalRoundsFired, createdAt:value.createdAt, isSample:value.isSample })
  })
  await queueShootUpsert('prs', value)
}
export async function clearSampleData() {
  await db.transaction('rw', [db.rifles, db.barrelLogs, db.fclassShoots, db.prsMatches, db.photos, db.dopeCards], async () => {
    const usedRifles = new Set([
      ...(await db.fclassShoots.toArray()).filter(row => !row.isSample).map(row => row.rifleId),
      ...(await db.prsMatches.toArray()).filter(row => !row.isSample).map(row => row.rifleId),
      ...(await db.barrelLogs.toArray()).filter(row => !row.isSample).map(row => row.rifleId),
      ...(await db.dopeCards.toArray()).filter(row => !row.isSample).map(row => row.rifleId),
    ])
    for (const rifle of await db.rifles.toArray()) {
      if (!rifle.isSample) continue
      if (usedRifles.has(rifle.id)) await db.rifles.put({...rifle,isSample:undefined})
      else await db.rifles.delete(rifle.id)
    }
    for (const table of [db.barrelLogs, db.fclassShoots, db.prsMatches, db.photos, db.dopeCards])
      await table.filter(row => Boolean(row.isSample)).delete()
  })
}
export async function setRifleArchived(id: string, archived: boolean) {
  const updated = await db.rifles.update(id, {archived, updatedAt:new Date().toISOString()})
  if (!updated) throw new Error('Rifle not found.')
}
export async function deleteRifle(id: string) {
  await db.transaction(
    'rw',
    db.rifles,
    db.fclassShoots,
    db.prsMatches,
    db.barrelLogs,
    db.dopeCards,
    async () => {
      const used =
        await db.fclassShoots.where('rifleId').equals(id).count()
        + await db.prsMatches.where('rifleId').equals(id).count()
        + await db.barrelLogs.where('rifleId').equals(id).count()
        + await db.dopeCards.where('rifleId').equals(id).count()

      if (used) {
        throw new Error('Cannot delete a rifle with historical data. Archive it or keep it for history.')
      }
      await db.rifles.delete(id)
    },
  )
}
