import { correctReading, mergeSplitWords } from './correct'
import { isDoubtful } from './doubt'
import { detectLines, loadModels, readLine, type Models } from './engine'
import { linesToSplit, readingOrder, type Line } from './layout'

export type WorkerRequest = { image: ImageBitmap; base: string }
export type WorkerReply = { type: 'progress'; stage: 'download' | 'read'; value: number } | { type: 'done'; text: string; photo: Blob } | { type: 'failed'; message: string }

const reply = (message: WorkerReply) => postMessage(message)
let models: Promise<Models> | null = null

const FILES = ['text-detection.onnx', 'text-recognition.onnx']
/** Approximate total, used only to draw the progress bar. */
const DOWNLOAD_BYTES = 22_100_000

async function load(base: string): Promise<Models> {
  let received = 0
  const [detector, recognizer] = await Promise.all(
    FILES.map(async (file) => {
      const response = await fetch(`${base}models/${file}`)
      if (!response.ok || !response.body) throw new Error(`Could not load ${file}`)
      const chunks: Uint8Array<ArrayBuffer>[] = []
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        received += value.length
        reply({ type: 'progress', stage: 'download', value: Math.min(received / DOWNLOAD_BYTES, 1) })
      }
      return new Uint8Array(await new Blob(chunks).arrayBuffer())
    }),
  )
  return loadModels(`${base}ocr/`, detector, recognizer)
}

async function readPage(image: ImageBitmap, engine: Models): Promise<{ text: string; photo: Blob }> {
  reply({ type: 'progress', stage: 'read', value: 0 })
  const boxes = await detectLines(engine, image)
  const progress = (n: number) => reply({ type: 'progress', stage: 'read', value: 0.3 + 0.7 * Math.min(n / (boxes.length * 1.2), 1) })
  progress(0)

  let count = 0
  const read = async (box: Line['box']): Promise<Line> => {
    let reading = await readLine(engine, image, box)
    if (/^\d4\s?[tTcC]/.test(reading.text)) {
      // "24 T" is nearly always 2½ or 2¼ with the fraction run together. A tighter second look often tells which.
      const closer = await readLine(engine, image, { ...box, height: box.height * 0.92 })
      if (/^\d\s?[14YyVv]?[2zZ]/.test(closer.text)) reading = closer
    }
    progress(++count)
    return { box, reading }
  }
  let lines: Line[] = []
  for (const box of boxes) lines.push(await read(box))

  // Reading each half again on its own is more accurate than cutting the text. A row can hold
  // a heading and two columns, so look twice.
  for (let pass = 0; pass < 2; pass++) {
    const splits = linesToSplit(lines)
    if (!splits.size) break
    const next: Line[] = []
    for (const line of lines) {
      const halves = splits.get(line)
      if (halves) for (const half of halves) next.push(await read(half))
      else next.push(line)
    }
    lines = next
  }
  const text = readingOrder(
    lines
      .filter((l) => l.reading.text.trim())
      .map((l) => {
        const corrected = correctReading(l.reading)
        return { ...l, text: corrected, unsure: isDoubtful(l.reading, corrected) }
      }),
  )
  return { text: mergeSplitWords(text), photo: await cropToText(image, boxes) }
}

/** The photo without the surrounding table, for comparing against the result. */
async function cropToText(image: ImageBitmap, boxes: Line['box'][]): Promise<Blob> {
  const margin = Math.max(image.width, image.height) * 0.02
  const edge = (pick: (...n: number[]) => number, at: (b: Line['box']) => number, empty: number) => (boxes.length ? pick(...boxes.map(at)) : empty)
  const x0 = Math.max(0, edge(Math.min, (b) => b.cx - b.width / 2, 0) - margin)
  const y0 = Math.max(0, edge(Math.min, (b) => b.cy - b.height / 2, 0) - margin)
  const x1 = Math.min(image.width, edge(Math.max, (b) => b.cx + b.width / 2, image.width) + margin)
  const y1 = Math.min(image.height, edge(Math.max, (b) => b.cy + b.height / 2, image.height) + margin)
  const canvas = new OffscreenCanvas(Math.round(x1 - x0), Math.round(y1 - y0))
  canvas.getContext('2d')!.drawImage(image, -x0, -y0)
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    models ??= load(data.base)
    const { text, photo } = await readPage(data.image, await models)
    reply({ type: 'done', text, photo })
  } catch (error) {
    models = null
    reply({ type: 'failed', message: String(error) })
  }
}
