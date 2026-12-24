import { z } from 'zod'

const iso = z.string().min(1)
const weatherSchema = z.object({
  temp:z.string().optional(), windSpeed:z.string().optional(), windDirection:z.number().optional(),
  humidity:z.string().optional(), pressure:z.string().optional(), mirage:z.string().optional(), light:z.string().optional(),
}).passthrough()
const ammoSchema = z.object({
  bullet:z.string().optional(), powderCharge:z.string().optional(), lot:z.string().optional(),
  mv:z.number().optional(), es:z.number().optional(), sd:z.number().optional(),
}).passthrough()
const score = z.enum(['V','5','4','3','2','1','M','']).or(z.literal(''))
const targetShot = z.object({
  phase: z.enum(['sighter','scoring']),
  index: z.number().int().nonnegative(),
  x: z.number().finite().min(0).max(400),
  y: z.number().finite().min(0).max(400),
  score: z.enum(['V','5','4','3','2','1','M']),
}).passthrough()
export const rifleSchema = z.object({ id:z.string(), name:z.string(), calibre:z.string(), activeBarrelId:z.string(), expectedBarrelLife:z.number(), cleaningInterval:z.number(), archived:z.boolean().optional(), createdAt:iso, updatedAt:iso }).passthrough()
export const barrelLogSchema = z.object({ id:z.string(), rifleId:z.string(), barrelId:z.string(), date:iso, source:z.enum(['fclass','prs','manual','Cleaning']), category:z.string(), rounds:z.number(), createdAt:iso }).passthrough()
export const fclassSchema = z.object({ id:z.string().min(1), date:iso, rifleId:z.string().min(1), barrelId:z.string().min(1), division:z.enum(['F/TR','F-Open','Practice','TR']), distance:z.number(), distanceUnit:z.enum(['yds','m']), sightersCount:z.number(), scoringShotsCount:z.number(), convertedMode:z.enum(['none','s2','both','s1_only']), blowOffRounds:z.number(), sighterScores:z.array(score), scoringScores:z.array(score), targetShots:z.array(targetShot).optional(), totalScore:z.number(), totalVs:z.number(), maxScore:z.number(), maxVs:z.number(), totalRoundsFired:z.number(), weather:z.object({}).passthrough(), ammo:z.object({}).passthrough(), createdAt:iso, updatedAt:iso }).passthrough()
const stageSchema = z.object({id:z.string(),name:z.string(),stageNumber:z.number(),parTime:z.number(),shotsAllowed:z.number(),distances:z.array(z.number()),positions:z.array(z.string()),scoringMode:z.enum(['shots','quick']),shotScores:z.array(z.enum(['HIT','MISS','UNFIRED'])),quickHits:z.number(),quickMisses:z.number(),roundsFired:z.number(),points:z.number()}).passthrough()
export const prsSchema = z.object({ id:z.string(), name:z.string(), date:iso, rifleId:z.string(), barrelId:z.string(), division:z.enum(['Open','Tactical','Production','Rimfire','Gas Gun','Other']), zeroRounds:z.number(), stages:z.array(stageSchema), totalHits:z.number(), totalPossiblePoints:z.number(), totalRoundsFired:z.number(), weather:weatherSchema.optional(), ammo:ammoSchema.optional(), createdAt:iso, updatedAt:iso }).passthrough()
export const photoSchema = z.object({ id:z.string(), parentType:z.enum(['fclass','prs_match','prs_stage']), parentId:z.string(), blob:z.instanceof(Blob), mimeType:z.string(), width:z.number(), height:z.number(), createdAt:iso }).passthrough()
const dopeRowSchema = z.object({id:z.string(),distance:z.number(),elevation:z.string(),wind:z.string(),status:z.enum(['Verified','Calculated'])}).passthrough()
export const dopeSchema = z.object({ id:z.string(), rifleId:z.string(), zeroDistance:z.number(), distanceUnit:z.enum(['yds','m']), adjustmentUnit:z.enum(['MIL','MOA']), rows:z.array(dopeRowSchema), updatedAt:iso }).passthrough()
export const rowSchemas: Record<string, z.ZodType> = { meta:z.object({key:z.string().min(1),value:z.union([z.string(),z.number()])}).passthrough(), rifles:rifleSchema, barrelLogs:barrelLogSchema, fclassShoots:fclassSchema, prsMatches:prsSchema, photos:photoSchema, dopeCards:dopeSchema }
