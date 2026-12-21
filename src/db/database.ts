import Dexie, { type EntityTable } from 'dexie'
import type { BarrelLog, DopeCard, FClassShoot, PhotoRow, PRSMatch, Rifle } from '../types/models'

export interface MetaRow { key: string; value: string | number }

export class RangeDayDatabase extends Dexie {
  meta!: EntityTable<MetaRow, 'key'>
  rifles!: EntityTable<Rifle, 'id'>
  barrelLogs!: EntityTable<BarrelLog, 'id'>
  fclassShoots!: EntityTable<FClassShoot, 'id'>
  prsMatches!: EntityTable<PRSMatch, 'id'>
  photos!: EntityTable<PhotoRow, 'id'>
  dopeCards!: EntityTable<DopeCard, 'id'>

  constructor(name = 'RangeDay') {
    super(name)
    this.version(1).stores({
      meta: '&key',
      rifles: '&id, name, calibre, activeBarrelId, createdAt, updatedAt',
      barrelLogs: '&id, rifleId, barrelId, [rifleId+barrelId], date, source, sourceId, [source+sourceId], category, createdAt',
      fclassShoots: '&id, date, rifleId, barrelId, division, distance, updatedAt',
      prsMatches: '&id, date, rifleId, barrelId, division, updatedAt',
      photos: '&id, parentType, parentId, stageId, createdAt',
      dopeCards: '&id, rifleId, updatedAt',
    })
  }
}

export const db = new RangeDayDatabase()
