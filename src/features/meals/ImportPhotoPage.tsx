import { Camera } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SubHead } from '../../components/PageHead'
import { emptyDraft } from '../../db/meals'
import { readTextFromImage } from '../../lib/ocr'
import { recipeFromText } from '../../lib/recipeImport'
import { navigate } from '../../lib/router'
import { setPendingDraft } from './mealUtils'

type Status = { kind: 'idle' } | { kind: 'reading'; progress: number } | { kind: 'done' } | { kind: 'failed'; message: string }

export function ImportPhotoPage() {
  const [preview, setPreview] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const run = useRef(0)
  useEffect(
    () => () => {
      run.current++
    },
    [],
  )

  const read = async (file: File | undefined) => {
    if (!file) return
    // A newer photo, or leaving the page, makes this result stale.
    const mine = ++run.current
    if (preview) URL.revokeObjectURL(preview)
    setPreview(URL.createObjectURL(file))
    setText('')
    setStatus({ kind: 'reading', progress: 0 })
    try {
      const result = await readTextFromImage(file, (progress) => {
        if (run.current === mine) setStatus({ kind: 'reading', progress })
      })
      if (run.current !== mine) return
      setText(result)
      setStatus(result ? { kind: 'done' } : { kind: 'failed', message: 'No text found in that photo. Try again closer up, in brighter light.' })
    } catch (e) {
      console.error(e)
      if (run.current !== mine) return
      setStatus({
        kind: 'failed',
        message: navigator.onLine ? 'That photo couldn’t be read. Try a JPEG or PNG.' : 'Reading photos needs a connection the first time. After that it works offline.',
      })
    }
  }

  const next = () => {
    setPendingDraft(recipeFromText(text) ?? emptyDraft())
    navigate('/meals/new', { replace: true })
  }

  return (
    <div className="page stack">
      <SubHead title="From a recipe photo" back="/meals" />
      <p className="muted">
        Works best on printed recipes, photographed flat in good light. Handwriting is hit and miss, so expect to fix some words. The photo stays on your
        device.
      </p>

      {preview && <img className="scan" src={preview} alt="The recipe photo you chose" />}
      <label className={preview ? 'btn btn-block' : 'btn btn-primary btn-block'}>
        <Camera /> {preview ? 'Use a different photo' : 'Take or choose a photo'}
        <input type="file" accept="image/*" className="visually-hidden" onChange={(e) => read(e.target.files?.[0])} />
      </label>

      {status.kind === 'reading' && (
        <label className="progress-field">
          <span>{status.progress ? 'Reading the recipe…' : 'Getting ready. The first time takes a little longer…'}</span>
          <progress value={status.progress || undefined} max={1} />
        </label>
      )}
      {status.kind === 'failed' && (
        <p className="card note" role="alert">
          {status.message}
        </p>
      )}
      {status.kind === 'done' && (
        <>
          <label className="field">
            <span>Fix any misread words, then continue</span>
            <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <button type="button" className="btn btn-primary btn-block" onClick={next}>
            Continue to recipe
          </button>
        </>
      )}
      {status.kind !== 'done' && (
        <button type="button" className="btn btn-text" onClick={next}>
          Type it in myself
        </button>
      )}
    </div>
  )
}
