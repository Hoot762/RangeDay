import { describe, expect, it } from 'vitest'
import { estimateTargetScore, estimateTRTargetScore, F_CLASS_DISTANCES, getFClassTarget, getTRTarget, targetPoint, targetRadius, TARGET_HIT_DIAMETER, TR_DISTANCES, trScale } from '../utils/targets'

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

  describe('2026 Bisley TR target', () => {
    it.each([
      [200, 406, 53.4, 89, 178, 267, 406, 900, 920],
      [300, 560, 78, 130, 260, 390, 560, 900, 920],
      [500, 990, 150, 250, 660, 990, 1320, 1778, 1524],
      [600, 990, 192, 320, 660, 990, 1320, 1778, 1524],
      [800, 1120, 351, 585, 1120, 1830, 2440, 2997, 1778],
      [900, 1120, 351, 585, 1120, 1830, 2440, 2997, 1778],
      [1000, 1120, 351, 585, 1120, 1830, 2440, 2997, 1778],
    ])('uses the handbook dimensions at %i yards', (distance, aimingMark, vBull, bull, inner, magpie, outer, width, height) => {
      expect(getTRTarget(distance, 'yds')).toEqual({aimingMark, vBull, bull, inner, magpie, outer, width, height})
    })

    it.each(TR_DISTANCES)('estimates rings and rectangular hit area at %i yards', distance => {
      const target = getTRTarget(distance, 'yds')!
      const scale = trScale(target)
      const rings = [[target.vBull,'V','5'],[target.bull,'5','4'],[target.inner,'4','3'],[target.magpie,'3','2'],[target.outer,'2','1']] as const
      for (const [diameter, inside, outside] of rings) {
        const radius = diameter * scale / 2
        expect(estimateTRTargetScore(distance, 'yds', 200 + radius, 200)).toBe(inside)
        expect(estimateTRTargetScore(distance, 'yds', 200 + radius + 0.001, 200)).toBe(outside)
      }
      expect(estimateTRTargetScore(distance, 'yds', 200 + target.width*scale/2, 200 + target.height*scale/2)).toBe('1')
      expect(estimateTRTargetScore(distance, 'yds', 200, 200 + target.height*scale/2 + 0.001)).toBe('M')
    })

    it('clips the long-range outer ring to the frame and rejects unsupported inputs', () => {
      const target = getTRTarget(1000, 'yds')!
      expect(estimateTRTargetScore(1000, 'yds', 200, 200 + target.height*trScale(target)/2 + 0.001)).toBe('M')
      expect(estimateTRTargetScore(400, 'yds', 200, 200)).toBeUndefined()
      expect(estimateTRTargetScore(600, 'm', 200, 200)).toBeUndefined()
      expect(estimateTRTargetScore(600, 'yds', NaN, 200)).toBeUndefined()
    })
  })

  it('only supplies dimensions for supported yard distances', () => {
    expect(F_CLASS_DISTANCES.every(distance => getFClassTarget(distance, 'yds'))).toBe(true)
    expect(getFClassTarget(600, 'm')).toBeUndefined()
    expect(getFClassTarget(700, 'yds')).toBeUndefined()
  })

  it('maps mobile pointer taps to SVG target coordinates and clamps edges', () => {
    const rect = {left:20, top:40, width:200, height:200}
    expect(targetPoint(120, 140, rect)).toEqual({x:200, y:200})
    expect(targetPoint(20, 40, rect)).toEqual({x:0, y:0})
    expect(targetPoint(260, 260, rect)).toEqual({x:400, y:400})
  })

  it('maps taps on an enlarged, scrolled target to the original coordinates', () => {
    const rect = {left:-320, top:-140, width:800, height:800}
    expect(targetPoint(80, 260, rect)).toEqual({x:200, y:200})
    expect(targetPoint(180, 360, rect)).toEqual({x:250, y:250})
  })

  it.each([300, 600, 1000])('estimates each scoring ring at %i yards', distance => {
    const target = getFClassTarget(distance, 'yds')!
    const rings = [
      [target.vBull, 'V', '5'], [target.bull, '5', '4'], [target.inner, '4', '3'],
      [target.magpie, '3', '2'], [target.outer, '2', '1'], [target.hit, '1', 'M'],
    ] as const
    for (const [diameter, inside, outside] of rings) {
      const radius = targetRadius(diameter, target.hit)
      expect(estimateTargetScore(distance, 'yds', 200 + radius - 0.001, 200)).toBe(inside)
      expect(estimateTargetScore(distance, 'yds', 200 + radius, 200)).toBe(inside)
      expect(estimateTargetScore(distance, 'yds', 200 + radius + 0.001, 200)).toBe(outside)
    }
    expect(estimateTargetScore(distance, 'yds', 200, 200)).toBe('V')
    expect(estimateTargetScore(distance, 'yds', 0, 0)).toBe('M')
  })

  it('does not estimate unsupported or invalid positions', () => {
    expect(estimateTargetScore(700, 'yds', 200, 200)).toBeUndefined()
    expect(estimateTargetScore(600, 'm', 200, 200)).toBeUndefined()
    expect(estimateTargetScore(600, 'yds', NaN, 200)).toBeUndefined()
    expect(estimateTargetScore(600, 'yds', 401, 200)).toBeUndefined()
  })
})
