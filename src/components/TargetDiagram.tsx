import { useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import type { TargetShot } from '../types/models'
import { getFClassTarget, targetPoint, targetRadius, TARGET_VIEW_SIZE } from '../utils/targets'

type ShotId = Pick<TargetShot, 'phase' | 'index'>
type Point = Pick<TargetShot, 'x' | 'y'>

interface Props {
  distance: number
  unit: 'yds' | 'm'
  shots: TargetShot[]
  legacy?: boolean
  selected?: ShotId | null
  onClick?: (event: MouseEvent<SVGSVGElement>) => void
  onSelectShot?: (shot: TargetShot) => void
  onMoveShot?: (shot: TargetShot, point: Point) => void
}

export function TargetDiagram({distance, unit, shots, legacy = false, selected, onClick, onSelectShot, onMoveShot}: Props) {
  const drag = useRef<{pointerId:number; shot:TargetShot; startX:number; startY:number; startTime:number; moved:boolean} | null>(null)
  const suppressClick = useRef(false)
  const [preview, setPreview] = useState<(ShotId & Point) | null>(null)
  const target = getFClassTarget(distance, unit)
  if (!legacy && !target) return <p>Scaled target unavailable for this distance.</p>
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
  function moveDrag(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX-active.startX, event.clientY-active.startY) >= 5) active.moved = true
    if (active.moved) setPreview({phase:active.shot.phase, index:active.shot.index, ...targetPoint(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect())})
  }
  function endDrag(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    suppressClick.current = active.moved || event.timeStamp - active.startTime >= 400
    drag.current = null
    setPreview(null)
    if (active.moved) onMoveShot?.(active.shot, targetPoint(event.clientX,event.clientY,event.currentTarget.getBoundingClientRect()))
  }

  return <svg className={`target-face${onClick ? ' target-interactive' : ''}`} viewBox={`0 0 ${TARGET_VIEW_SIZE} ${TARGET_VIEW_SIZE}`} role="img" aria-label={legacy ? 'Original illustrative target with saved marks' : `Bisley F-Class target at ${distance} yards`} onPointerDownCapture={()=>{suppressClick.current=false}} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={()=>{drag.current=null;setPreview(null)}} onContextMenu={onMoveShot ? event=>event.preventDefault() : undefined} onClick={event=>{if(suppressClick.current){suppressClick.current=false;return}onClick?.(event)}}>
    <rect width="400" height="400" fill="#f5f1df"/>
    {legacy ? <>
      {[288,144,128,96,64,48].map(r=><circle key={r} cx="200" cy="200" r={r} fill="none" stroke="#111827" strokeWidth="2"/>)}
      <circle cx="200" cy="200" r="32" fill="#111827"/>
      <circle cx="200" cy="200" r="10" fill="#f59e0b"/>
    </> : target && <>
      <circle cx="200" cy="200" r={radius(target.hit)} fill="none" stroke="#111827" strokeWidth="1.5"/>
      <circle cx="200" cy="200" r={radius(target.aimingMark)} fill="#111827"/>
      {[target.outer, target.magpie, target.inner, target.bull].map((diameter,index)=><circle key={index} cx="200" cy="200" r={radius(diameter)} fill="none" stroke={diameter === target.aimingMark ? '#111827' : '#fff'} strokeWidth="1.5"/>)}
      <circle cx="200" cy="200" r={radius(target.vBull)} fill="#fff"/>
    </>}
    {orderedShots.map(shot=>{const point=matches(shot,preview)?preview!:shot;return <g className="target-shot" data-phase={shot.phase} data-index={shot.index} key={`${shot.phase}-${shot.index}`} onPointerDown={event=>startDrag(event,shot)}><circle cx={point.x} cy={point.y} r="16" fill="transparent"/><circle cx={point.x} cy={point.y} r="7" fill="#ef4444" stroke={matches(shot,selected)?'#fbbf24':'#fff'} strokeWidth={matches(shot,selected)?'3':'2'}/><text x={point.x} y={point.y+3} textAnchor="middle" fill="#fff" fontSize="8" fontWeight="800" pointerEvents="none">{shot.phase==='sighter'?`S${shot.index+1}`:shot.index+1}</text></g>})}
  </svg>
}
