import init from 'sql.js'
import { run } from './experiment.ts'
declare const WASM: string
self.onmessage = async (e) => {
  try {
    const bytes = Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0))
    const SQL = await init({ wasmBinary: bytes.buffer })
    self.postMessage({ report: run(SQL, e.data) })
  } catch (err) {
    self.postMessage({ error: String((err as Error).message) })
  }
}
