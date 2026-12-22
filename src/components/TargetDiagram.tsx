import type { MouseEvent } from 'react'
import type { TargetShot } from '../types/models'
import { getFClassTarget, targetRadius, TARGET_VIEW_SIZE } from '../utils/targets'

interface Props {
  distance: number
  unit: 'yds' | 'm'
  shots: TargetShot[]
  legacy?: boolean
  pending?: { x: number; y: number } | null
  onClick?: (event: MouseEvent<SVGSVGElement>) => void
}

export function TargetDiagram({distance, unit, shots, legacy = false, pending, onClick}: Props) {
  const target = getFClassTarget(distance, unit)
  if (!legacy && !target) return <p>Scaled target unavailable for this distance.</p>
  const radius = (diameter: number) => targetRadius(diameter, target!.hit)
  return <svg className={`target-face${onClick ? ' target-interactive' : ''}`} viewBox={`0 0 ${TARGET_VIEW_SIZE} ${TARGET_VIEW_SIZE}`} role="img" aria-label={legacy ? 'Original illustrative target with saved marks' : `Bisley F-Class target at ${distance} yards`} onClick={onClick}>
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
    {shots.map((shot,i)=><g key={`${shot.phase}-${shot.index}`}><circle cx={shot.x} cy={shot.y} r="7" fill="#ef4444" stroke="#fff" strokeWidth="2"/><text x={shot.x} y={shot.y+3} textAnchor="middle" fill="#fff" fontSize="8" fontWeight="800">{i+1}</text></g>)}
    {pending&&<circle className="pending-target-mark" cx={pending.x} cy={pending.y} r="9" fill="#f59e0b" stroke="#111827" strokeWidth="3" strokeDasharray="3 2"/>}
  </svg>
}
