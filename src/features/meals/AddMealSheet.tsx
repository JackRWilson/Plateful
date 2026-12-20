import { Camera, Image, Link2, PencilLine } from 'lucide-react'
import { toast } from '../../components/feedback'
import { Sheet } from '../../components/Sheet'
import { emptyDraft } from '../../db/meals'
import { dayName } from '../../lib/dates'
import { resizeImage } from '../../lib/image'
import { navigate } from '../../lib/router'
import { setPendingDraft } from './mealUtils'

interface Props {
  /** Day to put the new meal on once it is saved. */
  date?: string
  onClose: () => void
}

/** The ways to add a meal to the library. */
export function AddMealSheet({ date, onClose }: Props) {
  const day = date ? `/${date}` : ''

  async function startFromPhoto(file: File | undefined) {
    if (!file) return
    try {
      setPendingDraft({ ...emptyDraft(), photo: await resizeImage(file) })
      navigate(`/meals/new${day}`)
    } catch (e) {
      onClose()
      toast((e as Error).message)
    }
  }
  return (
    <Sheet title={date ? `New recipe for ${dayName(date)}` : 'Add a meal'} onClose={onClose}>
      <div className="option-list">
        <a className="option" href={`#/meals/new${day}`}>
          <PencilLine />
          <span>
            <strong>Type it in</strong>
            <span>Start with a blank recipe</span>
          </span>
        </a>
        <a className="option" href={`#/import/link${day}`}>
          <Link2 />
          <span>
            <strong>From a website</strong>
            <span>Use a link or copied recipe text</span>
          </span>
        </a>
        <a className="option" href={`#/import/photo${day}`}>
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
