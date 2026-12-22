import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TargetDiagram } from '../components/TargetDiagram'

describe('target diagram', () => {
  it('displays and highlights the selected shot without changing its coordinates', () => {
    const shot = {phase:'sighter' as const,index:0,x:125,y:275,score:'V' as const}
    const markup = renderToStaticMarkup(<TargetDiagram distance={600} unit="yds" shots={[shot]} selected={shot} />)

    expect(markup).toContain('data-phase="sighter" data-index="0"')
    expect(markup).toContain('cx="125" cy="275"')
    expect(markup).toContain('stroke="#fbbf24"')
    expect(markup).toContain('>S1</text>')
  })
})
