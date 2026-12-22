import type { Score } from '../types/models'

export const BISLEY_F_CLASS_DIAGRAM = 'bisley-f-class-2026' as const
export const BISLEY_TR_DIAGRAM = 'bisley-tr-2026' as const
export const TARGET_VIEW_SIZE = 400
export const TARGET_HIT_DIAMETER = 360
export const F_CLASS_DISTANCES = [300, 500, 600, 800, 900, 1000] as const
export const TR_DISTANCES = [200, 300, 500, 600, 800, 900, 1000] as const

export interface FClassTargetDimensions {
  aimingMark: number
  vBull: number
  bull: number
  inner: number
  magpie: number
  outer: number
  hit: number
}

// NRA Handbook 2026, Appendix V: diameters in millimetres.
const targets: Record<number, FClassTargetDimensions> = {
  300: {aimingMark:305, vBull:38, bull:76, inner:152, magpie:229, outer:305, hit:381},
  500: {aimingMark:508, vBull:64, bull:127, inner:254, magpie:381, outer:508, hit:635},
  600: {aimingMark:610, vBull:76, bull:152, inner:305, magpie:457, outer:610, hit:762},
  800: {aimingMark:1120, vBull:128, bull:255, inner:510, magpie:815, outer:1120, hit:1830},
  900: {aimingMark:1120, vBull:128, bull:255, inner:510, magpie:815, outer:1120, hit:1830},
  1000: {aimingMark:1120, vBull:128, bull:255, inner:510, magpie:815, outer:1120, hit:1830},
}

export function getFClassTarget(distance: number, unit: 'yds' | 'm') {
  return unit === 'yds' ? targets[distance] : undefined
}

export interface TRTargetDimensions {
  aimingMark: number; vBull: number; bull: number; inner: number; magpie: number; outer: number
  width: number; height: number
}

// NRA Handbook 2026, Appendix V: diameters and hit rectangles in millimetres.
const trTargets: Record<number, TRTargetDimensions> = {
  200: {aimingMark:406, vBull:53.4, bull:89, inner:178, magpie:267, outer:406, width:900, height:920},
  300: {aimingMark:560, vBull:78, bull:130, inner:260, magpie:390, outer:560, width:900, height:920},
  500: {aimingMark:990, vBull:150, bull:250, inner:660, magpie:990, outer:1320, width:1778, height:1524},
  600: {aimingMark:990, vBull:192, bull:320, inner:660, magpie:990, outer:1320, width:1778, height:1524},
  800: {aimingMark:1120, vBull:351, bull:585, inner:1120, magpie:1830, outer:2440, width:2997, height:1778},
  900: {aimingMark:1120, vBull:351, bull:585, inner:1120, magpie:1830, outer:2440, width:2997, height:1778},
  1000: {aimingMark:1120, vBull:351, bull:585, inner:1120, magpie:1830, outer:2440, width:2997, height:1778},
}

export function getTRTarget(distance: number, unit: 'yds' | 'm') {
  return unit === 'yds' ? trTargets[distance] : undefined
}

export function trScale(target: TRTargetDimensions) {
  return TARGET_HIT_DIAMETER / Math.max(target.width, target.height)
}

export function estimateTRTargetScore(distance: number, unit: 'yds' | 'm', x: number, y: number): Score | undefined {
  const target = getTRTarget(distance, unit)
  if (!target || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > TARGET_VIEW_SIZE || y < 0 || y > TARGET_VIEW_SIZE) return undefined
  const scale = trScale(target)
  const dx = x - TARGET_VIEW_SIZE / 2
  const dy = y - TARGET_VIEW_SIZE / 2
  const tolerance = Number.EPSILON * TARGET_VIEW_SIZE
  if (Math.abs(dx) > target.width * scale / 2 + tolerance || Math.abs(dy) > target.height * scale / 2 + tolerance) return 'M'
  const offset = Math.hypot(dx, dy)
  const rings: [number, Score][] = [[target.vBull, 'V'], [target.bull, '5'], [target.inner, '4'], [target.magpie, '3'], [target.outer, '2']]
  return rings.find(([diameter]) => offset <= diameter * scale / 2 + tolerance)?.[1] ?? '1'
}

export function targetRadius(diameter: number, hitDiameter: number) {
  return diameter / hitDiameter * TARGET_HIT_DIAMETER / 2
}

export function estimateTargetScore(distance: number, unit: 'yds' | 'm', x: number, y: number): Score | undefined {
  const target = getFClassTarget(distance, unit)
  if (!target || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > TARGET_VIEW_SIZE || y < 0 || y > TARGET_VIEW_SIZE) return undefined
  const offset = Math.hypot(x - TARGET_VIEW_SIZE / 2, y - TARGET_VIEW_SIZE / 2)
  const rings: [number, Score][] = [
    [target.vBull, 'V'], [target.bull, '5'], [target.inner, '4'],
    [target.magpie, '3'], [target.outer, '2'], [target.hit, '1'],
  ]
  return rings.find(([diameter]) => offset <= targetRadius(diameter, target.hit) + Number.EPSILON * TARGET_VIEW_SIZE)?.[1] ?? 'M'
}

export function targetPoint(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
) {
  return {
    x: Math.round(Math.max(0, Math.min(TARGET_VIEW_SIZE, (clientX - rect.left) / rect.width * TARGET_VIEW_SIZE))),
    y: Math.round(Math.max(0, Math.min(TARGET_VIEW_SIZE, (clientY - rect.top) / rect.height * TARGET_VIEW_SIZE))),
  }
}
