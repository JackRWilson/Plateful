// Copies the ONNX runtime out of node_modules into public/ocr, so recipe photos
// are read on-device without any CDN. The models themselves live in public/models.
import { copyFile, mkdir, rm } from 'node:fs/promises'

const out = new URL('../public/ocr/', import.meta.url)
const dist = new URL('../node_modules/onnxruntime-web/dist/', import.meta.url)

await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })
for (const file of ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs']) await copyFile(new URL(file, dist), new URL(file, out))
