import { prepareForOcr } from './image'

/** Reads text from a photo on the device. The engine is served with the app, so nothing is uploaded. */
export async function readTextFromImage(file: Blob, onProgress: (fraction: number) => void): Promise<string> {
  const canvas = await prepareForOcr(file)
  // Loaded on demand: most visits never need OCR.
  const { createWorker, OEM, PSM } = (await import('tesseract.js')).default
  const base = new URL(`${import.meta.env.BASE_URL}ocr`, location.origin).href
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    // A real URL, not a blob, so the service worker can cache the engine for offline use.
    workerBlobURL: false,
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(m.progress)
    },
  })
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO })
    const { data } = await worker.recognize(canvas)
    return data.text.trim()
  } finally {
    await worker.terminate()
  }
}
