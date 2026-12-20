import { Camera, Image, Link2, PencilLine, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from '../../components/feedback'
import { FavoriteButton } from '../../components/FavoriteButton'
import { MealPhoto } from '../../components/MealPhoto'
import { Sheet } from '../../components/Sheet'
import { emptyDraft } from '../../db/meals'
import { useData } from '../../lib/data'
import { useSessionState } from '../../lib/hooks'
import { resizeImage } from '../../lib/image'
import { navigate } from '../../lib/router'
import { MealFilters } from './MealFilters'
import { filterMeals, mealSummary, setPendingDraft } from './mealUtils'

export function MealsPage() {
  const { meals } = useData()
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
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <Plus /> Add
            </button>
          </MealFilters>
          {shown.length === 0 && <p className="muted pad">No meals match. Try another word or clear the tag.</p>}
          <ul className="meal-grid">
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

function AddMealSheet({ onClose }: { onClose: () => void }) {
  async function startFromPhoto(file: File | undefined) {
    if (!file) return
    try {
      setPendingDraft({ ...emptyDraft(), photo: await resizeImage(file) })
      navigate('/meals/new')
    } catch (e) {
      onClose()
      toast((e as Error).message)
    }
  }
  return (
    <Sheet title="Add a meal" onClose={onClose}>
      <div className="option-list">
        <a className="option" href="#/meals/new">
          <PencilLine />
          <span>
            <strong>Type it in</strong>
            <span>Start with a blank recipe</span>
          </span>
        </a>
        <a className="option" href="#/import/link">
          <Link2 />
          <span>
            <strong>From a website</strong>
            <span>Use a link or copied recipe text</span>
          </span>
        </a>
        <a className="option" href="#/import/photo">
          <Camera />
          <span>
            <strong>From a recipe photo</strong>
            <span>Read the text in a cookbook page or card</span>
          </span>
        </a>
        <label className="option">
          <Image />
          <span>
            <strong>From a photo of the meal</strong>
            <span>Add the recipe now or later</span>
          </span>
          <input type="file" accept="image/*" className="visually-hidden" onChange={(e) => startFromPhoto(e.target.files?.[0])} />
        </label>
      </div>
    </Sheet>
  )
}
