import type { BarrelLog, FClassShoot, PRSMatch, Rifle } from '../types/models'

export type DashboardKind = 'F-Class' | 'TR' | 'PRS' | 'Manual' | 'Cleaning' | 'Other'
export interface DashboardEntry {
  id: string
  kind: DashboardKind
  title: string
  date: string
  rifleId: string
  rifle: string
  searchText: string
}
export interface DashboardFilters {
  search: string
  kind: DashboardKind | ''
  rifleId: string
  from: string
  to: string
}

export function dashboardEntries(shoots: FClassShoot[], matches: PRSMatch[], logs: BarrelLog[], rifles: Rifle[]): DashboardEntry[] {
  const rifleNames = new Map(rifles.map(rifle => [rifle.id, rifle.name]))
  const shootIds = new Set(shoots.map(shoot => shoot.id))
  const matchIds = new Set(matches.map(match => match.id))
  const rifleName = (id: string) => rifleNames.get(id) ?? ''
  return [
    ...shoots.map(shoot => {
      const kind = shoot.division === 'TR' ? 'TR' as const : 'F-Class' as const
      return {id:shoot.id, kind, title:shoot.title || `${kind} Shoot`, date:shoot.date, rifleId:shoot.rifleId, rifle:rifleName(shoot.rifleId), searchText:shoot.notes ?? ''}
    }),
    ...matches.map(match => ({id:match.id, kind:'PRS' as const, title:match.name, date:match.date, rifleId:match.rifleId, rifle:rifleName(match.rifleId), searchText:match.notes ?? ''})),
    ...logs.filter(log =>
      log.source === 'manual' || log.source === 'Cleaning' ||
      (log.source === 'fclass' && (!log.sourceId || !shootIds.has(log.sourceId))) ||
      (log.source === 'prs' && (!log.sourceId || !matchIds.has(log.sourceId)))
    ).map(log => ({
      id:log.id, kind:log.source === 'Cleaning' || log.category === 'Cleaning' ? 'Cleaning' as const : log.source === 'manual' ? 'Manual' as const : 'Other' as const,
      title:log.category || 'Manual rounds', date:log.date, rifleId:log.rifleId, rifle:rifleName(log.rifleId), searchText:log.note ?? '',
    })),
  ].sort((a,b) => b.date.localeCompare(a.date))
}

export function filterDashboardEntries(entries: DashboardEntry[], filters: DashboardFilters): DashboardEntry[] {
  const search = filters.search.trim().toLowerCase()
  return entries.filter(entry =>
    (!filters.kind || entry.kind === filters.kind) &&
    (!filters.rifleId || entry.rifleId === filters.rifleId) &&
    (!filters.from || entry.date >= filters.from) &&
    (!filters.to || entry.date <= filters.to) &&
    (!search || [entry.title, entry.kind, entry.rifle, entry.searchText].some(value => value.toLowerCase().includes(search)))
  )
}
