import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Ellipsis, Plus } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { attempt, toast } from '../../components/feedback'
import { PageHead } from '../../components/PageHead'
import { Sheet } from '../../components/Sheet'
import { WeekNav } from '../../components/WeekNav'
import { db } from '../../db/db'
import { addManualItem, toggleItem, uncheckAll } from '../../db/groceries'
import { CATEGORIES } from '../../lib/categories'
import { useData } from '../../lib/data'
import { addDays, shortDay } from '../../lib/dates'
import { buildGroceryList, type GroceryItem } from '../../lib/grocery'
import { useWeek } from '../../lib/hooks'
import { updateSettings, useSettings } from '../../lib/settings'

export function GroceriesPage() {
  const { mealMap } = useData()
  const { weekStart } = useWeek()
  const { hideChecked } = useSettings()
  const [detailKey, setDetailKey] = useState<string | null>(null)

  const stored = useLiveQuery(async () => {
    const [entries, checks, manual, overrides] = await Promise.all([
      db.plan.where('date').between(weekStart, addDays(weekStart, 6), true, true).sortBy('date'),
      db.checks.where('weekStart').equals(weekStart).toArray(),
      db.manual.toArray(),
      db.categories.toArray(),
    ])
    return { entries, checks, manual, overrides, weekStart }
  }, [weekStart])
  const items = useMemo(() => (stored ? buildGroceryList({ ...stored, meals: mealMap }) : null), [stored, mealMap])

  const done = items?.filter((i) => i.checked).length ?? 0
  const shown = items?.filter((i) => !(hideChecked && i.checked)) ?? []
  const detail = items?.find((i) => i.key === detailKey)

  return (
    <div className="page groceries">
      <PageHead title="Groceries" />
      <WeekNav />

      {items && items.length > 0 && (
        <div className="progress-bar">
          <progress value={done} max={items.length} aria-label="Items picked up" />
          <div>
            <span>
              {done} of {items.length} picked up
            </span>
            {done > 0 && (
              <>
                <button type="button" className="btn btn-text btn-small" onClick={() => updateSettings({ hideChecked: !hideChecked })}>
                  {hideChecked ? 'Show all' : 'Hide picked up'}
                </button>
                <button type="button" className="btn btn-text btn-small" onClick={() => attempt(() => uncheckAll(items, weekStart))}>
                  Uncheck all
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {items?.length === 0 && (
        <div className="empty">
          <span className="plate plate-empty" />
          <h2>Nothing to buy yet</h2>
          <p>Plan a few meals and their ingredients will appear here. You can also add your own items below.</p>
          <a className="btn btn-primary" href="#/plan">
            Plan this week
          </a>
        </div>
      )}
      {items && items.length > 0 && shown.length === 0 && <p className="muted pad">That’s everything on the list.</p>}

      {CATEGORIES.map((category) => {
        const group = shown.filter((i) => i.category === category)
        if (!group.length) return null
        return (
          <section key={category} className="aisle">
            <h2>{category}</h2>
            <ul className="card">
              {group.map((item) => (
                <li key={item.key} className={item.checked ? 'grocery checked' : 'grocery'}>
                  <label>
                    <input type="checkbox" checked={item.checked} onChange={() => attempt(() => toggleItem(item, weekStart))} />
                    <span className="box" aria-hidden="true">
                      <Check />
                    </span>
                    <span className="grocery-name">
                      {item.name}
                      {item.increased && <small>Your plan now needs more than you picked up</small>}
                    </span>
                    <span className="amount">{item.amount}</span>
                  </label>
                  <button type="button" className="icon-btn" aria-label={`Details for ${item.name}`} onClick={() => setDetailKey(item.key)}>
                    <Ellipsis />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}

      <AddItem weekStart={weekStart} />
      {detail && <ItemSheet item={detail} onClose={() => setDetailKey(null)} />}
    </div>
  )
}

function AddItem({ weekStart }: { weekStart: string }) {
  const [text, setText] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    if (await attempt(() => addManualItem(text, weekStart))) {
      toast(`Added ${text.trim()}`)
      setText('')
    }
  }
  return (
    <form className="add-item" onSubmit={submit}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add an item, like 2 lbs apples" aria-label="Add an item" enterKeyHint="done" />
      <button type="submit" className="btn btn-primary" aria-label="Add item">
        <Plus />
      </button>
    </form>
  )
}

function ItemSheet({ item, onClose }: { item: GroceryItem; onClose: () => void }) {
  const { manual } = item
  const remove = async () => {
    onClose()
    if (manual && (await attempt(() => db.manual.delete(manual.id)))) {
      toast(`${manual.name} removed`, { label: 'Undo', run: () => void attempt(() => db.manual.put(manual)) })
    }
  }
  return (
    <Sheet title={item.name} onClose={onClose}>
      <div className="sheet-body stack">
        {item.amount && <p className="big-amount">{item.amount}</p>}
        {item.sources.length > 0 && (
          <ul className="sources">
            {item.sources.map((s, i) => (
              <li key={i}>
                <a href={`#/meals/${s.mealId}`}>{s.mealName}</a>
                <span>{shortDay(s.date)}</span>
                <span className="amount">{s.amount}</span>
              </li>
            ))}
          </ul>
        )}
        {manual && <p className="muted">You added this. It stays on your list each week until you check it off.</p>}
        <label className="field">
          <span>Aisle</span>
          <select value={item.category} onChange={(e) => attempt(() => db.categories.put({ nameKey: item.nameKey, category: e.target.value }))}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {manual && (
          <button type="button" className="btn btn-quiet-danger btn-block" onClick={remove}>
            Remove from list
          </button>
        )}
      </div>
    </Sheet>
  )
}
