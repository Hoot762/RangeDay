import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TargetDiagram } from '../components/TargetDiagram'

describe('target diagram', () => {
  it('previews a pending mark at the selected coordinates until confirmation', () => {
    const markup = renderToStaticMarkup(<TargetDiagram distance={600} unit="yds" shots={[]} pending={{x:125,y:275}} />)

    expect(markup).toContain('class="pending-target-mark"')
    expect(markup).toContain('cx="125" cy="275"')
    expect(renderToStaticMarkup(<TargetDiagram distance={600} unit="yds" shots={[]} />)).not.toContain('pending-target-mark')
  })
})
