import { useState } from 'react'
import { RefreshCw } from 'lucide-react'

interface Props {
  needRefresh: boolean
  onReload: () => Promise<void>
  onDismiss: () => void
}

export function UpdateNotice({needRefresh, onReload, onDismiss}: Props) {
  const [updating, setUpdating] = useState(false)
  const [error, setError] = useState('')

  if (!needRefresh) return null

  async function reload() {
    setError('')
    setUpdating(true)
    try {
      await onReload()
    } catch (error) {
      setError(`Could not apply the update: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setUpdating(false)
    }
  }

  return <section className="update-toast" aria-label="App update" aria-live="polite">
    <div className="update-toast-heading"><RefreshCw aria-hidden="true"/><strong>Update ready</strong></div>
    <p>A new version is available. Save any unfinished work before reloading.</p>
    {error&&<p className="update-error" role="alert">{error}</p>}
    <div className="update-actions">
      <button className="update-later" disabled={updating} onClick={onDismiss}>Later</button>
      <button className="update-reload" disabled={updating} onClick={reload}>Reload</button>
    </div>
  </section>
}
