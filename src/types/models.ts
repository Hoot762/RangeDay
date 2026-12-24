export type Score = 'V' | '5' | '4' | '3' | '2' | '1' | 'M'
export type ConvertedMode = 'none' | 's2' | 'both' | 's1_only'
export type ParentType = 'fclass' | 'prs_match' | 'prs_stage'

export interface Rifle {
  id: string; name: string; calibre: string; action?: string; barrelMaker?: string; barrelContour?: string; barrelLength?: string; barrelTwist?: string; optic?: string; reticle?: string; unitPref?: 'MIL'|'MOA'; distanceUnit?: 'yds'|'m'; zeroDistance?: number; expectedBarrelLife: number; cleaningInterval: number; notes?: string; activeBarrelId: string; archivedBarrels?: ArchivedBarrel[]; archived?: boolean; lastCleanedDate?: string; createdAt: string; updatedAt: string; isSample?: boolean
}
export interface ArchivedBarrel { id: string; name?: string; finalRounds: number; firstRoundDate?: string; archivedAt: string; notes?: string }
export interface BarrelLog { id: string; rifleId: string; barrelId: string; date: string; source: 'fclass'|'prs'|'manual'|'Cleaning'; sourceId?: string; category: string; rounds: number; createdAt: string; note?: string; isSample?: boolean }
export interface Weather { temp?: string; windSpeed?: string; windDirection?: number; humidity?: string; pressure?: string; mirage?: string; light?: string }
export interface Ammo { bullet?: string; powderCharge?: string; lot?: string; mv?: number; es?: number; sd?: number }
export interface TargetShot { phase:'sighter'|'scoring'; index:number; x:number; y:number; score:Score }
export interface FClassShoot {
  id: string; title?: string; date: string; range?: string; firingPoint?: string; detailNumber?: string; rifleId: string; barrelId: string; division: 'F/TR'|'F-Open'|'Practice'|'TR'; distance: number; distanceUnit: 'yds'|'m'; sightersCount: number; scoringShotsCount: number; convertedMode: ConvertedMode; blowOffRounds: number;   sighterScores: (Score|'')[]; scoringScores: (Score|'')[]; targetShots?: TargetShot[]; targetDiagram?: 'bisley-f-class-2026'|'bisley-tr-2026'; sighterNotes?: string[]; scoringNotes?: string[]; totalScore: number; totalVs: number; maxScore: number; maxVs: number; totalRoundsFired: number; weather: Weather; ammo: Ammo; notes?: string; createdAt: string; updatedAt: string; isSample?: boolean
}
export interface PRSStage { id: string; name: string; stageNumber: number; parTime: number; shotsAllowed: number; distances: number[]; positions: string[]; scoringMode: 'shots'|'quick'; shotScores: ('HIT'|'MISS'|'UNFIRED')[]; quickHits: number; quickMisses: number; roundsFired: number; points: number; notes?: string }
export interface PRSMatch { id: string; name: string; date: string; location?: string; rifleId: string; barrelId: string; division: 'Open'|'Tactical'|'Production'|'Rimfire'|'Gas Gun'|'Other'; zeroRounds: number; rank?: number; totalShooters?: number; stages: PRSStage[]; totalHits: number; totalPossiblePoints: number; totalRoundsFired: number; weather: Weather; ammo: Ammo; notes?: string; createdAt: string; updatedAt: string; isSample?: boolean }
export interface PhotoRow { id: string; parentType: ParentType; parentId: string; stageId?: string; blob: Blob; mimeType: string; width: number; height: number; caption?: string; createdAt: string; isSample?: boolean }
export interface DopeRow { id: string; distance: number; elevation: string; wind: string; velocityDrift?: string; status: 'Verified'|'Calculated'; note?: string }
export interface DopeCard { id: string; rifleId: string; zeroDistance: number; distanceUnit: 'yds'|'m'; adjustmentUnit: 'MIL'|'MOA'; windReference?: string; conditionsNote?: string; muzzleVelocity?: number; rows: DopeRow[]; updatedAt: string; isSample?: boolean }
