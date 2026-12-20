import type { Meal } from '../db/types'
import { usePhotoUrl } from '../lib/hooks'

export function MealPhoto({ meal }: { meal: Pick<Meal, 'photoId'> }) {
  const url = usePhotoUrl(meal.photoId)
  return (
    <div className="photo" aria-hidden="true">
      {url ? <img src={url} alt="" /> : <span className="plate-empty" />}
    </div>
  )
}
