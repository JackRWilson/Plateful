import { Camera, Image, Link2, PencilLine } from 'lucide-react'
import { useEffect } from 'react'
import { toast } from '../../components/feedback'
import { Sheet } from '../../components/Sheet'
import { emptyDraft } from '../../db/meals'
import type { Slot } from '../../db/types'
import { dayName } from '../../lib/dates'
import { resizeImage } from '../../lib/image'
import { navigate } from '../../lib/router'
import { setPendingDraft, setPendingSlot } from './mealUtils'

interface Props {
  /** Day to put the new meal on once it is saved. */
  date?: string
  /** And the part of that day, when days are split. */
  slot?: Slot
  onClose: () => void
}

/** The ways to add a meal to the library. */
export function AddMealSheet({ date, slot, onClose }: Props) {
  useEffect(() => setPendingSlot(slot), [slot])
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
          <strong>Type it in</strong>
        </a>
        <a className="option" href={`#/import/link${day}`}>
          <Link2 />
          <strong>From a website</strong>
        </a>
        <a className="option" href={`#/import/photo${day}`}>
          <Camera />
          <strong>Scan a photo or screenshot</strong>
        </a>
        <label className="option">
          <Image />
          <strong>Start with a meal photo</strong>
          <input type="file" accept="image/*" className="visually-hidden" onChange={(e) => startFromPhoto(e.target.files?.[0])} />
        </label>
      </div>
    </Sheet>
  )
}
