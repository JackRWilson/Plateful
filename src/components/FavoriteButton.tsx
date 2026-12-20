import { Star } from 'lucide-react'
import { toggleFavorite } from '../db/meals'
import type { Meal } from '../db/types'
import { attempt } from './feedback'

export function FavoriteButton({ meal }: { meal: Meal }) {
  return (
    <button type="button" className="icon-btn favorite" aria-label={`Favorite ${meal.name}`} aria-pressed={meal.favorite} onClick={() => attempt(() => toggleFavorite(meal))}>
      <Star />
    </button>
  )
}
