import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { UpdateNotice } from '../components/UpdateNotice'

describe('update notice', () => {
  const props = {onReload: async () => {}, onDismiss: () => {}}

  it('is hidden when no update is waiting', () => {
    expect(renderToStaticMarkup(<UpdateNotice {...props} needRefresh={false} />)).toBe('')
  })

  it('offers reload and later when an update is waiting', () => {
    const markup = renderToStaticMarkup(<UpdateNotice {...props} needRefresh />)

    expect(markup).toContain('Update ready')
    expect(markup).toContain('Save any unfinished work')
    expect(markup).toContain('Reload')
    expect(markup).toContain('Later')
  })
})
