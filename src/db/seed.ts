import { db } from './database'
import type { FClassShoot, PRSMatch, Rifle, DopeCard } from '../types/models'

export function markSeededOnce() {
  localStorage.setItem('seededOnce','1')
}

export async function seedIfNeeded() {
  if (localStorage.getItem('seededOnce')) return
  if (await db.rifles.count()) { markSeededOnce(); return }
  const now = new Date().toISOString(); const today = new Date().toISOString().slice(0,10)
  const rifles: Rifle[] = [
    {id:'rifle-ftr',name:'F/TR Competition',calibre:'308 Win',action:'Rem 40X',barrelMaker:'Bartlein',barrelContour:'Heavy Palma',barrelLength:'30 inch',barrelTwist:'1:11',optic:'March 8-80x',activeBarrelId:'barrel-ftr-1',expectedBarrelLife:2500,cleaningInterval:150,notes:'F/TR match rifle',createdAt:now,updatedAt:now,isSample:true},
    {id:'rifle-prs',name:'PRS Tactical 6.5',calibre:'6.5 Creedmoor',action:'Impact 737R',barrelMaker:'Proof',barrelContour:'Sendero',barrelLength:'26 inch',barrelTwist:'1:8',optic:'Tangent Theta 5-25x',activeBarrelId:'barrel-prs-1',expectedBarrelLife:2500,cleaningInterval:150,notes:'Field setup',createdAt:now,updatedAt:now,isSample:true}
  ]
  const f1:FClassShoot={id:'fclass-1',title:'Regional 800m',date:today,range:'Midway Range',distance:800,distanceUnit:'yds',rifleId:'rifle-ftr',barrelId:'barrel-ftr-1',division:'F/TR',sightersCount:2,scoringShotsCount:15,convertedMode:'none',blowOffRounds:2,sighterScores:['V','5'],scoringScores:['V','V','5','V','5','4','V','5','V','5','5','V','4','5','V'],totalScore:73,totalVs:7,maxScore:75,maxVs:15,totalRoundsFired:19,weather:{},ammo:{mv:2800},createdAt:now,updatedAt:now,isSample:true}
  const f2:FClassShoot={...f1,id:'fclass-2',title:'1000 Yard Match',date:'2026-10-18',distance:1000,scoringShotsCount:20,sighterScores:['V','5'],scoringScores:['V','V','5','V','5','4','V','5','V','5','5','V','4','5','V','5','V','4','5','V'],totalScore:97,totalVs:9,maxScore:100,maxVs:20,totalRoundsFired:24,updatedAt:'2026-10-18T12:00:00.000Z',isSample:true}
  const f3:FClassShoot={...f1,id:'fclass-3',title:'Club 2+12',date:'2026-09-27',distance:600,scoringShotsCount:12,convertedMode:'both',blowOffRounds:1,sighterScores:['V','5'],scoringScores:['V','5','V','5','4','V','5','V','5','5','V','4'],totalScore:58,totalVs:5,maxScore:60,maxVs:12,totalRoundsFired:13,updatedAt:'2026-09-27T12:00:00.000Z',isSample:true}
  const prs:PRSMatch={id:'prs-1',name:'Saturday Field Match',date:'2026-11-08',location:'Hill 300',rifleId:'rifle-prs',barrelId:'barrel-prs-1',division:'Open',zeroRounds:5,stages:[
    {id:'p1',name:'Prone',stageNumber:1,parTime:90,shotsAllowed:10,distances:[300,420],positions:['Prone'],scoringMode:'shots',shotScores:['HIT','HIT','HIT','MISS','HIT','HIT','MISS','HIT','HIT','HIT'],quickHits:8,quickMisses:2,roundsFired:10,points:8},
    {id:'p2',name:'Tank Trap',stageNumber:2,parTime:90,shotsAllowed:10,distances:[550],positions:['Tank Trap','Prone'],scoringMode:'quick',shotScores:[],quickHits:7,quickMisses:3,roundsFired:10,points:7},
    {id:'p3',name:'Rooftop',stageNumber:3,parTime:120,shotsAllowed:10,distances:[700],positions:['Rooftop','Standing'],scoringMode:'shots',shotScores:['HIT','MISS','HIT','HIT','MISS','HIT','HIT','MISS','UNFIRED','UNFIRED'],quickHits:5,quickMisses:3,roundsFired:8,points:5},
    {id:'p4',name:'Tripod',stageNumber:4,parTime:90,shotsAllowed:10,distances:[380],positions:['Tripod','Kneeling'],scoringMode:'quick',shotScores:[],quickHits:6,quickMisses:4,roundsFired:10,points:6},
    {id:'p5',name:'Barricade',stageNumber:5,parTime:90,shotsAllowed:10,distances:[620],positions:['Barricade','Weak Side'],scoringMode:'shots',shotScores:['HIT','HIT','MISS','HIT','MISS','HIT','MISS','HIT','HIT','MISS'],quickHits:6,quickMisses:4,roundsFired:10,points:6},
    {id:'p6',name:'KYL Rack',stageNumber:6,parTime:120,shotsAllowed:10,distances:[850],positions:['KYL Rack','Standing'],scoringMode:'quick',shotScores:[],quickHits:5,quickMisses:5,roundsFired:10,points:5}
  ],totalHits:37,totalPossiblePoints:60,totalRoundsFired:63,weather:{temp:'21',windSpeed:'8'},ammo:{bullet:'147 ELD-M',mv:2710},createdAt:now,updatedAt:now,isSample:true}
  const dope:DopeCard[]=[{id:'dope-ftr',rifleId:'rifle-ftr',zeroDistance:100,distanceUnit:'yds',adjustmentUnit:'MOA',windReference:'10 mph full value',rows:[{id:'d1',distance:100,elevation:'0',wind:'0',status:'Verified'},{id:'d2',distance:500,elevation:'4.2',wind:'1.2 R',status:'Verified'}],updatedAt:now,isSample:true},{id:'dope-prs',rifleId:'rifle-prs',zeroDistance:100,distanceUnit:'yds',adjustmentUnit:'MOA',windReference:'10 mph full value',rows:[{id:'d3',distance:100,elevation:'0',wind:'0',status:'Verified'},{id:'d4',distance:600,elevation:'3.9',wind:'1.1 R',status:'Calculated'}],updatedAt:now,isSample:true}]
  await db.meta.bulkPut([{key:'app',value:'range-day'},{key:'schemaVersion',value:1},{key:'appVersion',value:'1.0.0'}])
  await db.transaction('rw', db.rifles,db.fclassShoots,db.prsMatches,db.dopeCards,db.barrelLogs, async()=>{
    await db.rifles.bulkPut(rifles); await db.fclassShoots.bulkPut([f1,f2,f3]); await db.prsMatches.put(prs); await db.dopeCards.bulkPut(dope)
    await db.barrelLogs.bulkPut([
      {id:'log-ftr-1',rifleId:'rifle-ftr',barrelId:'barrel-ftr-1',date:'2026-01-01',source:'manual',sourceId:'initial-ftr',category:'Initial Count',rounds:1084,createdAt:now,isSample:true,note:'Seeded initial count'},
      {id:'log-prs-1',rifleId:'rifle-prs',barrelId:'barrel-prs-1',date:'2026-01-01',source:'manual',sourceId:'initial-prs',category:'Initial Count',rounds:1757,createdAt:now,isSample:true,note:'Seeded initial count'},
      ...[f1,f2,f3].map(shoot=>({id:`log-${shoot.id}`,rifleId:shoot.rifleId,barrelId:shoot.barrelId,date:shoot.date,source:'fclass' as const,sourceId:shoot.id,category:'Shoot',rounds:shoot.totalRoundsFired,createdAt:shoot.createdAt,isSample:true})),
      {id:'log-prs-match',rifleId:prs.rifleId,barrelId:prs.barrelId,date:prs.date,source:'prs',sourceId:prs.id,category:'Match',rounds:prs.totalRoundsFired,createdAt:prs.createdAt,isSample:true}
    ])
  })
  markSeededOnce()
}
