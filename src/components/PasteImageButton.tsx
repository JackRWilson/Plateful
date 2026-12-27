import { ClipboardPaste } from 'lucide-react'
import { canReadClipboard, readClipboardImages } from '../lib/pasteImage'
import { toast } from './feedback'

/** Pastes a copied picture. Phones have no Ctrl+V. */
export function PasteImageButton({ className, onImages }: { className: string; onImages: (files: File[]) => void }) {
  if (!canReadClipboard()) return null
  const paste = () => readClipboardImages().then(onImages, (e: Error) => toast(e.message))
  return (
    <button type="button" className={className} onClick={paste}>
      <ClipboardPaste /> Paste image
    </button>
  )
}
