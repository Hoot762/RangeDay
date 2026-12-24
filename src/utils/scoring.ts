import type { ConvertedMode, Score } from '../types/models'

export function scorePoints(score: Score | '') { if (score === 'V' || score === '5') return 5; if (score === 'M' || !score) return 0; return Number(score) }
export function scoreVs(score: Score | '') { return score === 'V' ? 1 : 0 }

export function getConvertedSighterIndices(convertedMode: ConvertedMode, sighterScores: (Score|'')[]) {
  if (convertedMode === 'both') return sighterScores.flatMap((score, index) => score ? [index] : [])
  if (convertedMode === 's2' && sighterScores[1]) return [1]
  if (convertedMode === 's1_only' && !sighterScores[1] && sighterScores[0]) return [0]
  return []
}

export function getScorecardScores(convertedMode: ConvertedMode, sighterScores: (Score|'')[], scoringScores: (Score|'')[]) {
  const converted = getConvertedSighterIndices(convertedMode, sighterScores)
  return scoringScores.map((score, index) => {
    const sighterIndex = converted[index]
    return sighterIndex === undefined ? score : sighterScores[sighterIndex] ?? ''
  })
}

export function calculateFClass(input: { sightersCount:number; scoringShotsCount:number; convertedMode:ConvertedMode; blowOffRounds:number; sighterScores:(Score|'')[]; scoringScores:(Score|'')[] }) {
  const converted = new Set(getConvertedSighterIndices(input.convertedMode, input.sighterScores))
  const convertedCount = converted.size
  const scoringShotsEntered = input.scoringScores.filter(Boolean).length
  const nonConvertedSightersFired = input.sighterScores.filter((score, i) => score && !converted.has(i)).length
  const totalRoundsFired = scoringShotsEntered + nonConvertedSightersFired + Math.max(0, input.blowOffRounds)
  const allScores = input.scoringScores.slice(0, input.scoringShotsCount)
  const totalScore = allScores.reduce((sum, s) => sum + scorePoints(s), 0)
  const totalVs = allScores.reduce((sum, s) => sum + scoreVs(s), 0)
  return { totalScore, totalVs, maxScore: input.scoringShotsCount * 5, maxVs: input.scoringShotsCount, totalRoundsFired, convertedCount, nonConvertedSightersFired, scoringShotsEntered }
}

export function aggregatePRSStages(stages: { scoringMode:'shots'|'quick'; shotScores:('HIT'|'MISS'|'UNFIRED')[]; quickHits:number; quickMisses:number; shotsAllowed:number }[]) {
  let hits = 0, possible = 0, rounds = 0
  for (const stage of stages) {
    if (stage.scoringMode === 'shots') {
      for (const score of stage.shotScores) if (score !== 'UNFIRED') rounds++
      hits += stage.shotScores.filter(s => s === 'HIT').length
      possible += stage.shotsAllowed
    } else {
      const fired = stage.quickHits + stage.quickMisses
      rounds += fired
      hits += stage.quickHits
      possible += stage.shotsAllowed
    }
  }
  return { hits, possible, rounds }
}

export function roundsSinceCleaning(logs: {rounds:number; date:string; category:string}[], cleanedDates: string[]) {
  if (!cleanedDates.length) return logs.reduce((sum, l) => sum + l.rounds, 0)
  const latest = cleanedDates.sort().at(-1)!
  return logs.filter(l => l.date > latest).reduce((sum, l) => sum + l.rounds, 0)
}
