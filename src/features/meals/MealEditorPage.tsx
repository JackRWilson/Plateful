import { Camera, Check, ClipboardList, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { attempt, confirm, toast } from '../../components/feedback'
import { PasteImageButton } from '../../components/PasteImageButton'
import { SubHead } from '../../components/SubHead'
import { Sheet } from '../../components/Sheet'
import { addToPlan, emptyDraft, saveMeal } from '../../db/meals'
import type { Ingredient } from '../../db/types'
import { useData } from '../../lib/data'
import { usePhotoUrl } from '../../lib/hooks'
import { resizeImage } from '../../lib/image'
import { usePasteImages } from '../../lib/pasteImage'
import { parseIngredientLines } from '../../lib/ingredients'
import { dayName } from '../../lib/dates'
import { goBack, navigate, setLeaveGuard } from '../../lib/router'
import { uid } from '../../lib/uid'
import { formatQuantity, parseQuantity, UNITS } from '../../lib/units'
import { allTags, peekPendingDraft, peekPendingSlot, setPendingDraft } from './mealUtils'

interface IngredientRow {
  id: string
  amount: string
  unit: string
  name: string
  /** What was loaded, so an untouched amount is saved exactly rather than re-read from rounded text. */
  original: { text: string; quantity: number | null }
  /** Scanned, but the reader wasn't sure of it. Cleared once the user edits or confirms the row. */
  review: boolean
}

const toRow = (i: Ingredient, review = false): IngredientRow => {
  const text = i.quantity === null ? '' : formatQuantity(i.quantity)
  return { id: i.id, amount: text, unit: i.unit, name: i.name, original: { text, quantity: i.quantity }, review }
}
const blankRow = () => toRow({ id: uid(), quantity: null, unit: '', name: '' })
const rowQuantity = (r: IngredientRow) => (r.amount === r.original.text ? r.original.quantity : parseQuantity(r.amount))
const badAmount = (r: IngredientRow) => r.amount.trim() !== '' && rowQuantity(r) === null
const isBlank = (r: IngredientRow) => !r.name.trim() && !r.amount.trim()

const wholeNumber = (s: string) => (Number(s) > 0 ? Math.round(Number(s)) : null)
const numberText = (n: number | null) => (n === null ? '' : String(n))

export function MealEditorPage({ id, date }: { id?: string; date?: string }) {
  const { meals, mealMap } = useData()
  const [meal] = useState(() => (id ? mealMap.get(id) : undefined))
  const [pending] = useState(() => (id ? null : peekPendingDraft()))
  const imported = pending?.draft ?? null
  const [scanUrls] = useState(() => (pending?.scans ?? []).map((s) => URL.createObjectURL(s)))
  const [start] = useState(() => {
    const d = meal ?? imported ?? emptyDraft()
    return {
      name: d.name,
      rows: d.ingredients.length ? d.ingredients.map((i) => toRow(i, imported?.review?.includes(i.id))) : [blankRow()],
      steps: (d.steps.length ? d.steps : ['']).map((text) => ({ id: uid(), text })),
      prep: numberText(d.prepMinutes),
      cook: numberText(d.cookMinutes),
      servings: numberText(d.servings),
      tags: d.tags.join(', '),
      sourceUrl: d.sourceUrl,
    }
  })
  const [form, setForm] = useState(start)
  const [photo, setPhoto] = useState<Blob | null | undefined>(imported?.photo ?? undefined)
  const [showErrors, setShowErrors] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [focusId, setFocusId] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const storedUrl = usePhotoUrl(meal?.photoId ?? null)
  const newUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  const photoUrl = photo === undefined ? storedUrl : newUrl

  const dirty = form !== start || photo !== undefined || imported !== null
  useEffect(() => {
    if (!dirty) return
    setLeaveGuard(() =>
      confirm({
        title: 'Discard this recipe?',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        danger: true,
      }),
    )
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => {
      setLeaveGuard(null)
      window.removeEventListener('beforeunload', warn)
    }
  }, [dirty])
  useEffect(() => () => setPendingDraft(null), [])

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return
    try {
      setPhoto(await resizeImage(file))
    } catch (e) {
      toast((e as Error).message)
    }
  }
  usePasteImages(([file]) => void pickPhoto(file))

  if (id && !meal) {
    return (
      <div className="page">
        <SubHead title="Edit meal" back="/meals" />
        <p className="pad muted">Meal not found</p>
      </div>
    )
  }

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))
  const setRow = (rowId: string, patch: Partial<IngredientRow>) =>
    setForm((f) => ({ ...f, rows: f.rows.map((r) => (r.id === rowId ? { ...r, review: false, ...patch } : r)) }))
  const addRow = () => {
    const row = blankRow()
    setForm((f) => ({ ...f, rows: [...f.rows, row] }))
    setFocusId(row.id)
  }
  const addStep = () => {
    const step = { id: uid(), text: '' }
    setForm((f) => ({ ...f, steps: [...f.steps, step] }))
    setFocusId(step.id)
  }

  const tagList = form.tags.split(',').map((t) => t.trim()).filter(Boolean)
  const suggestions = allTags(meals).filter((t) => !tagList.some((x) => x.toLowerCase() === t.toLowerCase())).slice(0, 8)

  const nameMissing = !form.name.trim()
  const rowError = (r: IngredientRow) =>
    badAmount(r) ? 'Use a number, like 1/2 or 1.5' : r.amount.trim() && !r.name.trim() ? 'Add a name' : null

  const flagged = form.rows.filter((r) => r.review)
  const reviewNext = () => {
    const row = formRef.current?.querySelector<HTMLElement>('.ingredient-row.flagged')
    row?.querySelector('input')?.focus({ preventScroll: true })
    row?.scrollIntoView({ block: 'center' })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    if (nameMissing || form.rows.some(rowError)) {
      setShowErrors(true)
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setSaving(true)
    let savedId = ''
    const ok = await attempt(async () => {
      savedId = await saveMeal(
        {
          name: form.name.trim(),
          ingredients: form.rows
            .filter((r) => !isBlank(r))
            .map((r) => ({ id: r.id, quantity: rowQuantity(r), unit: r.unit, name: r.name.trim() })),
          steps: form.steps.map((s) => s.text.trim()).filter(Boolean),
          prepMinutes: wholeNumber(form.prep),
          cookMinutes: wholeNumber(form.cook),
          servings: wholeNumber(form.servings),
          tags: [...new Set(tagList)],
          sourceUrl: form.sourceUrl,
          photo,
        },
        id,
      )
      if (date) await addToPlan(date, savedId, peekPendingSlot())
    })
    setSaving(false)
    if (!ok) return
    // Ask the browser not to clear this data when the device runs low on space.
    void navigator.storage?.persist?.()
    setLeaveGuard(null)
    if (id) history.back()
    else if (date) goBack('/plan')
    else navigate(`/meals/${savedId}`, { replace: true })
    toast(id ? 'Changes saved' : date ? `${form.name.trim()} added to ${dayName(date)}` : `${form.name.trim()} saved`)
  }

  return (
    <form className="page editor" ref={formRef} onSubmit={submit} noValidate>
      <SubHead title={id ? 'Edit meal' : 'New meal'} back={id ? `/meals/${id}` : date ? '/plan' : '/meals'}>
        <button type="submit" className="btn btn-primary btn-small" disabled={saving}>
          Save
        </button>
      </SubHead>

      {flagged.length > 0 && (
        <div className="card note flagged-note">
          <p role="status">
            <strong>
              {flagged.length} ingredient{flagged.length === 1 ? '' : 's'} flagged for review
            </strong>
          </p>
          <button type="button" className="btn btn-small" onClick={reviewNext}>
            Review
          </button>
        </div>
      )}
      {flagged.length === 0 && imported && imported.ingredients.length + imported.steps.length > 0 && (
        <p className="card note">Check the amounts before saving.</p>
      )}
      {scanUrls.map((url) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          <img className="scan" src={url} alt="Your recipe photo. Opens full size." />
        </a>
      ))}

      <div className={photoUrl ? 'photo-field has-photo' : 'photo-field'}>
        {photoUrl && <img src={photoUrl} alt="" />}
        <label className="btn btn-small">
          <Camera /> {photoUrl ? 'Change photo' : 'Add photo'}
          <input type="file" accept="image/*" className="visually-hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
        </label>
        <PasteImageButton className="btn btn-small" onImages={([file]) => void pickPhoto(file)} />
        {photoUrl && (
          <button type="button" className="btn btn-small" onClick={() => setPhoto(meal?.photoId ? null : undefined)}>
            Remove
          </button>
        )}
      </div>

      <label className="field">
        <span>Name</span>
        <input value={form.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={showErrors && nameMissing} placeholder="Lemon chicken" />
        {showErrors && nameMissing && <small className="error">Add a name</small>}
      </label>

      <div className="field-row">
        {(
          [
            ['prep', 'Prep (min)'],
            ['cook', 'Cook (min)'],
            ['servings', 'Serves'],
          ] as const
        ).map(([key, label]) => (
          <label className="field" key={key}>
            <span>{label}</span>
            <input inputMode="numeric" value={form[key]} onChange={(e) => set({ [key]: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
          </label>
        ))}
      </div>

      <fieldset>
        <legend>Ingredients</legend>
        {form.rows.map((r) => {
          const error = showErrors ? rowError(r) : null
          return (
            <div key={r.id}>
              <div className={r.review ? 'ingredient-row flagged' : 'ingredient-row'}>
                <input
                  className="qty"
                  aria-label="Amount"
                  placeholder="1 1/2"
                  value={r.amount}
                  autoFocus={focusId === r.id}
                  aria-invalid={!!error && badAmount(r)}
                  onChange={(e) => setRow(r.id, { amount: e.target.value })}
                />
                <select aria-label="Unit" value={r.unit} onChange={(e) => setRow(r.id, { unit: e.target.value })}>
                  <option value="">–</option>
                  {UNITS.map((u) => (
                    <option key={u.id}>{u.id}</option>
                  ))}
                </select>
                <input
                  aria-label="Ingredient"
                  placeholder="Ingredient"
                  value={r.name}
                  aria-invalid={!!error && !badAmount(r)}
                  onChange={(e) => setRow(r.id, { name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                    e.preventDefault()
                    addRow()
                  }}
                />
                <button type="button" className="icon-btn" aria-label={`Remove ${r.name || 'ingredient'}`} onClick={() => set({ rows: form.rows.filter((x) => x !== r) })}>
                  <X />
                </button>
              </div>
              {error && <small className="error">{error}</small>}
              {r.review && (
                <div className="review">
                  <small className="warn">{r.amount.trim() ? 'Hard to read' : 'No amount found'}</small>
                  <button type="button" className="btn btn-text btn-small" onClick={() => setRow(r.id, { review: false })}>
                    <Check /> Looks right
                  </button>
                </div>
              )}
            </div>
          )
        })}
        <div className="row-actions">
          <button type="button" className="btn btn-small" onClick={addRow}>
            <Plus /> Add ingredient
          </button>
          <button type="button" className="btn btn-small" onClick={() => setPasting(true)}>
            <ClipboardList /> Paste a list
          </button>
        </div>
      </fieldset>

      <fieldset>
        <legend>Method</legend>
        {form.steps.map((s, i) => (
          <div className="step-row" key={s.id}>
            <span aria-hidden="true">{i + 1}</span>
            <textarea
              aria-label={`Step ${i + 1}`}
              rows={2}
              value={s.text}
              autoFocus={focusId === s.id}
              onChange={(e) => set({ steps: form.steps.map((x) => (x === s ? { ...s, text: e.target.value } : x)) })}
            />
            <button type="button" className="icon-btn" aria-label={`Remove step ${i + 1}`} onClick={() => set({ steps: form.steps.filter((x) => x !== s) })}>
              <X />
            </button>
          </div>
        ))}
        <div className="row-actions">
          <button type="button" className="btn btn-small" onClick={addStep}>
            <Plus /> Add step
          </button>
        </div>
      </fieldset>

      <label className="field">
        <span>Tags</span>
        <input value={form.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="Dinner, Quick" />
      </label>
      {suggestions.length > 0 && (
        <div className="chips">
          {suggestions.map((t) => (
            <button type="button" className="chip" key={t} onClick={() => set({ tags: [...tagList, t].join(', ') })}>
              + {t}
            </button>
          ))}
        </div>
      )}

      {pasting && (
        <PasteIngredients
          onClose={() => setPasting(false)}
          onAdd={(list) => {
            setForm((f) => ({ ...f, rows: [...f.rows.filter((r) => !isBlank(r)), ...list.map((i) => toRow(i))] }))
            setPasting(false)
          }}
        />
      )}
    </form>
  )
}

function PasteIngredients({ onClose, onAdd }: { onClose: () => void; onAdd: (list: Ingredient[]) => void }) {
  const [text, setText] = useState('')
  const parsed = parseIngredientLines(text)
  return (
    <Sheet title="Paste ingredients" onClose={onClose}>
      <div className="sheet-body stack">
        <label className="field">
          <span>One ingredient per line</span>
          <textarea rows={8} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={'2 cups flour\n1 tsp salt\n3 eggs'} />
        </label>
        <button type="button" className="btn btn-primary btn-block" disabled={!parsed.length} onClick={() => onAdd(parsed)}>
          {parsed.length ? `Add ${parsed.length} ingredient${parsed.length === 1 ? '' : 's'}` : 'Add ingredients'}
        </button>
      </div>
    </Sheet>
  )
}
