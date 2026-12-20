import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Plate } from '../../components/MealPhoto'
import { Sheet } from '../../components/Sheet'
import type { Meal } from '../../db/types'
import { useData } from '../../lib/data'
import { MealFilters } from '../meals/MealFilters'
import { filterMeals, mealSummary } from '../meals/mealUtils'

export function MealPicker({ title, onPick, onClose }: { title: string; onPick: (meal: Meal) => void; onClose: () => void }) {
  const { meals } = useData()
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const shown = filterMeals(meals, query, tag)

  return (
    <Sheet title={title} onClose={onClose} tall>
      {meals.length > 0 && <MealFilters meals={meals} query={query} onQuery={setQuery} tag={tag} onTag={setTag} />}
      <ul className="picker-list">
        {shown.map((m) => (
          <li key={m.id}>
            <button type="button" className="meal-row" onClick={() => onPick(m)}>
              <Plate meal={m} size={52} />
              <span>
                <strong>{m.name}</strong>
                <span>{mealSummary(m)}</span>
              </span>
            </button>
          </li>
        ))}
        {shown.length === 0 && <li className="muted pad">{meals.length ? 'No meals match.' : 'Your library is empty. Add a meal first.'}</li>}
        <li>
          <a className="btn btn-block" href="#/meals/new">
            <Plus /> Create a new meal
          </a>
        </li>
      </ul>
    </Sheet>
  )
}
