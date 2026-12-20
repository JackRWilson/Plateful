import * as ort from 'onnxruntime-web/wasm'
import characters from './characters.json'

/** A line of text on the page: a rectangle around (cx, cy), tilted by `angle` radians. */
export interface Box {
  cx: number
  cy: number
  width: number
  height: number
  angle: number
}

/** What the model saw in one line, kept in full so later steps can weigh alternatives. */
export interface Reading {
  text: string
  /** Time step at which each character of `text` was read. */
  steps: number[]
  /** Log-probabilities, `steps` rows by `characters` columns. */
  logits: Float32Array
  /** Time steps covering the line itself, without padding. */
  length: number
}

export interface Models {
  detector: ort.InferenceSession
  recognizer: ort.InferenceSession
}

const LINE_HEIGHT = 48
const DETECT_SIZE = 1280
export const CHARACTERS: string[] = characters
export const CLASSES = CHARACTERS.length

export async function loadModels(wasmBase: string, detector: Uint8Array, recognizer: Uint8Array): Promise<Models> {
  ort.env.wasm.wasmPaths = wasmBase
  // Threads need special response headers that GitHub Pages cannot send.
  ort.env.wasm.numThreads = 1
  ort.env.logLevel = 'error'
  const create = (data: Uint8Array) => ort.InferenceSession.create(data, { executionProviders: ['wasm'] })
  return { detector: await create(detector), recognizer: await create(recognizer) }
}

type Source = OffscreenCanvas | ImageBitmap
const context = (c: OffscreenCanvas) => c.getContext('2d', { willReadFrequently: true })!

/** The models expect blue-green-red planes. */
function toTensor(canvas: OffscreenCanvas, mean: number[], std: number[]): ort.Tensor {
  const { width, height } = canvas
  const { data } = context(canvas).getImageData(0, 0, width, height)
  const size = width * height
  const out = new Float32Array(3 * size)
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < size; i++) out[c * size + i] = (data[i * 4 + 2 - c] / 255 - mean[c]) / std[c]
  }
  return new ort.Tensor('float32', out, [1, 3, height, width])
}

/** Finds lines of text. The model marks text pixels; each connected patch is one line. */
export async function detectLines({ detector }: Models, image: Source): Promise<Box[]> {
  const scale = Math.min(1, DETECT_SIZE / Math.max(image.width, image.height))
  const w = Math.max(32, Math.round((image.width * scale) / 32) * 32)
  const h = Math.max(32, Math.round((image.height * scale) / 32) * 32)
  const canvas = new OffscreenCanvas(w, h)
  context(canvas).drawImage(image, 0, 0, w, h)
  const result = await detector.run({ [detector.inputNames[0]]: toTensor(canvas, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]) })
  const map = result[detector.outputNames[0]].data as Float32Array

  const seen = new Uint8Array(w * h)
  const boxes: Box[] = []
  for (let start = 0; start < map.length; start++) {
    if (seen[start] || map[start] <= 0.2) continue
    const patch = [start]
    seen[start] = 1
    let total = 0
    for (let n = 0; n < patch.length; n++) {
      const x = patch[n] % w
      const y = (patch[n] / w) | 0
      total += map[patch[n]]
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          const next = ny * w + nx
          if (!seen[next] && map[next] > 0.2) {
            seen[next] = 1
            patch.push(next)
          }
        }
      }
    }
    if (patch.length < 20 || total / patch.length < 0.45) continue
    const box = tightestBox(patch, w)
    if (Math.min(box.width, box.height) < 4) continue
    // The model marks a shrunken core of each line, so grow it back, plus room for tall strokes.
    const grow = (box.width * box.height * 1.6) / (box.width + box.height)
    boxes.push({
      cx: (box.cx * image.width) / w,
      cy: (box.cy * image.height) / h,
      width: ((box.width + grow) * image.width) / w,
      height: ((box.height + grow) * image.height) / h,
      angle: box.angle,
    })
  }
  return boxes
}

function tightestBox(patch: number[], w: number): Box {
  let best: (Box & { area: number }) | null = null
  for (let degrees = -20; degrees <= 20; degrees++) {
    const angle = (degrees * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const p of patch) {
      const x = p % w
      const y = (p / w) | 0
      const u = x * cos + y * sin
      const v = y * cos - x * sin
      if (u < u0) u0 = u
      if (u > u1) u1 = u
      if (v < v0) v0 = v
      if (v > v1) v1 = v
    }
    const width = u1 - u0 + 1
    const height = v1 - v0 + 1
    if (best && width * height >= best.area) continue
    const u = u0 + width / 2
    const v = v0 + height / 2
    best = { area: width * height, cx: u * cos - v * sin, cy: u * sin + v * cos, width, height, angle }
  }
  return best!
}

/** Reads one line. */
export async function readLine({ recognizer }: Models, image: Source, box: Box): Promise<Reading> {
  const scale = LINE_HEIGHT / box.height
  const width = Math.max(8, Math.round(box.width * scale))
  const canvas = new OffscreenCanvas(Math.max(width, 160), LINE_HEIGHT)
  const ctx = context(canvas)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.beginPath()
  ctx.rect(0, 0, width, LINE_HEIGHT)
  ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  ctx.scale(scale, scale)
  ctx.translate(box.width / 2, box.height / 2)
  ctx.rotate(-box.angle)
  ctx.translate(-box.cx, -box.cy)
  ctx.drawImage(image, 0, 0)

  const result = await recognizer.run({ [recognizer.inputNames[0]]: toTensor(canvas, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]) })
  const output = result[recognizer.outputNames[0]]
  const logits = (output.data as Float32Array).map((p) => Math.log(Math.max(p, 1e-9)))
  const total = output.dims[1]

  let text = ''
  const steps: number[] = []
  let previous = 0
  for (let t = 0; t < total; t++) {
    let best = 0
    for (let c = 1; c < CLASSES; c++) if (logits[t * CLASSES + c] > logits[t * CLASSES + best]) best = c
    if (best && best !== previous) {
      text += CHARACTERS[best]
      steps.push(t)
    }
    previous = best
  }
  return { text, steps, logits, length: Math.min(total, Math.ceil((total * width) / canvas.width)) }
}
