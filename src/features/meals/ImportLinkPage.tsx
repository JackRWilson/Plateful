import { useState, type FormEvent } from 'react'
import { toast } from '../../components/feedback'
import { SubHead } from '../../components/SubHead'
import { emptyDraft, type MealDraft } from '../../db/meals'
import { BlockedError, BOOKMARKLET, importFromUrl, recipeFromPaste } from '../../lib/recipeImport'
import { navigate } from '../../lib/router'
import { setPendingDraft } from './mealUtils'

const normalizeUrl = (s: string) => {
  const text = s.trim()
  if (!text) return null
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
    return url.hostname.includes('.') ? url.href : null
  } catch {
    return null
  }
}

export function ImportLinkPage({ date }: { date?: string }) {
  const openDraft = (draft: MealDraft) => {
    setPendingDraft(draft)
    navigate(`/meals/new${date ? `/${date}` : ''}`, { replace: true })
  }
  const [link, setLink] = useState('')
  const [pasted, setPasted] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<'blocked' | 'none' | 'invalid' | null>(null)
  const [pasteFailed, setPasteFailed] = useState(false)
  const url = normalizeUrl(link)

  const fetchLink = async (e: FormEvent) => {
    e.preventDefault()
    if (!url) return setProblem('invalid')
    setBusy(true)
    setProblem(null)
    try {
      const draft = await importFromUrl(url)
      if (draft) return openDraft(draft)
      setProblem('none')
    } catch (error) {
      if (!(error instanceof BlockedError)) console.error(error)
      setProblem('blocked')
    } finally {
      setBusy(false)
    }
  }

  const readPasted = () => {
    const draft = recipeFromPaste(pasted, url)
    if (draft && (draft.ingredients.length || draft.steps.length)) openDraft(draft)
    else setPasteFailed(true)
  }

  return (
    <div className="page stack">
      <SubHead title="From a website" back={date ? '/plan' : '/meals'} />

      <form className="stack" onSubmit={fetchLink} noValidate>
        <label className="field">
          <span>Recipe link</span>
          <input type="url" inputMode="url" autoCapitalize="off" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" aria-invalid={problem === 'invalid'} />
          {problem === 'invalid' && <small className="error">Enter a web address</small>}
        </label>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Reading…' : 'Get recipe'}
        </button>
      </form>

      {(problem === 'blocked' || problem === 'none') && (
        <div className="card note" role="alert">
          <p>
            <strong>{problem === 'blocked' ? 'Couldn’t read that site.' : 'No recipe found there.'}</strong>{' '}
            <a href={url ?? '#'} target="_blank" rel="noreferrer">
              Open it
            </a>
            , copy the recipe, and paste it below.
          </p>
        </div>
      )}

      <label className="field">
        <span>Or paste the recipe</span>
        <textarea
          rows={8}
          value={pasted}
          onChange={(e) => {
            setPasted(e.target.value)
            setPasteFailed(false)
          }}
          placeholder="Ingredients and directions"
        />
        {pasteFailed && <small className="error">No recipe found in that text</small>}
      </label>
      <button type="button" className="btn btn-block" disabled={!pasted.trim()} onClick={readPasted}>
        Use this
      </button>
      <button type="button" className="btn btn-text" onClick={() => openDraft({ ...emptyDraft(), sourceUrl: url })}>
        Type it in
      </button>

      <details className="card">
        <summary>One-tap bookmark</summary>
        <ol>
          <li>Copy the code below.</li>
          <li>Make a bookmark and set its address to the code.</li>
          <li>Open it on a recipe page, then paste above.</li>
        </ol>
        <button
          type="button"
          className="btn btn-small"
          onClick={() =>
            navigator.clipboard.writeText(BOOKMARKLET).then(
              () => toast('Code copied'),
              () => toast('Couldn’t copy'),
            )
          }
        >
          Copy code
        </button>
      </details>
    </div>
  )
}
