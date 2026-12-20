// Copies the Tesseract OCR engine and English language data out of node_modules
// into public/ocr, so recipe photos are read on-device without any CDN.
import { copyFile, mkdir } from 'node:fs/promises'

const out = new URL('../public/ocr/', import.meta.url)
const modules = new URL('../node_modules/', import.meta.url)

const files = [
  'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
]

await mkdir(out, { recursive: true })
await Promise.all(files.map((f) => copyFile(new URL(f, modules), new URL(f.split('/').pop(), out))))
