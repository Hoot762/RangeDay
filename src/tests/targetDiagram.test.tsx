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

  it('renders the full long-range TR target rings over the hit frame with a ring rather than a filled V-bull', () => {
    const target = getTRTarget(1000, 'yds')!
    const scale = trScale(target)
    const markup = renderToStaticMarkup(<TargetDiagram discipline="tr" distance={1000} unit="yds" shots={[]} />)
    expect(markup).toContain('Bisley TR target at 1000 yards')
    expect(markup).not.toContain('clip-path')
    expect(markup).toContain(`width="${target.width*scale}" height="${target.height*scale}" fill="#fff"`)
    expect(markup).toContain(`r="${target.outer*scale/2}"`)
    expect(markup).not.toContain('fill="#fff" strokeWidth="1.5"></circle>')
    expect(markup).toContain('stroke-width="0.8"')
  })
})
