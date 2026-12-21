class TestFileReader {
  onload: ((event: {target: {result: ArrayBuffer}}) => void) | null = null
  onerror: ((event: {target: {error: unknown}}) => void) | null = null
  readAsArrayBuffer(blob: Blob) {
    blob.arrayBuffer().then(result => this.onload?.({target:{result}}))
      .catch(error => this.onerror?.({target:{error}}))
  }
}
Object.defineProperty(globalThis, 'self', {value:globalThis, configurable:true})
Object.defineProperty(globalThis, 'FileReader', {value:TestFileReader, configurable:true})
