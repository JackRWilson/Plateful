import { Camera } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PasteImageButton } from '../../components/PasteImageButton'
import { SubHead } from '../../components/SubHead'
import { emptyDraft } from '../../db/meals'
import { readTextFromImage, type OcrProgress } from '../../lib/ocr'
import { usePasteImages } from '../../lib/pasteImage'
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
        setProblem('No text found. Try closer, in better light.')
      }
    } catch (e) {
      if (signal.aborted) return
      console.error(e)
      setProblem(
        navigator.onLine ? 'Couldn’t read that photo. Try a JPEG or PNG.' : 'The first scan needs a connection.',
      )
    }
    if (!signal.aborted) setProgress(null)
  }

  usePasteImages((files) => void read(files))

  return (
    <div className="page stack">
      <SubHead title="Scan a recipe" back={date ? '/plan' : '/meals'} />
      <p className="muted">Take a photo, upload one, or paste a screenshot. If there’s a back, select both photos.</p>

      {preview && <img className="scan" src={preview} alt="The recipe photo you chose" />}
      {progress ? (
        <label className="progress-field">
          <span>{progress.stage === 'download' ? 'Setting up, first time only…' : 'Reading…'}</span>
          <progress value={progress.value || undefined} max={1} />
        </label>
      ) : (
        <>
          <label className="btn btn-primary btn-block">
            <Camera /> {preview ? 'Choose another' : 'Take or upload photo'}
            <input type="file" accept="image/*" multiple className="visually-hidden" onChange={(e) => read([...(e.target.files ?? [])])} />
          </label>
          <PasteImageButton className="btn btn-block" onImages={(files) => void read(files)} />
        </>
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
        Type it in
      </button>
    </div>
  )
}
