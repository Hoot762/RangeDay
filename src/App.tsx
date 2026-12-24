import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Home, Crosshair, Target, Settings, History, Shield, Sun, Moon, Plus, Download, Trash2, Camera, ChevronRight, LayoutDashboard, RefreshCw } from 'lucide-react'
import { db } from './db/database'
import { markSeededOnce, seedIfNeeded } from './db/seed'
import { saveFClass, savePRS, deleteFClass, deletePRS, deleteRifle, setRifleArchived, clearSampleData } from './db/repositories'
import { calculateFClass, getConvertedSighterIndices, getScorecardScores, aggregatePRSStages, roundsSinceCleaning } from './utils/scoring'
import type { BarrelLog, PhotoRow, FClassShoot, PRSMatch, Rifle, DopeCard, Score, TargetShot } from './types/models'
import { chooseBackupDestination, saveBlob } from './utils/fileIO'
import { downloadCsv, toCsv } from './utils/csv'
import { compressPhoto } from './utils/photos'
import { exportBackup, inspectBackup, restoreBackup } from './db/backup'
import { TargetDiagram } from './components/TargetDiagram'
import { UpdateNotice } from './components/UpdateNotice'
import { BISLEY_F_CLASS_DIAGRAM, BISLEY_TR_DIAGRAM, estimateTargetScore, estimateTRTargetScore, F_CLASS_DISTANCES, TR_DISTANCES, targetPoint } from './utils/targets'
import { dashboardEntries, filterDashboardEntries, type DashboardFilters, type DashboardKind } from './utils/dashboard'
import { getCloudSyncStatus, importCurrentLocalShoots, importShootFile, initializeCloudSync, subscribeCloudSyncStatus, syncNow, type SyncStatus } from './cloud/sync'

const tabs=['Home','Dashboard','Log','DOPE','Rifles','History'] as const
type Tab=typeof tabs[number]|'Settings'
type LogKind='fclass'|'tr'|'prs'

export default function App(){
 const [tab,setTab]=useState<Tab>('Home'); const [theme,setTheme]=useState(localStorage.getItem('theme')||'dark'); const [ready,setReady]=useState(false); const [startupError,setStartupError]=useState(''); const [logKind,setLogKind]=useState<LogKind>('fclass')
 const rifles=useLiveQuery(()=>db.rifles.toArray(),[])??[]; const fclasses=useLiveQuery(()=>db.fclassShoots.toArray(),[])??[]; const prs=useLiveQuery(()=>db.prsMatches.toArray(),[])??[]; const dope=useLiveQuery(()=>db.dopeCards.toArray(),[])??[]; const logs=useLiveQuery(()=>db.barrelLogs.toArray(),[])??[]; const photos=useLiveQuery(()=>db.photos.toArray(),[])??[]
 const {needRefresh:[needRefresh,setNeedRefresh],updateServiceWorker}=useRegisterSW()
 const [cloudStatus,setCloudStatus]=useState<SyncStatus>(()=>getCloudSyncStatus())
 useEffect(()=>subscribeCloudSyncStatus(()=>setCloudStatus(getCloudSyncStatus())),[])
 useEffect(()=>{seedIfNeeded().then(()=>{initializeCloudSync();setReady(true)}).catch(error=>setStartupError(error instanceof Error?error.message:'Could not open local data'))},[])
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('theme',theme)},[theme])
 if(startupError)return <main className="card" role="alert">Could not open local data: {startupError}. Your data has not been cleared. Please reload.</main>
 if(!ready)return <main className="min-h-dvh grid place-items-center"><div className="text-center"><Crosshair className="mx-auto mb-3"/><p>Loading Range Day…</p></div></main>
 return <div className="app-shell">
  <aside className="desktop-nav"><button className="brand" onClick={()=>setTab('Home')}><Crosshair/><span>Range Day</span></button>{tabs.map(t=><button key={t} className={tab===t?'nav-active':''} onClick={()=>setTab(t)}>{iconFor(t)}<span>{t}</span></button>)}</aside>
  <main className="main-content"><header className="topbar"><div><p className="eyebrow">Precision rifle log</p><h1>{tab}</h1></div><div className="flex gap-2 items-center"><span className={`sync-status sync-${cloudStatus.state}`} role="status">{cloudStatus.state==='local'?'Local Mode':cloudStatus.state==='synced'?`Synced${cloudStatus.email?` · ${cloudStatus.email}`:''}`:cloudStatus.state==='pending'?'Offline / Pending Sync':'Auth Required'}</span>{cloudStatus.state!=='local'&&<button className="icon-btn" aria-label="Sync now" title="Sync now" onClick={()=>void syncNow()}><RefreshCw/></button>}<button className="icon-btn" aria-label="Toggle theme" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun/>:<Moon/>}</button><button className="icon-btn" aria-label="Settings" onClick={()=>setTab('Settings')}><Settings/></button></div></header>
   {tab==='Home'&&<HomePage setTab={setTab} setLogKind={setLogKind} rifles={rifles.filter(r=>!r.archived)} logs={logs} fclasses={fclasses} prs={prs} photos={photos}/>} {tab==='Dashboard'&&<DashboardPage fclasses={fclasses} prs={prs} rifles={rifles} photos={photos} logs={logs}/>} {tab==='Log'&&<LogPage rifles={rifles.filter(r=>!r.archived)} initialKind={logKind}/>} {tab==='DOPE'&&<DopePage rifles={rifles} cards={dope}/>} {tab==='Rifles'&&<RiflePage rifles={rifles} logs={logs}/>} {tab==='History'&&<HistoryPage fclasses={fclasses} prs={prs} rifles={rifles} photos={photos}/>} {tab==='Settings'&&<SettingsPage/>}
  </main><nav className="mobile-nav">{tabs.map(t=><button key={t} className={tab===t?'nav-active':''} onClick={()=>setTab(t)}>{iconFor(t)}<span>{t}</span></button>)}</nav>{import.meta.env.PROD&&<UpdateNotice needRefresh={needRefresh} onReload={updateServiceWorker} onDismiss={()=>setNeedRefresh(false)}/>}
 </div>
}
function iconFor(t:Tab){if(t==='Home')return <Home/>;if(t==='Dashboard')return <LayoutDashboard/>;if(t==='Log')return <Target/>;if(t==='DOPE')return <Crosshair/>;if(t==='Rifles')return <Shield/>;if(t==='History')return <History/>;return <Settings/>}

function HomePage({setTab,setLogKind,rifles,logs,fclasses,prs,photos}:{setTab:(t:Tab)=>void;setLogKind:(k:LogKind)=>void;rifles:Rifle[];logs:BarrelLog[];fclasses:FClassShoot[];prs:PRSMatch[];photos:PhotoRow[]}){const active=rifles[0];const barrel=logs.filter(l=>l.rifleId===active?.id&&l.barrelId===active?.activeBarrelId).reduce((s,l)=>s+l.rounds,0);const pct=active?Math.round(barrel/active.expectedBarrelLife*100):0;const fclassOnly=fclasses.filter(f=>f.division!=='TR')
 return <div className="page-stack"><div className="card quick-actions"><h2>Quick actions</h2><div className="grid-buttons"><button onClick={()=>{setLogKind('fclass');setTab('Log')}}><Plus/><span>New F-Class Shoot</span></button><button onClick={()=>{setLogKind('tr');setTab('Log')}}><Plus/><span>New TR Shoot</span></button><button onClick={()=>{setLogKind('prs');setTab('Log')}}><Plus/><span>New PRS Match</span></button><button onClick={()=>setTab('Rifles')}><Target/><span>Log Manual Rounds</span></button><button onClick={()=>setTab('DOPE')}><Crosshair/><span>Open DOPE Card</span></button></div></div>{fclasses.some(f=>f.isSample)&&<div className="banner"><strong>Sample data is active.</strong><button onClick={()=>setTab('Settings')}>Clear sample data <ChevronRight/></button></div>}{active&&<div className="card"><div className="flex-between"><div><p className="eyebrow">Active rifle</p><h2>{active.name}</h2></div><span className={pct>=90?'status-red':pct>=70?'status-amber':'status-green'}>{pct}% barrel life</span></div><div className="progress"><i style={{width:`${Math.min(100,pct)}%`}}/></div><p className="tabular text-sm mt-2">{barrel.toLocaleString()} / {active.expectedBarrelLife.toLocaleString()} rounds</p></div>}<div className="summary-grid"><Summary title="Recent F-Class" value={fclassOnly.length?`${Math.round(fclassOnly.reduce((s,f)=>s+f.totalScore/f.maxScore*100,0)/fclassOnly.length)}%`:'—'}/><Summary title="Recent PRS Hits" value={prs.length?`${Math.round(prs.reduce((s,p)=>s+p.totalHits,0)/Math.max(1,prs.reduce((s,p)=>s+p.totalPossiblePoints,0))*100)}%`:'—'}/><Summary title="Rounds This Year" value={logs.filter(l=>l.date.startsWith(String(new Date().getFullYear()))).reduce((s,l)=>s+l.rounds,0).toLocaleString()}/></div><div className="card"><h2>Recent sessions</h2>{[...fclasses.map(f=>({kind:f.division==='TR'?'TR':'F-Class',title:f.title||(f.division==='TR'?'TR Shoot':'F-Class Shoot'),date:f.date,photo:photos.some(p=>p.parentId===f.id)})),...prs.map(p=>({kind:'PRS',title:p.name,date:p.date,photo:photos.some(x=>x.parentId===p.id)}))].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5).map((x,i)=><div className="session-row" key={i}><span>{x.kind}</span><strong>{x.title}</strong><small>{x.date}</small>{x.photo&&<Camera/>}</div>)}</div></div>
}
function Summary({title,value}:{title:string;value:string}){return <div className="card summary"><p>{title}</p><strong>{value}</strong></div>}

function LogPage({rifles,initialKind}:{rifles:Rifle[];initialKind:LogKind}){const [kind,setKind]=useState(initialKind);return <div><div className="segmented"><button className={kind==='fclass'?'active':''} onClick={()=>setKind('fclass')}>F-Class</button><button className={kind==='tr'?'active':''} onClick={()=>setKind('tr')}>TR</button><button className={kind==='prs'?'active':''} onClick={()=>setKind('prs')}>PRS</button></div>{kind==='prs'?<PRSForm rifles={rifles}/>:<FClassForm key={kind} rifles={rifles} discipline={kind}/>}</div>}

function FClassForm({rifles,discipline}:{rifles:Rifle[];discipline:'fclass'|'tr'}){
 const [shootId]=useState(()=>crypto.randomUUID())
 const [createdAt]=useState(()=>new Date().toISOString())
 const [photoStatus,setPhotoStatus]=useState('')
 const [photoBusy,setPhotoBusy]=useState(false)
 const [saveStatus,setSaveStatus]=useState('')
 const [preset,setPreset]=useState('2+15')
 const [scores,setScores]=useState<(Score|'')[]>(Array(15).fill(''))
 const [sighters,setSighters]=useState<(Score|'')[]>(['',''])
 const [mode,setMode]=useState<'none'|'s2'|'both'|'s1_only'>('none')
 const [blow,setBlow]=useState(0)
 const [date,setDate]=useState(()=>new Date().toISOString().slice(0,10))
 const [rifleId,setRifleId]=useState(rifles[0]?.id||'')
 const [shootMode,setShootMode]=useState(false)
 const [targetMode,setTargetMode]=useState(false)
 const [targetDistance,setTargetDistance]=useState(600)
 const [targetShots,setTargetShots]=useState<TargetShot[]>([])
 const [selectedTarget,setSelectedTarget]=useState<Pick<TargetShot,'phase'|'index'>|null>(null)
 const [phase,setPhase]=useState<'sighter'|'scoring'>('sighter')
 const [sighterIndex,setSighterIndex]=useState(0)
 const [scoringIndex,setScoringIndex]=useState(0)
 const [undoStack,setUndoStack]=useState<(() => void)[]>([])
 const rifle=rifles.find(r=>r.id===rifleId)
 function changePreset(next:string){
  setPreset(next)
  const count=next==='2+12'?12:next==='2+10'?10:next==='2+20'?20:15
  setScores(Array(count).fill(''))
  setScoringIndex(0)
  setTargetShots(shots=>shots.filter(shot=>shot.phase!=='scoring'))
  setSelectedTarget(null)
  setUndoStack([])
 }
 const selectedShot=targetShots.find(shot=>shot.phase===selectedTarget?.phase&&shot.index===selectedTarget.index)
 const convertedSighterIndices=getConvertedSighterIndices(mode,sighters)
 const scorecardScores=getScorecardScores(mode,sighters,scores)
 function firstOpenScoringIndex(from=0){return scores.findIndex((score,index)=>index>=from&&index>=convertedSighterIndices.length&&!score)}
 function changeConversionMode(next:typeof mode){if(next!==mode&&scores.some(Boolean)){setSaveStatus('Undo scoring shots before changing convertible sighters.');return}setMode(next);setSaveStatus('')}
 function changeSighter(index:number,score:Score|''){if(scores.some(Boolean)){setSaveStatus('Undo scoring shots before changing sighters.');return}setSighters(values=>values.map((value,i)=>i===index?score:value));setTargetShots(shots=>shots.filter(shot=>!(shot.phase==='sighter'&&shot.index===index)));setUndoStack([]);if(index===1&&score&&mode==='s1_only')setMode('none');setSaveStatus('')}
 const calc=calculateFClass({sightersCount:2,scoringShotsCount:scores.length,convertedMode:mode,blowOffRounds:blow,sighterScores:sighters,scoringScores:scorecardScores})
 async function addPhotos(files:FileList|null){if(!files?.length)return;setPhotoBusy(true);setPhotoStatus('Compressing…');try{for(const file of Array.from(files)){const {blob,width,height}=await compressPhoto(file);await db.photos.put({id:crypto.randomUUID(),parentType:'fclass',parentId:shootId,blob,mimeType:'image/jpeg',width,height,createdAt:new Date().toISOString()})}setPhotoStatus(`${files.length} photo(s) attached`)}catch(error){setPhotoStatus(`Photo upload failed; some photos may have been attached: ${error instanceof Error?error.message:'Unknown error'}`)}finally{setPhotoBusy(false)}}
 async function save(){
  if(!rifle){setSaveStatus('Choose a rifle before saving.');return}
  if(!date){setSaveStatus('Choose a date before saving.');return}
  if(!Number.isInteger(blow)||blow<0){setSaveStatus('Blow-off rounds must be a non-negative whole number.');return}
  try{
   await saveFClass({id:shootId,title:discipline==='tr'?'TR Session':'F-Class Session',date,rifleId,barrelId:rifle.activeBarrelId,division:discipline==='tr'?'TR':'F/TR',distance:targetDistance,distanceUnit:'yds',sightersCount:2,scoringShotsCount:scores.length,convertedMode:mode,blowOffRounds:blow,sighterScores:sighters,scoringScores:scorecardScores,targetShots,targetDiagram:discipline==='tr'?BISLEY_TR_DIAGRAM:BISLEY_F_CLASS_DIAGRAM,weather:{},ammo:{},createdAt,updatedAt:new Date().toISOString(),...calc})
   setSaveStatus('Shoot and target marks saved on this device.')
  }catch(error){setSaveStatus(`Could not save shoot: ${error instanceof Error?error.message:'Unknown error'}`)}
 }
 function startShoot(){setShootMode(true);setTargetMode(false);setPhase('sighter');setSighterIndex(0);setScoringIndex(firstOpenScoringIndex());setUndoStack([])}
 function recordScore(score:Score){
  if(phase==='sighter'){
   const index=sighterIndex
   const previous=sighters[index]||''
   const previousMark=targetShots.find(t=>t.phase==='sighter'&&t.index===index)
   setUndoStack(stack=>[...stack,()=>{setSighters(a=>a.map((v,i)=>i===index?previous:v));if(previousMark)setTargetShots(a=>[...a,previousMark]);setPhase('sighter');setSighterIndex(index)}])
   setSighters(a=>a.map((v,i)=>i===index?score:v))
   setTargetShots(a=>a.filter(t=>!(t.phase==='sighter'&&t.index===index)))
   if(index===0){setSighterIndex(1)} else {setPhase('scoring');setScoringIndex(firstOpenScoringIndex())}
  } else {
   const index=scoringIndex
   if(index<0||index>=scores.length||index<convertedSighterIndices.length)return
   const previous=scores[index]||''
   const previousMark=targetShots.find(t=>t.phase==='scoring'&&t.index===index)
   setUndoStack(stack=>[...stack,()=>{setScores(a=>a.map((v,i)=>i===index?previous:v));if(previousMark)setTargetShots(a=>[...a,previousMark]);setPhase('scoring');setScoringIndex(index)}])
   setScores(a=>a.map((v,i)=>i===index?score:v))
   setTargetShots(a=>a.filter(t=>!(t.phase==='scoring'&&t.index===index)))
   const next=firstOpenScoringIndex(index+1)
   setScoringIndex(next<0?-1:next)
  }
 }
 function skipSighter(){if(phase!=='sighter')return;setSaveStatus('');setSighters(a=>a.map((v,i)=>i===sighterIndex?'':v));setTargetShots(a=>a.filter(t=>!(t.phase==='sighter'&&t.index===sighterIndex)));if(sighterIndex===0)setSighterIndex(1);else {setPhase('scoring');setScoringIndex(firstOpenScoringIndex())}}
 function undo(){const action=undoStack.at(-1);if(!action)return;action();setSaveStatus('');setUndoStack(stack=>stack.slice(0,-1))}
 function startTarget(){if(targetMode)return;const nextSighter=sighters.findIndex(s=>!s);setShootMode(false);setTargetMode(true);setPhase(nextSighter<0?'scoring':'sighter');setSighterIndex(nextSighter<0?0:nextSighter);setScoringIndex(firstOpenScoringIndex());setUndoStack([])}
 function markTarget(event:MouseEvent<SVGSVGElement>){
  if(phase==='scoring' && (scoringIndex<0||scoringIndex<convertedSighterIndices.length)) return
  const {x,y}=targetPoint(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect())
  const score=discipline==='tr'?estimateTRTargetScore(targetDistance,'yds',x,y):estimateTargetScore(targetDistance,'yds',x,y)
  if(!score){setSaveStatus('Could not estimate a score for this target position.');return}
  setSaveStatus('')
  if(phase==='sighter'){
   const index=sighterIndex
   const previous=sighters[index] || ''
   const previousMark=targetShots.find(t=>t.phase==='sighter'&&t.index===index)
   setUndoStack(stack=>[...stack,()=>{setSighters(a=>a.map((v,i)=>i===index?previous:v));setTargetShots(a=>[...a.filter(t=>!(t.phase==='sighter'&&t.index===index)),...(previousMark?[previousMark]:[])]);setSelectedTarget(previousMark?{phase:'sighter',index}:null);setPhase('sighter');setSighterIndex(index)}])
   setSighters(a=>a.map((v,i)=>i===index?score:v))
   setTargetShots(a=>[...a.filter(t=>!(t.phase==='sighter'&&t.index===index)),{phase:'sighter',index,x,y,score}])
   setSelectedTarget({phase:'sighter',index})
   if(index===0)setSighterIndex(1);else {setPhase('scoring');setScoringIndex(firstOpenScoringIndex())}
  }else{
   const index=scoringIndex
   if(index<0||index>=scores.length||index<convertedSighterIndices.length)return
   const previous=scores[index] || ''
   const previousMark=targetShots.find(t=>t.phase==='scoring'&&t.index===index)
   setUndoStack(stack=>[...stack,()=>{setScores(a=>a.map((v,i)=>i===index?previous:v));setTargetShots(a=>[...a.filter(t=>!(t.phase==='scoring'&&t.index===index)),...(previousMark?[previousMark]:[])]);setSelectedTarget(previousMark?{phase:'scoring',index}:null);setPhase('scoring');setScoringIndex(index)}])
   setScores(a=>a.map((v,i)=>i===index?score:v))
   setTargetShots(a=>[...a.filter(t=>!(t.phase==='scoring'&&t.index===index)),{phase:'scoring',index,x,y,score}])
   setSelectedTarget({phase:'scoring',index})
   const next=firstOpenScoringIndex(index+1)
   setScoringIndex(next<0?-1:next)
  }
 }
 function updateTargetShot(shot:TargetShot,point:Pick<TargetShot,'x'|'y'>,score:Score){
  if(shot.x===point.x&&shot.y===point.y&&shot.score===score)return
  const matches=(target:TargetShot)=>target.phase===shot.phase&&target.index===shot.index
  const setScore=shot.phase==='sighter'?setSighters:setScores
  setUndoStack(stack=>[...stack,()=>{setScore(values=>values.map((value,index)=>index===shot.index?shot.score:value));setTargetShots(shots=>shots.map(target=>matches(target)?shot:target));setSelectedTarget({phase:shot.phase,index:shot.index})}])
  setScore(values=>values.map((value,index)=>index===shot.index?score:value))
  setTargetShots(shots=>shots.map(target=>matches(target)?{...target,...point,score}:target))
  setSelectedTarget({phase:shot.phase,index:shot.index})
  setSaveStatus('')
 }
 function moveTargetShot(shot:TargetShot,point:Pick<TargetShot,'x'|'y'>){
  const score=discipline==='tr'?estimateTRTargetScore(targetDistance,'yds',point.x,point.y):estimateTargetScore(targetDistance,'yds',point.x,point.y)
  if(!score){setSaveStatus('Could not estimate a score for this target position.');return}
  updateTargetShot(shot,point,score)
 }
 function enterScoring(){setPhase('scoring');setScoringIndex(firstOpenScoringIndex())}

 return <div className="card form"><h2>{discipline==='tr'?'TR':'F-Class'} Session</h2>
  <div className="mode-tabs"><button className={!shootMode&&!targetMode?'active':''} onClick={()=>{setShootMode(false);setTargetMode(false)}}>Details & Scores</button><button className={shootMode?'active':''} onClick={startShoot}>Rapid Pad</button><button className={targetMode?'active':''} onClick={startTarget}>Target View</button></div>
  <div className="grid-inputs"><label>Date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label>Preset<select value={preset} onChange={e=>changePreset(e.target.value)}><option>2+15</option><option>2+20</option><option>2+12</option><option>2+10</option></select></label><label>Rifle<select value={rifleId} onChange={e=>setRifleId(e.target.value)}>{rifles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label>Convertible sighters<select value={mode} onChange={e=>changeConversionMode(e.target.value as typeof mode)}><option value="none">None</option><option value="s2">Convert S2</option><option value="both">Convert both</option><option value="s1_only">Convert S1 only</option></select></label></div>
  {!shootMode&&!targetMode&&<div className="flex gap-2"><label>S1<select value={sighters[0]} onChange={e=>changeSighter(0,e.target.value as Score|'')}><option value="">—</option>{['V','5','4','3','2','1','M'].map(s=><option key={s}>{s}</option>)}</select></label><label>S2<select value={sighters[1]} onChange={e=>changeSighter(1,e.target.value as Score|'')}><option value="">—</option>{['V','5','4','3','2','1','M'].map(s=><option key={s}>{s}</option>)}</select></label></div>}
  {targetMode?<div className="target-screen"><div className="shoot-progress"><span>{phase==='sighter'?`Sighter ${sighterIndex+1} of 2`:scoringIndex>=0?`Shot ${scoringIndex+1} of ${scores.length}`:'Scoring complete'}</span><strong>{calc.totalScore}.{calc.totalVs}V</strong></div><label>Range<select disabled={targetShots.length>0} value={targetDistance} onChange={e=>setTargetDistance(Number(e.target.value))}>{(discipline==='tr'?TR_DISTANCES:F_CLASS_DISTANCES).map(d=><option key={d} value={d}>{d} yd</option>)}</select></label><p>Bisley {discipline==='tr'?'TR':'F-Class'} ring proportions from the <a href={`https://nra.org.uk/wp-content/uploads/NRA-Handbook-2026-volumes-1-3-the-Bisley-bible-complete.pdf#page=${discipline==='tr'?119:120}`} target="_blank" rel="noreferrer">2026 NRA Handbook, Appendix V</a>. Tap to add a shot; hold and drag a mark to move it. Scores are estimates based on the mark's centre, without bullet diameter. Check and adjust against the official scorecard. Clear marks before changing range.</p>
   <TargetDiagram key={discipline==='tr' && targetDistance>=800 ? targetDistance : undefined} discipline={discipline} distance={targetDistance} unit="yds" shots={targetShots} selected={selectedTarget} onClick={markTarget} onSelectShot={shot=>setSelectedTarget({phase:shot.phase,index:shot.index})} onMoveShot={moveTargetShot}/>
   <div className="target-marker-list">{targetShots.map((shot)=><button key={`${shot.phase}-${shot.index}`} className="target-chip" aria-pressed={shot.phase===selectedTarget?.phase&&shot.index===selectedTarget.index} onClick={()=>setSelectedTarget({phase:shot.phase,index:shot.index})}>{shot.phase==='sighter'?`S${shot.index+1}`:shot.index+1}: {shot.score}</button>)}</div>
   {selectedShot&&<div className="target-adjust" role="group" aria-label="Adjust selected shot score"><p>Selected {selectedShot.phase==='sighter'?`Sighter ${selectedShot.index+1}`:`Shot ${selectedShot.index+1}`}: <strong>{selectedShot.score}</strong>. Adjust if needed:</p><div className="score-pad">{(['V','5','4','3','2','1','M'] as Score[]).map(score=><button key={score} aria-pressed={score===selectedShot.score} onClick={()=>updateTargetShot(selectedShot,{x:selectedShot.x,y:selectedShot.y},score)}>{score}</button>)}</div></div>}
   <div className="shoot-actions"><button className="btn" onClick={undo} disabled={!undoStack.length}>Undo</button>{phase==='sighter'?<button className="btn" onClick={skipSighter}>Skip Sighter</button>:<button className="btn" onClick={enterScoring}>Jump to scoring</button>}<button className="btn" onClick={()=>{setSaveStatus('');setTargetShots([]);setSelectedTarget(null);setSighters(['','']);setScores(a=>a.map(()=>''));setPhase('sighter');setSighterIndex(0);setScoringIndex(0);setUndoStack([])}}>Clear marks</button></div>
  </div>:shootMode?<div className="shoot-screen"><div className="shoot-progress"><span>{phase==='sighter'?`Sighter ${sighterIndex+1} of 2`:scoringIndex>=0?`Shot ${scoringIndex+1} of ${scores.length}`:'Scoring complete'}</span><strong>{calc.totalScore}.{calc.totalVs}V</strong></div>
   <div className="sighter-status"><span className={convertedSighterIndices.includes(0)?'converted':''}>S1 <b>{sighters[0]||'—'}</b></span><span className={convertedSighterIndices.includes(1)?'converted':''}>S2 <b>{sighters[1]||'—'}</b></span></div>
   <div className="score-pad shoot-pad">{(['V','5','4','3','2','1','M'] as Score[]).map(s=><button key={s} className={`score-${s.toLowerCase()}`} onClick={()=>recordScore(s)}>{s}</button>)}</div>
   <div className="shoot-actions"><button className="btn" onClick={undo} disabled={!undoStack.length}>Undo</button>{phase==='sighter'?<button className="btn" onClick={skipSighter}>Skip Sighter</button>:<button className="btn" onClick={()=>setScoringIndex(firstOpenScoringIndex(scoringIndex))}>Keep position</button>}<button className="btn" onClick={enterScoring}>Jump to scoring</button></div>
  </div>:<div className="score-pad">{(['V','5','4','3','2','1','M'] as Score[]).map(s=><button key={s} onClick={()=>{const i=firstOpenScoringIndex();if(i>=0)setScores(a=>a.map((x,j)=>j===i?s:x))}}>{s}</button>)}</div>}
  <div className="shot-grid">{scorecardScores.map((x,i)=><button className={x?'filled':''} key={i} disabled={i<convertedSighterIndices.length} onClick={()=>{setShootMode(true);setTargetMode(false);setPhase('scoring');setScoringIndex(i);}}>{i+1}<b>{x||'—'}</b></button>)}</div>
  <label>Blow-off rounds<input inputMode="numeric" type="number" value={blow} onChange={e=>setBlow(Number(e.target.value))}/></label>
  <div className="score-summary"><strong>{calc.totalScore}.{calc.totalVs}V / {calc.maxScore}.{calc.maxVs}V</strong><span>{calc.totalRoundsFired} rounds fired</span></div>
  <div className="grid-buttons"><label className="btn" style={{textAlign:'center'}}>Take Photo<input disabled={photoBusy} hidden type="file" accept="image/*" capture="environment" onChange={e=>addPhotos(e.target.files)}/></label><label className="btn" style={{textAlign:'center'}}>Choose from Library<input disabled={photoBusy} hidden type="file" accept="image/*" multiple onChange={e=>addPhotos(e.target.files)}/></label></div>{photoStatus&&<p role="status">{photoStatus}</p>}<button className="btn primary" disabled={photoBusy} onClick={save}>Save Shoot</button>{saveStatus&&<p role="status">{saveStatus}</p>}
 </div>
}

function PRSForm({rifles}:{rifles:Rifle[]}){const [matchId]=useState(()=>crypto.randomUUID());const [stageId]=useState(()=>crypto.randomUUID());const [createdAt]=useState(()=>new Date().toISOString());const [photoStatus,setPhotoStatus]=useState('');const [photoBusy,setPhotoBusy]=useState(false);const [saveStatus,setSaveStatus]=useState('');const [name,setName]=useState('PRS Match');const [date,setDate]=useState(()=>new Date().toISOString().slice(0,10));const [rifleId,setRifleId]=useState(rifles[0]?.id||'');const [zero,setZero]=useState(5);const [hits,setHits]=useState(0);const [misses,setMisses]=useState(0);const [allowBonus,setAllowBonus]=useState(false);const rifle=rifles.find(r=>r.id===rifleId);const stage={id:stageId,name:'Stage 1',stageNumber:1,parTime:90,shotsAllowed:10,distances:[500],positions:['Prone'],scoringMode:'quick' as const,shotScores:[] as ('HIT'|'MISS'|'UNFIRED')[],quickHits:hits,quickMisses:misses,roundsFired:hits+misses,points:hits,notes:''};const agg=aggregatePRSStages([stage])
 async function addPhotos(files:FileList|null){if(!files?.length)return;setPhotoBusy(true);setPhotoStatus('Compressing…');try{for(const file of Array.from(files)){const {blob,width,height}=await compressPhoto(file);await db.photos.put({id:crypto.randomUUID(),parentType:'prs_match',parentId:matchId,stageId,blob,mimeType:'image/jpeg',width,height,createdAt:new Date().toISOString()})}setPhotoStatus(`${files.length} photo(s) attached`)}catch(error){setPhotoStatus(`Photo upload failed; some photos may have been attached: ${error instanceof Error?error.message:'Unknown error'}`)}finally{setPhotoBusy(false)}}
 async function save(){if(!rifle){setSaveStatus('Choose a rifle before saving.');return}if(!date){setSaveStatus('Choose a date before saving.');return}if(!Number.isInteger(zero)||zero<0){setSaveStatus('Zero rounds must be a non-negative whole number.');return}try{await savePRS({id:matchId,name,date,rifleId,barrelId:rifle.activeBarrelId,division:'Open',zeroRounds:zero,stages:[stage],totalHits:agg.hits,totalPossiblePoints:10,totalRoundsFired:agg.rounds+zero,weather:{},ammo:{},createdAt,updatedAt:new Date().toISOString()});setSaveStatus('Match saved on this device.')}catch(error){setSaveStatus(`Could not save match: ${error instanceof Error?error.message:'Unknown error'}`)}}
 return <div className="card form"><h2>PRS Match Overview</h2><label>Name<input value={name} onChange={e=>setName(e.target.value)}/></label><label>Date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label>Rifle<select value={rifleId} onChange={e=>setRifleId(e.target.value)}>{rifles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><label>Zero rounds<input inputMode="numeric" type="number" value={zero} onChange={e=>setZero(Number(e.target.value))}/></label><h3>Stage 1 — Quick Summary</h3><div className="stepper"><button onClick={()=>setHits(Math.max(0,hits-1))}>−</button><span><b>{hits}</b> Hits</span><button onClick={()=>setHits(hits+1)}>+</button></div><div className="stepper"><button onClick={()=>setMisses(Math.max(0,misses-1))}>−</button><span><b>{misses}</b> Misses</span><button onClick={()=>setMisses(misses+1)}>+</button></div><p>{hits+misses} rounds fired · {agg.possible} possible points</p>{hits+misses>10&&!allowBonus&&<p className="status-amber">Hits + misses exceed 10 shots. Enable bonus shots to allow extra rounds.</p>}<label><input type="checkbox" checked={allowBonus} onChange={e=>setAllowBonus(e.target.checked)}/> Allow bonus shots above stage limit</label><div className="grid-buttons"><label className="btn" style={{textAlign:'center'}}>Take Photo<input disabled={photoBusy} hidden type="file" accept="image/*" capture="environment" onChange={e=>addPhotos(e.target.files)}/></label><label className="btn" style={{textAlign:'center'}}>Choose from Library<input disabled={photoBusy} hidden type="file" accept="image/*" multiple onChange={e=>addPhotos(e.target.files)}/></label></div>{photoStatus&&<p role="status">{photoStatus}</p>}<button className="btn primary" disabled={photoBusy||(!allowBonus&&hits+misses>10)} onClick={save}>Save Match</button>{saveStatus&&<p role="status">{saveStatus}</p>}</div>
}

function DopePage({rifles,cards}:{rifles:Rifle[];cards:DopeCard[]}){
 const [selected,setSelected]=useState(rifles[0]?.id||'')
 const [saveStatus,setSaveStatus]=useState('')
 const [autoStart,setAutoStart]=useState(100)
 const [autoEnd,setAutoEnd]=useState(1000)
 const [autoStep,setAutoStep]=useState(100)
 const availableRifles=rifles.filter(r=>!r.archived||cards.some(c=>c.rifleId===r.id))
 const selectedId=availableRifles.some(r=>r.id===selected)?selected:availableRifles[0]?.id||''
 const card=cards.find(c=>c.rifleId===selectedId)
 if(!availableRifles.length)return <div className="card">Add or restore a rifle first.</div>
 return <DopeEditor key={`${selectedId}:${card?JSON.stringify(card):'new'}`} rifles={availableRifles} cards={cards} card={card} selected={selectedId} onSelect={setSelected} saveStatus={saveStatus} setSaveStatus={setSaveStatus} autoStart={autoStart} setAutoStart={setAutoStart} autoEnd={autoEnd} setAutoEnd={setAutoEnd} autoStep={autoStep} setAutoStep={setAutoStep}/>
}

function DopeEditor({rifles,cards,card,selected,onSelect,saveStatus,setSaveStatus,autoStart,setAutoStart,autoEnd,setAutoEnd,autoStep,setAutoStep}:{
 rifles:Rifle[]
 cards:DopeCard[]
 card:DopeCard|undefined
 selected:string
 onSelect:(id:string)=>void
 saveStatus:string
 setSaveStatus:(status:string)=>void
 autoStart:number
 setAutoStart:(value:number)=>void
 autoEnd:number
 setAutoEnd:(value:number)=>void
 autoStep:number
 setAutoStep:(value:number)=>void
}){
 const [draft,setDraft]=useState<DopeCard|null>(()=>card?structuredClone(card):selected?{id:crypto.randomUUID(),rifleId:selected,zeroDistance:100,distanceUnit:'yds',adjustmentUnit:'MOA',windReference:'',conditionsNote:'',muzzleVelocity:undefined,rows:[],updatedAt:new Date().toISOString()}:null)
 if(!draft)return null
 async function save(){if(!draft)return;const value:DopeCard={id:draft.id,rifleId:draft.rifleId,zeroDistance:draft.zeroDistance,distanceUnit:draft.distanceUnit,adjustmentUnit:draft.adjustmentUnit,windReference:draft.windReference,conditionsNote:draft.conditionsNote,muzzleVelocity:draft.muzzleVelocity,rows:draft.rows,updatedAt:new Date().toISOString()};try{await db.dopeCards.put(value);setSaveStatus('DOPE card saved on this device.')}catch(error){setSaveStatus(`Could not save DOPE card: ${error instanceof Error?error.message:'Unknown error'}`)}}
 function updateRow(id:string,field:'distance'|'elevation'|'wind'|'status'|'note',value:string|number){setDraft(d=>d?{...d,rows:d.rows.map(r=>r.id===id?({...r,[field]:value} as typeof r):r)}:d)}
 function addRow(){setSaveStatus('');setDraft(d=>d?{...d,rows:[...d.rows,{id:crypto.randomUUID(),distance:d.rows.length?Math.max(...d.rows.map(r=>r.distance))+100:100,elevation:'',wind:'',status:'Calculated'}]}:d)}
 function autoGenerate(){setSaveStatus('');setDraft(d=>d?{...d,rows:Array.from({length:Math.max(0,Math.floor((Math.max(autoStart,autoEnd)-Math.min(autoStart,autoEnd))/Math.max(1,autoStep))+1)},(_,i)=>{const distance=Math.min(autoStart,autoEnd)+i*Math.max(1,autoStep);return{id:crypto.randomUUID(),distance,elevation:'',wind:'',status:'Calculated' as const}})}:d)}
 async function duplicateFrom(){const source=cards.find(c=>c.rifleId!==selected);if(!source||!draft)return;setSaveStatus('');const copy=structuredClone(source);setDraft({id:draft.id,rifleId:selected,zeroDistance:copy.zeroDistance,distanceUnit:copy.distanceUnit,adjustmentUnit:copy.adjustmentUnit,windReference:copy.windReference,conditionsNote:copy.conditionsNote,muzzleVelocity:copy.muzzleVelocity,rows:copy.rows.map(r=>({...r,id:crypto.randomUUID()})),updatedAt:new Date().toISOString(),isSample:copy.isSample})}
 return <div className="page-stack" onChange={()=>setSaveStatus('')}><div className="card"><label>Rifle<select value={selected} onChange={e=>onSelect(e.target.value)}>{rifles.map(r=><option value={r.id} key={r.id}>{r.name}{r.archived?' (archived)':''}</option>)}</select></label>
  <div className="grid-inputs"><label>Zero distance<input inputMode="decimal" type="number" value={draft.zeroDistance} onChange={e=>setDraft(d=>d?{...d,zeroDistance:Number(e.target.value)}:d)}/></label><label>Distance unit<select value={draft.distanceUnit} onChange={e=>setDraft(d=>d?{...d,distanceUnit:e.target.value==='m'?'m':'yds'}:d)}><option value="yds">Yards</option><option value="m">Metres</option></select></label><label>Elevation unit<select value={draft.adjustmentUnit} onChange={e=>setDraft(d=>d?{...d,adjustmentUnit:e.target.value==='MIL'?'MIL':'MOA'}:d)}><option value="MOA">MOA</option><option value="MIL">MIL</option></select></label><label>Wind reference<input value={draft.windReference||''} onChange={e=>setDraft(d=>d?{...d,windReference:e.target.value}:d)}/></label><label>Muzzle velocity<input inputMode="decimal" type="number" value={draft.muzzleVelocity||''} onChange={e=>setDraft(d=>d?{...d,muzzleVelocity:e.target.value?Number(e.target.value):undefined}:d)}/></label></div>
  <label>Conditions / zero details<textarea value={draft.conditionsNote||''} onChange={e=>setDraft(d=>d?{...d,conditionsNote:e.target.value}:d)}/></label>
 </div>
 <div className="card"><div className="flex-between"><h2>Range data</h2><button className="btn" onClick={()=>{setSaveStatus('');setDraft(d=>d?{...d,rows:[...d.rows].sort((a,b)=>a.distance-b.distance)}:d)}}>Sort distance</button></div>
  <div className="dope-editor-head"><b>Distance</b><b>Elevation</b><b>Wind</b><b>Status</b><b>Note</b><b></b></div>
  {draft.rows.map(row=><div className="dope-editor-row" key={row.id}><label><span>Distance</span><input inputMode="decimal" type="number" aria-label="Distance" value={row.distance} onChange={e=>updateRow(row.id,'distance',Number(e.target.value))}/></label><label><span>Elevation</span><input aria-label="Elevation" value={row.elevation} onChange={e=>updateRow(row.id,'elevation',e.target.value)}/></label><label><span>Wind hold</span><input aria-label="Wind hold" value={row.wind} onChange={e=>updateRow(row.id,'wind',e.target.value)}/></label><label><span>Status</span><select aria-label="Status" value={row.status} onChange={e=>updateRow(row.id,'status',e.target.value)}><option>Verified</option><option>Calculated</option></select></label><label><span>Note</span><input aria-label="Note" value={row.note||''} onChange={e=>updateRow(row.id,'note',e.target.value)}/></label><button className="icon-btn danger" aria-label="Delete row" onClick={()=>{setSaveStatus('');setDraft(d=>d?{...d,rows:d.rows.filter(r=>r.id!==row.id)}:d)}}>×</button></div>)}
  <button className="btn mt-2" onClick={addRow}>+ Add row</button>
 </div>
 <div className="card"><h2>Auto-generate distances</h2><div className="grid-inputs"><label>Start<input inputMode="decimal" type="number" value={autoStart} onChange={e=>setAutoStart(Number(e.target.value))}/></label><label>End<input inputMode="decimal" type="number" value={autoEnd} onChange={e=>setAutoEnd(Number(e.target.value))}/></label><label>Step<input inputMode="decimal" type="number" value={autoStep} onChange={e=>setAutoStep(Number(e.target.value))}/></label></div><div className="flex gap-2 mt-2"><button className="btn" onClick={autoGenerate}>Generate</button><button className="btn" disabled={cards.filter(c=>c.rifleId!==selected).length===0} onClick={duplicateFrom}>Duplicate another rifle</button></div></div>
 <button className="btn primary w-full" onClick={save}>Save DOPE card</button>{saveStatus&&<p role="status">{saveStatus}</p>}</div>
}

function RiflePage({rifles,logs}:{rifles:Rifle[];logs:BarrelLog[]}){async function addManual(r:Rifle){const rounds=Number(prompt('Rounds (use negative for adjustment)')||0);if(!rounds)return;await db.barrelLogs.put({id:crypto.randomUUID(),rifleId:r.id,barrelId:r.activeBarrelId,date:new Date().toISOString().slice(0,10),source:'manual',category:'Adjustment',rounds,createdAt:new Date().toISOString(),note:'Manual adjustment'})}
 async function addRifle(){const name=prompt('Rifle name');if(!name)return;const calibre=prompt('Calibre','308 Win')||'308 Win';const now=new Date().toISOString();await db.rifles.put({id:crypto.randomUUID(),name,calibre,activeBarrelId:crypto.randomUUID(),expectedBarrelLife:2500,cleaningInterval:150,createdAt:now,updatedAt:now})}
 async function markClean(r:Rifle){const date=prompt('Cleaning date',new Date().toISOString().slice(0,10))||new Date().toISOString().slice(0,10);await db.transaction('rw',db.barrelLogs,db.rifles,async()=>{await db.barrelLogs.put({id:crypto.randomUUID(),rifleId:r.id,barrelId:r.activeBarrelId,date,source:'manual',category:'Cleaning',rounds:0,createdAt:new Date().toISOString(),note:'Cleaning marker'});await db.rifles.update(r.id,{lastCleanedDate:date,updatedAt:new Date().toISOString()})})}
 async function swapBarrel(r:Rifle){if(!confirm(`Archive ${r.name}'s active barrel and start a fresh barrel at 0 rounds?`))return;const now=new Date().toISOString();const count=logs.filter(l=>l.rifleId===r.id&&l.barrelId===r.activeBarrelId).reduce((s,l)=>s+l.rounds,0);await db.transaction('rw',db.rifles,async()=>{const archive={id:r.activeBarrelId,finalRounds:count,archivedAt:now,notes:'Barrel archived from app'};await db.rifles.update(r.id,{activeBarrelId:crypto.randomUUID(),archivedBarrels:[...(r.archivedBarrels||[]),archive],updatedAt:now,lastCleanedDate:undefined,isSample:undefined})})}
 async function toggleArchive(r:Rifle){try{await setRifleArchived(r.id,!r.archived)}catch(error){alert(`Could not ${r.archived?'restore':'archive'} rifle: ${error instanceof Error?error.message:'Unknown error'}`)}}
 return <div className="page-stack"><div className="flex-between"><h2>Rifle armory</h2><button className="btn primary" onClick={addRifle}>Add rifle</button></div>{[...rifles].sort((a,b)=>Number(!!a.archived)-Number(!!b.archived)).map(r=>{const count=logs.filter(l=>l.rifleId===r.id&&l.barrelId===r.activeBarrelId).reduce((s,l)=>s+l.rounds,0);const pct=Math.round(count/r.expectedBarrelLife*100);const clean=logs.filter(l=>l.rifleId===r.id&&l.category==='Cleaning').map(l=>l.date);const since=roundsSinceCleaning(logs.filter(l=>l.rifleId===r.id&&l.barrelId===r.activeBarrelId),clean);return <div className="card" key={r.id}><div className="flex-between"><div><h2>{r.name}{r.archived?' (Archived)':''}</h2><p>{r.calibre} · {r.action||'Rifle'}</p></div>{!r.archived&&<button className="btn" onClick={()=>addManual(r)}>Log rounds</button>}</div><div className="progress"><i style={{width:`${Math.min(pct,100)}%`}}/></div><p className="tabular mt-2">{count} rounds · {since} since last clean · {r.expectedBarrelLife-count} remaining</p><div className="rifle-actions flex gap-2 mt-2">{!r.archived&&<><button className="btn" onClick={()=>markClean(r)}>Mark cleaned</button><button className="btn" onClick={()=>swapBarrel(r)}>Swap barrel</button></>}<button className="btn" onClick={()=>toggleArchive(r)}>{r.archived?'Restore':'Archive'}</button><button className="btn danger" onClick={async()=>{try{await deleteRifle(r.id)}catch(error){alert(error instanceof Error?error.message:'Cannot delete rifle')}}}>Delete</button></div></div>})}</div>}

function PhotoPreview({photo}:{photo:PhotoRow}){
 const image=useRef<HTMLImageElement>(null)
 useEffect(()=>{const element=image.current;if(!element)return;const url=URL.createObjectURL(photo.blob);element.src=url;element.style.visibility='visible';return()=>{element.style.visibility='hidden';element.removeAttribute('src');URL.revokeObjectURL(url)}},[photo.blob])
 return <figure><img ref={image} alt={photo.caption||'Session photo'} style={{maxWidth:'100%',maxHeight:320,visibility:'hidden'}}/>{photo.caption&&<figcaption>{photo.caption}</figcaption>}</figure>
}

const dashboardKinds:DashboardKind[]=['F-Class','TR','PRS','Manual','Cleaning','Other']
const emptyDashboardFilters:DashboardFilters={search:'',kind:'',rifleId:'',from:'',to:''}

function DashboardPage({fclasses,prs,rifles,photos,logs}:{fclasses:FClassShoot[];prs:PRSMatch[];rifles:Rifle[];photos:PhotoRow[];logs:BarrelLog[]}){
 const [filters,setFilters]=useState<DashboardFilters>(emptyDashboardFilters)
 const [selected,setSelected]=useState<{kind:DashboardKind;id:string}|null>(null)
 const detailsRef=useRef<HTMLElement>(null)
 useEffect(()=>{if(selected)detailsRef.current?.scrollIntoView({block:'start',behavior:'smooth'})},[selected])
 const list=filterDashboardEntries(dashboardEntries(fclasses,prs,logs,rifles),filters)
 const shoot=selected&&(selected.kind==='TR'||selected.kind==='F-Class')?fclasses.find(f=>f.id===selected.id):undefined
 const match=selected?.kind==='PRS'?prs.find(p=>p.id===selected.id):undefined
 const manual=selected&&(selected.kind==='Manual'||selected.kind==='Cleaning'||selected.kind==='Other')?logs.find(log=>log.id===selected.id):undefined
 function updateFilters(next:Partial<DashboardFilters>){setFilters(current=>({...current,...next}));setSelected(null)}
 return <div className="page-stack">
  <div className="card">
   <h2>All logs</h2>
   <div className="dashboard-filters">
    <label>Search<input className="search" type="search" placeholder="Search logs…" value={filters.search} onChange={e=>updateFilters({search:e.target.value})}/></label>
    <label>Type<select value={filters.kind} onChange={e=>updateFilters({kind:dashboardKinds.find(kind=>kind===e.target.value) ?? ''})}><option value="">All types</option>{dashboardKinds.map(kind=><option key={kind}>{kind}</option>)}</select></label>
    <label>Rifle<select value={filters.rifleId} onChange={e=>updateFilters({rifleId:e.target.value})}><option value="">All rifles</option>{rifles.map(rifle=><option value={rifle.id} key={rifle.id}>{rifle.name}</option>)}</select></label>
    <label>From<input type="date" value={filters.from} onChange={e=>updateFilters({from:e.target.value})}/></label>
    <label>To<input type="date" value={filters.to} onChange={e=>updateFilters({to:e.target.value})}/></label>
   </div>
   <div className="dashboard-list-heading"><p role="status">{list.length} {list.length===1?'log':'logs'}</p><button className="btn" onClick={()=>{setFilters(emptyDashboardFilters);setSelected(null)}}>Clear filters</button></div>
   {list.length===0&&<p>No logs match these filters.</p>}
   {list.map(entry=><div className="dashboard-row" key={`${entry.kind}:${entry.id}`}><span>{entry.kind}</span><div><button className="btn" onClick={()=>setSelected({kind:entry.kind,id:entry.id})}>{entry.title}</button><small>{entry.rifle || 'Unknown rifle'} · {entry.date}</small></div></div>)}
  </div>
  {(shoot||match||manual)&&<section ref={detailsRef} className="card" aria-label="Log details">
   {manual?<><div className="flex-between"><h2>{manual.category}</h2><button className="btn" onClick={()=>setSelected(null)}>Close</button></div><p>{manual.date} · {rifles.find(rifle=>rifle.id===manual.rifleId)?.name || 'Unknown rifle'} · {manual.rounds} rounds</p>{manual.note&&<p>{manual.note}</p>}<p>No target marks are recorded for this entry.</p></>:<SessionDetails shoot={shoot} match={match} photos={photos} onClose={()=>setSelected(null)} showEmptyTarget/>}
  </section>}
 </div>
}

function SessionDetails({shoot,match,photos,onClose,showEmptyTarget=false}:{shoot?:FClassShoot;match?:PRSMatch;photos:PhotoRow[];onClose:()=>void;showEmptyTarget?:boolean}){
 const id=shoot?.id||match?.id
 return <><div className="flex-between"><h2>{shoot?.title||match?.name||'Session'}</h2><button className="btn" onClick={onClose}>Close</button></div>
 {shoot&&<><p>{shoot.date} · {shoot.distance} {shoot.distanceUnit} · {shoot.totalScore}.{shoot.totalVs}V / {shoot.maxScore}.{shoot.maxVs}V · {shoot.totalRoundsFired} rounds</p>
 {(shoot.targetShots?.length??0)>0?<><h3>Saved target marks</h3>{shoot.targetDiagram===BISLEY_F_CLASS_DIAGRAM||shoot.targetDiagram===BISLEY_TR_DIAGRAM?<p>Bisley {shoot.targetDiagram===BISLEY_TR_DIAGRAM?'TR':'F-Class'} diagram; compare recorded scores with the official scorecard.</p>:<p className="status-amber">These marks were recorded on the original illustrative diagram, not a scaled Bisley target. Older automatic scores may be inaccurate; compare with the official scorecard.</p>}<TargetDiagram discipline={shoot.targetDiagram===BISLEY_TR_DIAGRAM?'tr':'fclass'} distance={shoot.distance} unit={shoot.distanceUnit} shots={shoot.targetShots??[]} legacy={shoot.targetDiagram!==BISLEY_F_CLASS_DIAGRAM&&shoot.targetDiagram!==BISLEY_TR_DIAGRAM}/><ul>{shoot.targetShots?.map(shot=><li key={`${shot.phase}-${shot.index}`}>{shot.phase==='sighter'?`Sighter ${shot.index+1}`:`Shot ${shot.index+1}`}: {shot.score} ({shot.x.toFixed(1)}, {shot.y.toFixed(1)})</li>)}</ul></>:showEmptyTarget&&<p>No target marks are recorded for this session.</p>}</>}
 {match&&<><p>{match.date} · {match.totalHits} / {match.totalPossiblePoints} · {match.totalRoundsFired} rounds</p>{showEmptyTarget&&<p>No target marks are recorded for PRS sessions.</p>}</>}
 {photos.filter(p=>p.parentId===id).map(photo=><PhotoPreview key={photo.id} photo={photo}/>)}</>
}

function HistoryPage({fclasses,prs,rifles,photos}:{fclasses:FClassShoot[];prs:PRSMatch[];rifles:Rifle[];photos:PhotoRow[]}){
 const [filter,setFilter]=useState('')
 const [selected,setSelected]=useState<{kind:'F-Class'|'TR'|'PRS';id:string}|null>(null)
 const detailsRef=useRef<HTMLElement>(null)
 useEffect(()=>{if(selected)detailsRef.current?.scrollIntoView({block:'start',behavior:'smooth'})},[selected])
 const list=[...fclasses.map(f=>({id:f.id,kind:f.division==='TR'?'TR' as const:'F-Class' as const,title:f.title||(f.division==='TR'?'TR Shoot':'F-Class Shoot'),date:f.date,photo:photos.some(p=>p.parentId===f.id),rifle:rifles.find(r=>r.id===f.rifleId)?.name||''})),...prs.map(p=>({id:p.id,kind:'PRS' as const,title:p.name,date:p.date,photo:photos.some(x=>x.parentId===p.id),rifle:rifles.find(r=>r.id===p.rifleId)?.name||''}))].filter(x=>(x.title+x.rifle+x.kind).toLowerCase().includes(filter.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date))
 const shoot=selected&&selected.kind!=='PRS'?fclasses.find(f=>f.id===selected.id):undefined
 const match=selected?.kind==='PRS'?prs.find(p=>p.id===selected.id):undefined
 async function remove(x:typeof list[number]){if(!confirm('Delete this session and linked data?'))return;if(x.kind!=='PRS')await deleteFClass(x.id);else await deletePRS(x.id);setSelected(null)}
 return <div className="page-stack"><div className="card"><input className="search" aria-label="Search history" placeholder="Search history…" value={filter} onChange={e=>setFilter(e.target.value)}/>{list.map(x=><div className="history-row" key={x.kind+x.id}><span>{x.kind}</span><div><button className="btn" onClick={()=>setSelected({kind:x.kind,id:x.id})}>{x.title}</button><small>{x.rifle} · {x.date}{x.photo?' · photo':''}</small></div><button className="icon-btn danger" aria-label={`Delete ${x.title}`} onClick={()=>remove(x)}><Trash2/></button></div>)}</div>
 {(shoot||match)&&<section ref={detailsRef} className="card" aria-label="Session details"><SessionDetails shoot={shoot} match={match} photos={photos} onClose={()=>setSelected(null)}/></section>}
 </div>
}

function SettingsPage(){const fclasses=useLiveQuery(()=>db.fclassShoots.toArray(),[])??[];const prs=useLiveQuery(()=>db.prsMatches.toArray(),[])??[];const dope=useLiveQuery(()=>db.dopeCards.toArray(),[])??[];const [progress,setProgress]=useState(0);const [status,setStatus]=useState('');const [selectedBackup,setSelectedBackup]=useState<File|null>(null);const [busy,setBusy]=useState(false)
 async function exportFull(light=false){
  const filename=`range-day-${light?'light-':''}backup-${new Date().toISOString().slice(0,10)}.json`
  try{
   // The picker must be invoked before the first await to keep user activation.
   const destination=chooseBackupDestination(filename)
   const handle=destination ? await destination : undefined
   setBusy(true);setStatus('Preparing backup…');setProgress(0)
   await db.meta.bulkPut([{key:'app',value:'range-day'},{key:'schemaVersion',value:1},{key:'appVersion',value:'1.0.0'}])
   const blob=await exportBackup(db,!light,setProgress)
   if(await saveBlob(blob,filename,handle ? Promise.resolve(handle) : undefined)){
    localStorage.setItem('lastBackupAt',new Date().toISOString());setStatus('Backup saved. Keep a copy on another device.')
   }
  }catch(error){if(error instanceof DOMException&&error.name==='AbortError'){setStatus('Backup cancelled.');return}setStatus(`Backup failed: ${error instanceof Error?error.message:'Unknown error'}`)}finally{setBusy(false)}
 }
 function exportCsv(kind:'fclass'|'tr'|'prs'|'dope'){if(kind==='fclass'||kind==='tr'){downloadCsv(`range-day-${kind}.csv`,toCsv(['Date','Title','Division','Distance','Score','V-Bulls','Rounds'],fclasses.filter(f=>(f.division==='TR')===(kind==='tr')).map(f=>[f.date,f.title,f.division,f.distance,f.totalScore,f.totalVs,f.totalRoundsFired])))}else if(kind==='prs'){downloadCsv('range-day-prs.csv',toCsv(['Date','Name','Division','Hits','Possible','Rounds'],prs.map(p=>[p.date,p.name,p.division,p.totalHits,p.totalPossiblePoints,p.totalRoundsFired])))}else{downloadCsv('range-day-dope.csv',toCsv(['Rifle ID','Zero Distance','Distance Unit','Adjustment Unit','Rows'],dope.map(d=>[d.rifleId,d.zeroDistance,d.distanceUnit,d.adjustmentUnit,d.rows.length])))}}
 async function inspectFile(file:File){setSelectedBackup(null);try{const info=await inspectBackup(db,file);setSelectedBackup(file);setStatus(`Backup header verified: ${file.name} · ${(file.size/1024/1024).toFixed(2)} MB · ${info.data.tables.map(t=>`${t.name}: ${t.rowCount}`).join(', ')}. Choose Merge / keep newer or Replace all data below to import this backup.`)}catch(error){setStatus(`Cannot inspect backup: ${error instanceof Error?error.message:'Invalid file'}`)}}
 async function importFile(file:File,replace:boolean){
  setBusy(true);setProgress(0);setStatus('Validating backup before changing local data…')
  try{const counts=await restoreBackup(db,file,replace?'replace':'merge',setProgress);try{localStorage.setItem('seededOnce','1')}catch(error){console.error('Could not save seeding preference:',error);setStatus(`Restore complete, but the first-run preference could not be saved. ${counts.added} added, ${counts.updated} updated, ${counts.skipped} kept locally.`);return}setStatus(`Restore complete: ${counts.added} added, ${counts.updated} updated, ${counts.skipped} kept locally.`)}
  catch(error){setStatus(`Restore failed; local data was not changed: ${error instanceof Error?error.message:'Unknown error'}`)}
  finally{setBusy(false)}
 }
 async function importJson(file:File){
  setBusy(true);setProgress(0);setStatus('Validating JSON before importing…')
  try{
   try{
    await inspectBackup(db,file)
    const counts=await restoreBackup(db,file,'merge',setProgress)
    const imported=await importCurrentLocalShoots()
    setStatus(`Backup merged locally: ${counts.added} added, ${counts.updated} updated, ${counts.skipped} kept. ${imported.count} shoot records${imported.synced?' synced to cloud':'; cloud sync is disabled or pending'}.`)
   }catch(backupError){
    if(file.size > 25 * 1024 * 1024) throw backupError
    const count=await importShootFile(file,setProgress)
    setStatus(`${count} shoot record(s) imported locally. Cloud sync will retry if unavailable.`)
   }
  }catch(error){setStatus(`JSON import failed: ${error instanceof Error?error.message:'Invalid file'}`)}
  finally{setBusy(false)}
 }
 async function storage(){const e=await navigator.storage?.estimate();const persisted=await navigator.storage?.persisted?.();setStatus(`${((e?.usage||0)/1024/1024).toFixed(1)} MB used · ${((e?.quota||0)/1024/1024).toFixed(0)} MB quota · persistent: ${persisted?'yes':'no'}`)}
 async function persist(){const ok=await navigator.storage?.persist?.();setStatus(ok?'Persistent storage enabled':'Persistent storage not granted')}
 async function clearSamples(){try{await clearSampleData();setStatus('Sample data cleared')}catch(error){setStatus(`Could not clear sample data: ${error instanceof Error?error.message:'Unknown error'}`)}}
 async function deleteAll(){if(prompt('Type DELETE to erase all local data')==='DELETE'){try{await db.delete();localStorage.clear();markSeededOnce();location.reload()}catch(error){setStatus(`Could not delete all local data: ${error instanceof Error?error.message:'Unknown error'}`)}}}
 return <div className="page-stack"><div className="card"><h2>Data & Backups</h2><div className="action-list"><button disabled={busy} onClick={()=>exportFull(false)}><Download/>Export full backup (including photos and target marks)</button><button disabled={busy} onClick={()=>exportFull(true)}><Download/>Export data-only backup (no photos)</button><button onClick={()=>exportCsv('fclass')}><Download/>Export F-Class CSV</button><button onClick={()=>exportCsv('tr')}><Download/>Export TR CSV</button><button onClick={()=>exportCsv('prs')}><Download/>Export PRS CSV</button><button onClick={()=>exportCsv('dope')}><Download/>Export DOPE CSV</button><button onClick={storage}><Shield/>Check storage health</button><button onClick={persist}><Shield/>Request persistent storage</button></div><p>CSV files are summaries, not backups. Use the full JSON backup to transfer all records, photos and marked targets.</p><label className="mt-2 btn block">Import JSON (shoots or full backup)<input disabled={busy} type="file" accept=".json,application/json" onChange={e=>{const file=e.target.files?.[0];if(file)void importJson(file);e.currentTarget.value=''}}/></label><label className="mt-2 btn block">Inspect / choose backup<input disabled={busy} type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];if(f)void inspectFile(f);else setSelectedBackup(null)}}/></label><p>Replace removes all current records, including photos not in the backup. Download a current backup first. Merge retains local records without comparable update dates.</p><div className="grid-buttons mt-2"><button className="btn" disabled={busy||!selectedBackup} onClick={()=>{if(selectedBackup)void importFile(selectedBackup,false)}}>Merge / keep newer</button><button className="btn danger" disabled={busy||!selectedBackup} onClick={()=>{if(selectedBackup&&confirm('Replace all local data? Download a current backup first.'))void importFile(selectedBackup,true)}}>Replace all data</button></div>{progress>0&&<div className="progress"><i style={{width:`${progress}%`}}/></div>}<p role="status">{status}</p></div><div className="card"><h2>Danger zone</h2><button className="btn" disabled={busy} onClick={clearSamples}>Clear sample data</button><button className="btn" disabled={busy} onClick={()=>exportFull(false)}>Download current backup first</button><button className="btn danger mt-2" disabled={busy} onClick={deleteAll}>Delete all local data</button></div></div>
}
