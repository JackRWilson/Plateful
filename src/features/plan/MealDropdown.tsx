import { Check, Plus, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { attempt } from '../../components/feedback'
import { FavoriteButton } from '../../components/FavoriteButton'
import { addToPlan, emptyDraft, removeFromPlan, saveMeal } from '../../db/meals'
import { useData } from '../../lib/data'
import { dayName } from '../../lib/dates'
import { filterMeals } from '../meals/mealUtils'

/** Opens under a day. Tapping a meal puts it on that day, or takes it off again. */
export function MealDropdown({ date, planned }: { date: string; planned: Set<string> }) {
  const { meals } = useData()
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  const shown = filterMeals(meals, query)
  const name = query.trim()
  const canCreate = name !== '' && !meals.some((m) => m.name.toLowerCase() === name.toLowerCase())
  const create = () =>
    attempt(async () => {
      await addToPlan(date, await saveMeal({ ...emptyDraft(), name }))
      setQuery('')
    })

  return (
    <div className="dropdown" ref={ref}>
      <label className="search">
        <Search aria-hidden="true" />
        <input
          type="search"
          placeholder={meals.length ? 'Search meals' : 'Type a meal name'}
          aria-label={`Search meals for ${dayName(date)}`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <ul className="dropdown-list">
        {shown.map((m) => {
          const on = planned.has(m.id)
          return (
            <li key={m.id}>
              <button
                type="button"
                className="dropdown-meal"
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
        {canCreate && (
          <li>
            <button type="button" className="dropdown-meal create" onClick={create}>
              <Plus /> Create “{name}”
            </button>
          </li>
        )}
      </ul>
      {meals.length === 0 && !name && <p className="muted">No meals saved yet. Type a name to create one here, then add its recipe whenever you like.</p>}
    </div>
  )
}
