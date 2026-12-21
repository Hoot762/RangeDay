import { describe, expect, it } from 'vitest'
import { F_CLASS_DISTANCES, getFClassTarget, targetRadius, TARGET_HIT_DIAMETER } from '../utils/targets'

describe('2026 Bisley F-Class target proportions', () => {
  it.each([
    [300, 305, 38, 76, 152, 229, 305, 381],
    [500, 508, 64, 127, 254, 381, 508, 635],
    [600, 610, 76, 152, 305, 457, 610, 762],
    [800, 1120, 128, 255, 510, 815, 1120, 1830],
    [900, 1120, 128, 255, 510, 815, 1120, 1830],
    [1000, 1120, 128, 255, 510, 815, 1120, 1830],
  ])('uses the handbook diameters for %i yards', (distance, aimingMark, vBull, bull, inner, magpie, outer, hit) => {
    const target = getFClassTarget(distance, 'yds')
    expect(target).toEqual({aimingMark, vBull, bull, inner, magpie, outer, hit})
    expect(targetRadius(hit, hit)).toBe(TARGET_HIT_DIAMETER / 2)
    expect(targetRadius(vBull, hit) / targetRadius(bull, hit)).toBeCloseTo(vBull / bull)
  })

  it('only supplies dimensions for supported yard distances', () => {
    expect(F_CLASS_DISTANCES.every(distance => getFClassTarget(distance, 'yds'))).toBe(true)
    expect(getFClassTarget(600, 'm')).toBeUndefined()
    expect(getFClassTarget(700, 'yds')).toBeUndefined()
  })
})
