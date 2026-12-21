interface SaveHandle {
  createWritable(): Promise<{write(data: Blob): Promise<void>; close(): Promise<void>}>
}
declare global {
  interface Window {
    showSaveFilePicker?: (options?: unknown) => Promise<SaveHandle>
  }
}

// Invoke before the first await in the click handler to retain user activation.
export function chooseBackupDestination(filename: string): Promise<SaveHandle> | undefined {
  return window.showSaveFilePicker?.({
    suggestedName: filename,
    types: [{description:'Range Day backup', accept:{'application/json':['.json']}}],
  })
}

export async function saveBlob(blob: Blob, filename: string, destination?: Promise<SaveHandle>): Promise<boolean> {
  if (destination) {
    let handle: SaveHandle
    try { handle = await destination }
    catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false
      throw error
    }
    const stream = await handle.createWritable()
    await stream.write(blob)
    await stream.close()
    return true
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return true
}
