import type { WorkerReply, WorkerRequest } from './worker'

export interface OcrProgress {
  stage: 'download' | 'read'
  value: number
}

/** Full detail up to this size; phone photos beyond it only cost memory. */
const MAX_SIZE = 2400

async function openImage(file: Blob): Promise<ImageBitmap> {
  const full = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = MAX_SIZE / Math.max(full.width, full.height)
  if (scale >= 1) return full
  const small = await createImageBitmap(full, {
    resizeWidth: Math.round(full.width * scale),
    resizeHeight: Math.round(full.height * scale),
    resizeQuality: 'high',
  })
  full.close()
  return small
}

/**
 * Reads handwriting or print from a photo, entirely on this device. The models
 * are served with the app and cached, so it also works offline after first use.
 * Lines it was not certain about end with the `UNSURE` mark.
 * Runs in a worker to keep the page responsive. Aborting frees its memory.
 */
export async function readTextFromImage(file: Blob, onProgress: (p: OcrProgress) => void, signal: AbortSignal): Promise<{ text: string; photo: Blob }> {
  const image = await openImage(file)
  signal.throwIfAborted()
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<{ text: string; photo: Blob }>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
      worker.onerror = (e) => reject(new Error(e.message || 'The reader could not start.'))
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.type === 'progress') onProgress(data)
        else if (data.type === 'done') resolve({ text: data.text, photo: data.photo })
        else reject(new Error(data.message))
      }
      const request: WorkerRequest = { image, base: new URL(import.meta.env.BASE_URL, location.origin).href }
      worker.postMessage(request, [image])
    })
  } finally {
    worker.terminate()
  }
}
