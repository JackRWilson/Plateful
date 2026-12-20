import { LayoutGrid, List, Plus } from 'lucide-react'
import { useState } from 'react'
import { FavoriteButton } from '../../components/FavoriteButton'
import { MealPhoto } from '../../components/MealPhoto'
import { useData } from '../../lib/data'
import { useSessionState } from '../../lib/hooks'
import { updateSettings, useSettings } from '../../lib/settings'
import { AddMealSheet } from './AddMealSheet'
import { MealFilters } from './MealFilters'
import { filterMeals, mealSummary } from './mealUtils'

export function MealsPage() {
  const { meals } = useData()
  const { mealsView } = useSettings()
  const other = mealsView === 'grid' ? 'list' : 'grid'
  const [query, setQuery] = useSessionState('meals.query', '')
  const [tag, setTag] = useSessionState<string | null>('meals.tag', null)
  const [adding, setAdding] = useState(false)
  // A remembered tag may have vanished along with the last meal that used it.
  const activeTag = meals.some((m) => tag && m.tags.includes(tag)) ? tag : null
  const shown = filterMeals(meals, query, activeTag)

  return (
    <div className="page page-wide">
      <h1 className="visually-hidden">Meals</h1>

      {meals.length === 0 ? (
        <div className="empty">
          <span className="plate-empty" />
          <h2>Your library is empty</h2>
          <p>Save a meal you already cook. Once it’s here, you can plan it and shop for it.</p>
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            Add your first meal
          </button>
        </div>
      ) : (
        <>
          <MealFilters meals={meals} query={query} onQuery={setQuery} tag={activeTag} onTag={setTag}>
            <button type="button" className="btn view-toggle" aria-label={`Show as ${other}`} title={`Show as ${other}`} onClick={() => updateSettings({ mealsView: other })}>
              {other === 'list' ? <List /> : <LayoutGrid />}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <Plus /> Add
            </button>
          </MealFilters>
          {shown.length === 0 && <p className="muted pad">No meals match. Try another word or clear the tag.</p>}
          <ul className={`meal-${mealsView}`}>
            {shown.map((m) => (
              <li key={m.id}>
                <a className="meal-card" href={`#/meals/${m.id}`}>
                  <MealPhoto meal={m} />
                  <span className="meal-card-text">
                    <strong>{m.name}</strong>
                    <span>{mealSummary(m)}</span>
                  </span>
                </a>
                <FavoriteButton meal={m} />
              </li>
            ))}
          </ul>
        </>
      )}
      {adding && <AddMealSheet onClose={() => setAdding(false)} />}
    </div>
  )
}
