import type { Meal } from '../db/types'
import { usePhotoUrl } from '../lib/hooks'

/** Small round thumbnail, styled as an enamel plate. Empty plate when there is no photo. */
export function Plate({ meal, size = 44 }: { meal: Pick<Meal, 'photoId'>; size?: number }) {
  const url = usePhotoUrl(meal.photoId)
  return (
    <span className="plate" style={{ width: size, height: size }} aria-hidden="true">
      {url && <img src={url} alt="" />}
    </span>
  )
}

export function MealPhoto({ meal }: { meal: Pick<Meal, 'photoId'> }) {
  const url = usePhotoUrl(meal.photoId)
  return (
    <div className="photo" aria-hidden="true">
      {url ? <img src={url} alt="" /> : <span className="plate plate-empty" />}
    </div>
  )
}
