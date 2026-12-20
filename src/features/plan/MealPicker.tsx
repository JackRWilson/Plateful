import { Check, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { attempt } from '../../components/feedback'
import { FavoriteButton } from '../../components/FavoriteButton'
import { Segmented } from '../../components/Segmented'
import { Sheet } from '../../components/Sheet'
import { addToPlan, emptyDraft, removeFromPlan, saveMeal } from '../../db/meals'
import { useData } from '../../lib/data'
import { dayName, dayNumber } from '../../lib/dates'
import { AddMealSheet } from '../meals/AddMealSheet'
import { filterMeals } from '../meals/mealUtils'

interface Props {
  date: string
  planned: Set<string>
  onClose: () => void
}

/** Pop-up for choosing a day's meals. Tapping a meal puts it on that day, or takes it off again. */
export function MealPicker({ date, planned, onClose }: Props) {
  const { meals } = useData()
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<'all' | 'favorites'>('all')

  const [adding, setAdding] = useState(false)

  const shown = filterMeals(tab === 'all' ? meals : meals.filter((m) => m.favorite), query)
  const name = query.trim()
  const canCreate = name !== '' && !meals.some((m) => m.name.toLowerCase() === name.toLowerCase())
  const create = () =>
    attempt(async () => {
      await addToPlan(date, await saveMeal({ ...emptyDraft(), name }))
      // Leave the box alone if the user is already typing the next one.
      setQuery((q) => (q.trim() === name ? '' : q))
      setTab('all')
    })

  const emptyMessage =
    meals.length === 0
      ? 'No meals saved yet. Add a recipe below, or type a name above to save just that for now.'
      : tab === 'favorites' && !name
        ? 'No favorites yet. Tap the star beside a meal to keep it here.'
        : 'No meals match.'

  if (adding) return <AddMealSheet date={date} onClose={() => setAdding(false)} />

  return (
    <Sheet title={`${dayName(date)} ${dayNumber(date)}`} onClose={onClose} className="picker">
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
          const on = planned.has(m.id)
          return (
            <li key={m.id}>
              <button
                type="button"
                className="picker-meal"
                aria-pressed={on}
                onClick={() => attempt(() => (on ? removeFromPlan(date, m.id) : addToPlan(date, m.id)))}
              >
                <span className="box" aria-hidden="true">
                  <Check />
                </span>
                {m.name}
              </button>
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
