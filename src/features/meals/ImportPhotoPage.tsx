import { Camera } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SubHead } from '../../components/SubHead'
import { emptyDraft } from '../../db/meals'
import { readTextFromImage, type OcrProgress } from '../../lib/ocr'
import { recipeFromText } from '../../lib/recipeImport'
import { navigate } from '../../lib/router'
import { setPendingDraft } from './mealUtils'

export function ImportPhotoPage({ date }: { date?: string }) {
  const [progress, setProgress] = useState<OcrProgress | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const editor = `/meals/new${date ? `/${date}` : ''}`

  const read = async (files: File[]) => {
    if (!files.length) return
    job.current?.abort()
    const { signal } = (job.current = new AbortController())
    setProblem(null)
    setProgress({ stage: 'read', value: 0 })
    try {
      const pages = []
      for (const file of files) {
        setPreview(URL.createObjectURL(file))
        pages.push(await readTextFromImage(file, (p) => signal.aborted || setProgress(p), signal))
      }
      const draft = recipeFromText(pages.map((p) => p.text).join('\n'), null, true)
      if (draft) {
        setPendingDraft(draft, pages.map((p) => p.photo))
        navigate(editor, { replace: true })
      } else {
        setProblem('No text found in that photo. Try again closer up, in brighter light.')
      }
    } catch (e) {
      if (signal.aborted) return
      console.error(e)
      setProblem(
        navigator.onLine ? 'That photo couldn’t be read. Try a JPEG or PNG.' : 'Reading photos needs a connection the first time. After that it works offline.',
      )
    }
    if (!signal.aborted) setProgress(null)
  }

  return (
    <div className="page stack">
      <SubHead title="From a recipe photo" back={date ? '/plan' : '/meals'} />
      <p className="muted">
        Works with printed recipes and neat handwriting. Fill the frame with the card and avoid glare. If the recipe continues on the back, choose both photos
        together. They stay on your device.
      </p>

      {preview && <img className="scan" src={preview} alt="The recipe photo you chose" />}
      {progress ? (
        <label className="progress-field">
          <span>{progress.stage === 'download' ? 'Downloading the reader. This happens once…' : 'Reading the recipe…'}</span>
          <progress value={progress.value || undefined} max={1} />
        </label>
      ) : (
        <label className="btn btn-primary btn-block">
          <Camera /> {preview ? 'Use a different photo' : 'Take or choose a photo'}
          <input type="file" accept="image/*" multiple className="visually-hidden" onChange={(e) => read([...(e.target.files ?? [])])} />
        </label>
      )}
      {problem && (
        <p className="card note" role="alert">
          {problem}
        </p>
      )}
      <button
        type="button"
        className="btn btn-text"
        onClick={() => {
          setPendingDraft(emptyDraft())
          navigate(editor, { replace: true })
        }}
      >
        Type it in myself
      </button>
    </div>
  )
}
