import { describe, expect, it } from 'vitest'
import type { BarrelLog, FClassShoot, PRSMatch, Rifle } from '../types/models'
import { dashboardEntries, filterDashboardEntries, type DashboardFilters } from '../utils/dashboard'

const now='2026-01-01T10:00:00.000Z'
const rifle:Rifle={id:'r1',name:'First rifle',calibre:'.308',activeBarrelId:'b1',expectedBarrelLife:2500,cleaningInterval:150,createdAt:now,updatedAt:now}
const shoot:FClassShoot={id:'f',title:'Club shoot',date:'2026-01-02',rifleId:'r1',barrelId:'b1',division:'F/TR',distance:600,distanceUnit:'yds',sightersCount:2,scoringShotsCount:1,convertedMode:'none',blowOffRounds:0,sighterScores:[],scoringScores:[],totalScore:0,totalVs:0,maxScore:5,maxVs:1,totalRoundsFired:0,weather:{},ammo:{},createdAt:now,updatedAt:now}
const match:PRSMatch={id:'p',name:'Match',date:'2026-01-04',rifleId:'r2',barrelId:'b2',division:'Open',zeroRounds:0,stages:[],totalHits:0,totalPossiblePoints:0,totalRoundsFired:0,weather:{},ammo:{},createdAt:now,updatedAt:now}
const log:BarrelLog={id:'m',rifleId:'r1',barrelId:'b1',date:'2026-01-05',source:'manual',category:'Adjustment',rounds:2,note:'Practice note',createdAt:now}
const filters:DashboardFilters={search:'',kind:'',rifleId:'',from:'',to:''}

describe('log dashboard', () => {
  const entries=dashboardEntries([shoot,{...shoot,id:'t',division:'TR',title:'TR session',date:'2026-01-03'}],[match],[log,{...log,id:'c',category:'Cleaning',date:'2026-01-06'},{...log,id:'linked',source:'fclass',sourceId:'f'}],[rifle])

  it('combines sessions and manual entries without duplicating linked barrel logs', () => {
    expect(entries.map(entry=>[entry.id,entry.kind])).toEqual([['c','Cleaning'],['m','Manual'],['p','PRS'],['t','TR'],['f','F-Class']])
  })

  it('retains a linked barrel entry if its session is missing', () => {
    const orphan={...log,id:'orphan',source:'prs' as const,sourceId:'missing'}
    expect(dashboardEntries([],[],[orphan],[rifle])).toMatchObject([{id:'orphan',kind:'Other'}])
  })

  it('combines type, rifle and inclusive date filters', () => {
    expect(filterDashboardEntries(entries,{...filters,kind:'TR',rifleId:'r1',from:'2026-01-03',to:'2026-01-03'}).map(entry=>entry.id)).toEqual(['t'])
    expect(filterDashboardEntries(entries,{...filters,kind:'TR',rifleId:'r2'})).toEqual([])
  })

  it('searches names and notes case-insensitively and returns no matches when appropriate', () => {
    expect(filterDashboardEntries(entries,{...filters,search:'  FIRST RIFLE '})).toHaveLength(4)
    expect(filterDashboardEntries(entries,{...filters,search:'practice note'}).map(entry=>entry.id)).toEqual(['c','m'])
    expect(filterDashboardEntries(entries,{...filters,from:'2026-01-07'})).toEqual([])
  })
})
