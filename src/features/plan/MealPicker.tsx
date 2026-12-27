import { Check, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { attempt } from '../../components/feedback'
import { FavoriteButton } from '../../components/FavoriteButton'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { addToPlan, emptyDraft, removeFromPlan, saveMeal, setSlot } from '../../db/meals'
import type { PlanEntry, Slot } from '../../db/types'
import { useData } from '../../lib/data'
import { dayName, dayNumber } from '../../lib/dates'
import { nextSlot, SLOTS, UNSORTED, useMealSlots } from '../../lib/slots'
import { AddMealSheet } from '../meals/AddMealSheet'
import { filterMeals } from '../meals/mealUtils'

interface Props {
  date: string
  planned: PlanEntry[]
  onClose: () => void
}

/**
 * Pop-up for choosing a day's meals. Tapping a meal puts it on that day, or takes it off again.
 * When days are split, it goes to the part chosen at the top, and each planned meal can be moved to another.
 */
export function MealPicker({ date, planned, onClose }: Props) {
  const { meals } = useData()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<'all' | 'favorites'>('all')

  const [adding, setAdding] = useState(false)

  const split = useMealSlots()
  const [chosen, setChosen] = useState<Slot>(() => nextSlot(planned))
  const slot = split ? chosen : undefined
  const byMeal = new Map(planned.map((e) => [e.mealId, e]))
  // Sorting starts from what is already planned, so that is on top. Only as of opening: rows must not jump when tapped.
  const [first] = useState(() => new Set(byMeal.keys()))

  const matches = filterMeals(tab === 'all' ? meals : meals.filter((m) => m.favorite), query)
  const shown = split ? [...matches].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id))) : matches
  const name = query.trim()
  const canCreate = name !== '' && !meals.some((m) => m.name.toLowerCase() === name.toLowerCase())
  const create = () =>
    attempt(async () => {
      await addToPlan(date, await saveMeal({ ...emptyDraft(), name }), slot)
      // Leave the box alone if the user is already typing the next one.
      setQuery((q) => (q.trim() === name ? '' : q))
      setTab('all')
    })

  const emptyMessage =
    meals.length === 0
      ? 'No meals yet'
      : tab === 'favorites' && !name
        ? 'Star a meal to see it here'
        : 'No matches'

  if (adding) return <AddMealSheet date={date} slot={slot} onClose={() => setAdding(false)} />

  return (
    <Sheet title={`${dayName(date)} ${dayNumber(date)}`} onClose={onClose} className="picker">
      {split && <Segmented label="Add to" value={chosen} options={SLOTS} onChange={setChosen} />}
      <label className="search">
        <Search aria-hidden="true" />
        <input
          type="search"
          placeholder={meals.length ? 'Search meals' : 'Type a meal name'}
          aria-label="Search meals"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <Segmented
        label="Show"
        value={tab}
        options={[
          ['all', 'All meals'],
          ['favorites', 'Favorites'],
        ]}
        onChange={setTab}
      />
      <ul className="picker-list">
        {shown.map((m) => {
          const entry = byMeal.get(m.id)
          const on = entry !== undefined
          return (
            <li key={m.id}>
              <button
                type="button"
                className="picker-meal"
                aria-pressed={on}
                onClick={() => attempt(() => (on ? removeFromPlan(date, m.id) : addToPlan(date, m.id, slot)))}
              >
                <span className="box" aria-hidden="true">
                  <Check />
                </span>
                {m.name}
              </button>
              {split && entry && (
                <select
                  className="picker-slot"
                  aria-label={`${m.name} is for`}
                  value={entry.slot ?? ''}
                  onChange={(e) => attempt(() => setSlot(date, m.id, (e.target.value || undefined) as Slot | undefined))}
                >
                  {SLOTS.map(([value, text]) => (
                    <option key={value} value={value}>{text}</option>
                  ))}
                  <option value="">{UNSORTED}</option>
                </select>
              )}
              <FavoriteButton meal={m} />
            </li>
          )
        })}
        {shown.length === 0 && !(canCreate && meals.length === 0) && <li className="muted pad">{emptyMessage}</li>}
        {canCreate && (
          <li>
            <button type="button" className="picker-meal create" onClick={create}>
              <Plus /> Create “{name}”
            </button>
          </li>
        )}
      </ul>
      <div className="picker-foot">
        <button type="button" className="btn btn-block" onClick={() => setAdding(true)}>
          <Plus /> Add recipe
        </button>
      </div>
    </Sheet>
  )
}
