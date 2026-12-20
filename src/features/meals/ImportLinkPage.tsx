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
          {problem === 'invalid' && <small className="error">Enter a full web address</small>}
        </label>
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Reading the page…' : 'Get recipe'}
        </button>
      </form>

      {(problem === 'blocked' || problem === 'none') && (
        <div className="card note" role="alert">
          <p>
            <strong>{problem === 'blocked' ? 'Plateful couldn’t read that page.' : 'No recipe data was found on that page.'}</strong>{' '}
            {problem === 'blocked' && 'Many recipe sites block other apps from reading them. '}You can still bring it in:
          </p>
          <ol>
            <li>
              Open{' '}
              <a href={url ?? '#'} target="_blank" rel="noreferrer">
                the recipe
              </a>
              .
            </li>
            <li>Select the ingredients and method, and copy them.</li>
            <li>Come back and paste them below.</li>
          </ol>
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
          placeholder="Recipe text, with its Ingredients and Directions headings if you can"
        />
        {pasteFailed && <small className="error">No recipe found in that text. Copy the ingredients and method, then try again.</small>}
      </label>
      <button type="button" className="btn btn-block" disabled={!pasted.trim()} onClick={readPasted}>
        Use pasted recipe
      </button>
      <button type="button" className="btn btn-text" onClick={() => openDraft({ ...emptyDraft(), sourceUrl: url })}>
        Type it in myself
      </button>

      <details className="card">
        <summary>Save recipes faster with a bookmark</summary>
        <p>This bookmark copies a recipe, neatly organized, from most recipe sites. It runs only on the page you’re viewing and sends nothing anywhere.</p>
        <ol>
          <li>Copy the bookmark code below.</li>
          <li>Create any bookmark in your browser, then edit it and replace its address with the code.</li>
          <li>On a recipe page, open the bookmark. Then paste into the box above.</li>
        </ol>
        <button
          type="button"
          className="btn btn-small"
          onClick={() =>
            navigator.clipboard.writeText(BOOKMARKLET).then(
              () => toast('Bookmark code copied'),
              () => toast('Couldn’t copy. Your browser blocked access to the clipboard.'),
            )
          }
        >
          Copy bookmark code
        </button>
      </details>
    </div>
  )
}
