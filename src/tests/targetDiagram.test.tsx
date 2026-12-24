import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TargetDiagram } from '../components/TargetDiagram'
import { getTRTarget, trScale } from '../utils/targets'

describe('target diagram', () => {
  it('displays and highlights the selected shot without changing its coordinates', () => {
    const shot = {phase:'sighter' as const,index:0,x:125,y:275,score:'V' as const}
    const markup = renderToStaticMarkup(<TargetDiagram distance={600} unit="yds" shots={[shot]} selected={shot} />)

    expect(markup).toContain('data-phase="sighter" data-index="0"')
    expect(markup).toContain('cx="125" cy="275"')
    expect(markup).toContain('stroke="#fbbf24"')
    expect(markup).toContain('>S1</text>')
  })

  it('offers zoom controls only on the interactive target', () => {
    const interactive = renderToStaticMarkup(<TargetDiagram distance={600} unit="yds" shots={[]} onClick={()=>{}} />)
    const history = renderToStaticMarkup(<TargetDiagram distance={600} unit="yds" shots={[]} />)

    expect(interactive).toContain('aria-label="Target zoom"')
    expect(interactive).toContain('Zoom in')
    expect(interactive).toContain('Reset (1×)')
    expect(history).not.toContain('aria-label="Target zoom"')
  })

  it.each([800, 900, 1000])('shows all five TR rings on a continuous face with a distinct hit boundary at %i yards', distance => {
    const target = getTRTarget(distance, 'yds')!
    const scale = trScale(target)
    const markup = renderToStaticMarkup(<TargetDiagram discipline="tr" distance={distance} unit="yds" shots={[]} onClick={()=>{}} />)
    expect(markup).toContain(`Bisley TR target at ${distance} yards`)
    expect(markup).not.toContain('clip-path')
    expect(markup).toContain('<rect width="400" height="400" fill="#fff"')
    expect(markup).toContain(`width="${target.width*scale}" height="${target.height*scale}" fill="#fff"`)
    expect(markup).toMatch(/<rect [^>]*stroke-dasharray=/)
    for (const diameter of [target.outer, target.magpie, target.inner, target.bull, target.vBull]) {
      expect(markup).toContain(`cx="200" cy="200" r="${diameter*scale/2}" fill="none"`)
    }
    expect(markup).toContain('stroke-width="0.8"')
  })

  it('keeps the solid hit frame where all TR rings fit inside it', () => {
    const markup = renderToStaticMarkup(<TargetDiagram discipline="tr" distance={600} unit="yds" shots={[]} />)
    expect(markup).toContain('fill="#f5f1df"')
    expect(markup).not.toContain('stroke-dasharray')
  })
})
