/** Shrinks a photo so a library of hundreds stays small, and fixes camera rotation. */
export async function resizeImage(file: Blob, maxSize = 1200, quality = 0.82): Promise<Blob> {
  const canvas = await drawImage(file, maxSize)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process that image.'))), 'image/jpeg', quality),
  )
}

/** Grayscale with stretched contrast, which Tesseract reads far better than a raw photo. */
export async function prepareForOcr(file: Blob): Promise<HTMLCanvasElement> {
  const canvas = await drawImage(file, 2400)
  const ctx = canvas.getContext('2d')!
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { data } = image
  const histogram = new Uint32Array(256)
  for (let i = 0; i < data.length; i += 4) {
    const gray = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0
    data[i] = gray
    histogram[gray]++
  }
  const cut = (data.length / 4) * 0.02
  let low = 0
  let high = 255
  for (let sum = 0; low < 254 && (sum += histogram[low]) < cut; ) low++
  for (let sum = 0; high > low + 1 && (sum += histogram[high]) < cut; ) high--
  for (let i = 0; i < data.length; i += 4) {
    const v = ((data[i] - low) * 255) / (high - low)
    data[i] = data[i + 1] = data[i + 2] = v
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

async function drawImage(file: Blob, maxSize: number): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('This browser can’t open that image. Try a JPEG or PNG.')
  }
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}
