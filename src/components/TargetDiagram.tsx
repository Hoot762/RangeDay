import { useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import type { TargetShot } from '../types/models'
import { getFClassTarget, getTRTarget, targetPoint, targetRadius, trScale, TARGET_VIEW_SIZE } from '../utils/targets'

type ShotId = Pick<TargetShot, 'phase' | 'index'>
type Point = Pick<TargetShot, 'x' | 'y'>

interface Props {
  distance: number
  unit: 'yds' | 'm'
  shots: TargetShot[]
  discipline?: 'fclass' | 'tr'
  legacy?: boolean
  selected?: ShotId | null
  onClick?: (event: MouseEvent<SVGSVGElement>) => void
  onSelectShot?: (shot: TargetShot) => void
  onMoveShot?: (shot: TargetShot, point: Point) => void
}

export function TargetDiagram({distance, unit, shots, discipline = 'fclass', legacy = false, selected, onClick, onSelectShot, onMoveShot}: Props) {
  const drag = useRef<{pointerId:number; shot:TargetShot; startX:number; startY:number; startTime:number; moved:boolean} | null>(null)
  const pan = useRef<{pointerId:number; startX:number; startY:number; left:number; top:number; moved:boolean} | null>(null)
  const suppressClick = useRef(false)
  const viewport = useRef<HTMLDivElement>(null)
  const previousZoom = useRef(1)
  const [zoom, setZoom] = useState(1)
  const [preview, setPreview] = useState<(ShotId & Point) | null>(null)
  useLayoutEffect(() => {
    const element = viewport.current
    if (!element) return
    const centerX = (element.scrollLeft + element.clientWidth / 2) / previousZoom.current
    const centerY = (element.scrollTop + element.clientHeight / 2) / previousZoom.current
    element.scrollLeft = centerX * zoom - element.clientWidth / 2
    element.scrollTop = centerY * zoom - element.clientHeight / 2
    previousZoom.current = zoom
  }, [zoom])
  const target = discipline === 'fclass' ? getFClassTarget(distance, unit) : undefined
  const trTarget = discipline === 'tr' ? getTRTarget(distance, unit) : undefined
  if (!legacy && !target && !trTarget) return <p>Scaled target unavailable for this distance.</p>
  const ringsBeyondFrame = !legacy && trTarget && trTarget.outer > trTarget.height
  const radius = (diameter: number) => targetRadius(diameter, target!.hit)
  const matches = (shot: ShotId, id: ShotId | null | undefined) => shot.phase === id?.phase && shot.index === id.index
  const orderedShots = selected ? [...shots.filter(shot=>!matches(shot,selected)), ...shots.filter(shot=>matches(shot,selected))] : shots

  function startDrag(event: PointerEvent<SVGGElement>, shot: TargetShot) {
    if (!onMoveShot || !event.isPrimary || event.button !== 0) return
    const svg = event.currentTarget.ownerSVGElement
    if (!svg) return
    event.stopPropagation()
    svg.setPointerCapture(event.pointerId)
    drag.current = {pointerId:event.pointerId, shot, startX:event.clientX, startY:event.clientY, startTime:event.timeStamp, moved:false}
    onSelectShot?.(shot)
  }
  function startPan(event: PointerEvent<SVGSVGElement>) {
    if (zoom === 1 || !event.isPrimary || event.button !== 0 || !viewport.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pan.current = {pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,left:viewport.current.scrollLeft,top:viewport.current.scrollTop,moved:false}
  }
  function moveDrag(event: PointerEvent<SVGSVGElement>) {
    const activePan = pan.current
    if (activePan && activePan.pointerId === event.pointerId) {
      const dx = event.clientX-activePan.startX
      const dy = event.clientY-activePan.startY
      if (Math.hypot(dx,dy) >= 5) activePan.moved = true
      if (activePan.moved && viewport.current) {
        viewport.current.scrollLeft = activePan.left-dx
        viewport.current.scrollTop = activePan.top-dy
      }
      return
    }
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX-active.startX, event.clientY-active.startY) >= 5) active.moved = true
    if (active.moved) setPreview({phase:active.shot.phase, index:active.shot.index, ...targetPoint(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect())})
  }
  function endDrag(event: PointerEvent<SVGSVGElement>) {
    const activePan = pan.current
    if (activePan && activePan.pointerId === event.pointerId) {
      suppressClick.current = activePan.moved
      pan.current = null
      return
    }
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    suppressClick.current = active.moved || event.timeStamp - active.startTime >= 400
    drag.current = null
    setPreview(null)
    if (active.moved) onMoveShot?.(active.shot, targetPoint(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect()))
  }

  const diagram = <svg className={`target-face${onClick ? ' target-interactive' : ''}`} style={onClick ? {width:`${zoom * 100}%`} : undefined} viewBox={`0 0 ${TARGET_VIEW_SIZE} ${TARGET_VIEW_SIZE}`} role="img" aria-label={legacy ? 'Original illustrative target with saved marks' : `Bisley ${discipline === 'tr' ? 'TR' : 'F-Class'} target at ${distance} yards`} onPointerDownCapture={()=>{suppressClick.current=false}} onPointerDown={startPan} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={()=>{drag.current=null;pan.current=null;setPreview(null)}} onContextMenu={onMoveShot ? event=>event.preventDefault() : undefined} onClick={event=>{if(suppressClick.current){suppressClick.current=false;return}onClick?.(event)}}>
    <rect width="400" height="400" fill={ringsBeyondFrame ? '#fff' : '#f5f1df'}/>
    {legacy ? <>
      {[288,144,128,96,64,48].map(r=><circle key={r} cx="200" cy="200" r={r} fill="none" stroke="#111827" strokeWidth="2"/>)}
      <circle cx="200" cy="200" r="32" fill="#111827"/>
      <circle cx="200" cy="200" r="10" fill="#f59e0b"/>
    </> : trTarget ? (()=>{const scale=trScale(trTarget);const width=trTarget.width*scale;const height=trTarget.height*scale;return <>
      <rect x={200-width/2} y={200-height/2} width={width} height={height} fill="#fff" stroke={ringsBeyondFrame ? '#64748b' : '#111827'} strokeDasharray={ringsBeyondFrame ? '5 4' : undefined} strokeWidth="1.5"/>
      <circle cx="200" cy="200" r={trTarget.aimingMark*scale/2} fill="#111827"/>
      {/* Long-range magpie and outer rings extend past the hit frame; draw them in full. */}
      {[trTarget.outer,trTarget.magpie,trTarget.inner,trTarget.bull,trTarget.vBull].map((diameter,index)=><circle key={index} cx="200" cy="200" r={diameter*scale/2} fill="none" stroke={diameter < trTarget.aimingMark ? '#fff' : '#111827'} strokeWidth={index===4?0.8:1.5}/>)}
    </>})() : target && <>
      <circle cx="200" cy="200" r={radius(target.hit)} fill="none" stroke="#111827" strokeWidth="1.5"/>
      <circle cx="200" cy="200" r={radius(target.aimingMark)} fill="#111827"/>
      {[target.outer, target.magpie, target.inner, target.bull].map((diameter,index)=><circle key={index} cx="200" cy="200" r={radius(diameter)} fill="none" stroke={diameter === target.aimingMark ? '#111827' : '#fff'} strokeWidth="1.5"/>)}
      <circle cx="200" cy="200" r={radius(target.vBull)} fill="#fff"/>
    </>}
    {orderedShots.map(shot=>{const point=matches(shot,preview)?preview!:shot;return <g className="target-shot" data-phase={shot.phase} data-index={shot.index} key={`${shot.phase}-${shot.index}`} onPointerDown={event=>startDrag(event,shot)}><circle cx={point.x} cy={point.y} r={16/zoom} fill="transparent"/><circle cx={point.x} cy={point.y} r={7/zoom} fill="#ef4444" stroke={matches(shot,selected)?'#fbbf24':'#fff'} strokeWidth={(matches(shot,selected)?3:2)/zoom}/><text x={point.x} y={point.y+3/zoom} textAnchor="middle" fill="#fff" fontSize={8/zoom} fontWeight="800" pointerEvents="none">{shot.phase==='sighter'?`S${shot.index+1}`:shot.index+1}</text></g>})}
  </svg>
  if (!onClick) return diagram
  return <>
    <div className="target-zoom" role="group" aria-label="Target zoom">
      <button type="button" className="btn" onClick={()=>setZoom(value=>Math.max(1,value/2))} disabled={zoom===1}>Zoom out</button>
      <button type="button" className="btn" onClick={()=>setZoom(1)} disabled={zoom===1}>Reset ({zoom}×)</button>
      <button type="button" className="btn" onClick={()=>setZoom(value=>Math.min(4,value*2))} disabled={zoom===4}>Zoom in</button>
    </div>
    {zoom>1&&<p className="target-zoom-help">Drag the target background to pan. Tap to add a mark; drag an existing mark to move it.</p>}
    <div ref={viewport} className={ringsBeyondFrame ? 'target-viewport target-long-range-tr' : 'target-viewport'} role="region" aria-label="Target view" tabIndex={zoom>1?0:undefined}>{diagram}</div>
    {ringsBeyondFrame&&<p className="target-zoom-help">Marks outside the dashed rectangle count as misses, even inside a ring.</p>}
  </>
}
