import { describe,it,expect } from 'vitest'
import { calculateFClass, getConvertedSighterIndices, getScorecardScores, aggregatePRSStages, roundsSinceCleaning } from '../utils/scoring'
import { csvCell } from '../utils/csv'

describe('F-Class barrel rounds',()=>{
 const base={sightersCount:2,scoringShotsCount:12,blowOffRounds:0,sighterScores:['V','5'] as ('V'|'5')[],scoringScores:Array(12).fill('V') as 'V'[]}
 it('none counts sighters and 12 scoring',()=>expect(calculateFClass({...base,convertedMode:'none'}).totalRoundsFired).toBe(14))
 it('s2 counts 13',()=>expect(calculateFClass({...base,convertedMode:'s2'}).totalRoundsFired).toBe(13))
 it('both counts 12',()=>expect(calculateFClass({...base,convertedMode:'both'}).totalRoundsFired).toBe(12))
 it('s1 only counts 12',()=>expect(calculateFClass({...base,convertedMode:'s1_only',sighterScores:['V','']}).totalRoundsFired).toBe(12))
 it('partial drafts exclude blank slots',()=>expect(calculateFClass({...base,convertedMode:'none',scoringShotsCount:12,scoringScores:['V','','']}).totalRoundsFired).toBe(3))
 it('includes blow offs',()=>expect(calculateFClass({...base,convertedMode:'both',blowOffRounds:3}).totalRoundsFired).toBe(15))
 it('does not count converted sighters twice in the score',()=>expect(calculateFClass({...base,convertedMode:'both',scoringScores:['V','5','4',...Array(9).fill('M')]}).totalScore).toBe(14))
 it('does not convert S1 alone when S2 was fired',()=>expect(calculateFClass({...base,convertedMode:'s1_only'}).totalRoundsFired).toBe(14))
 it('maps converted sighters to scorecard slots in firing order',()=>{
  expect(getConvertedSighterIndices('both',['V','5'])).toEqual([0,1])
  expect(getConvertedSighterIndices('s2',['V','5'])).toEqual([1])
  expect(getConvertedSighterIndices('s1_only',['V',''])).toEqual([0])
  expect(getConvertedSighterIndices('s1_only',['V','5'])).toEqual([])
  expect(getScorecardScores('s2',['V','5'],['','V','4'])).toEqual(['5','V','4'])
  expect(getScorecardScores('both',['V','5'],['','','4'])).toEqual(['V','5','4'])
 })
 it('scores converted sighters once in the scorecard and round count',()=>{
  const scoringScores=getScorecardScores('both',['V','5'],['','','4'])
  expect(calculateFClass({...base,convertedMode:'both',scoringScores})).toMatchObject({totalScore:14,totalVs:1,totalRoundsFired:3})
 })
})
it('PRS quick and shot aggregation excludes unfired',()=>{const result=aggregatePRSStages([{scoringMode:'quick',shotScores:[],quickHits:7,quickMisses:3,shotsAllowed:10},{scoringMode:'shots',shotScores:['HIT','MISS','UNFIRED'],quickHits:0,quickMisses:0,shotsAllowed:10}]);expect(result).toEqual({hits:8,possible:20,rounds:12})})
it('retroactive cleaning marker uses latest date',()=>{expect(roundsSinceCleaning([{rounds:10,date:'2026-01-01',category:'Practice'},{rounds:5,date:'2026-02-01',category:'Practice'}],['2026-01-15','2026-03-01'])).toBe(0)})
it('CSV formula escaping',()=>{expect(csvCell('-1.2')).toBe('-1.2');expect(csvCell('-5')).toBe('-5');expect(csvCell('=CMD()')).toBe("'=CMD()")})
