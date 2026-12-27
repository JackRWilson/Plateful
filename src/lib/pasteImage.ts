import { useEffect, useRef } from 'react'

/** The pictures in what is being pasted. None when it is text for a field, which may come with a picture of itself (as from Word). */
export function pastedImages(data: DataTransfer | null, intoField: boolean): File[] {
  if (!data || (intoField && data.getData('text/plain'))) return []
  return [...data.files].filter((f) => f.type.startsWith('image/'))
}

/** Ctrl+V, or a phone's own Paste, anywhere on the page. Open pop-ups keep theirs. */
export function usePasteImages(onImages: (files: File[]) => void): void {
  const latest = useRef(onImages)
  useEffect(() => {
    latest.current = onImages
  })
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      const files = pastedImages(e.clipboardData, e.target instanceof Element && e.target.matches('input, textarea'))
      if (!files.length) return
      e.preventDefault()
      latest.current(files)
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  }, [])
}

export const canReadClipboard = () => typeof navigator.clipboard?.read === 'function'

/** The copied pictures, for a Paste button. The browser may ask first. */
export async function readClipboardImages(): Promise<File[]> {
  let items: ClipboardItems
  try {
    items = await navigator.clipboard.read()
  } catch {
    throw new Error('Couldn’t paste. Allow pasting when asked, or upload the image.')
  }
  const files = await Promise.all(
    items.map(async (item) => {
      const type = item.types.find((t) => t.startsWith('image/'))
      return type ? [new File([await item.getType(type)], 'pasted', { type })] : []
    }),
  )
  if (!files.flat().length) throw new Error('No image copied. Copy one, then paste it here.')
  return files.flat()
}
