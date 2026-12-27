import type { MealDraft } from '../../db/meals'
import type { Meal, Slot } from '../../db/types'

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(' ')
}

export const totalMinutes = (m: Pick<Meal, 'prepMinutes' | 'cookMinutes'>) => (m.prepMinutes ?? 0) + (m.cookMinutes ?? 0)

/** One-line description for lists. */
export function mealSummary(m: Meal): string {
  const time = totalMinutes(m)
  const count = m.ingredients.length
  return [time && formatMinutes(time), count > 0 && `${count} ingredient${count === 1 ? '' : 's'}`].filter(Boolean).join(' · ')
}

/** Every word must appear in the name, a tag, or an ingredient. */
export function filterMeals(meals: Meal[], query: string, tag: string | null = null): Meal[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return meals.filter((m) => {
    if (tag && !m.tags.includes(tag)) return false
    const text = [m.name, ...m.tags, ...m.ingredients.map((i) => i.name)].join(' ').toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

export function allTags(meals: Meal[]): string[] {
  const counts = new Map<string, number>()
  for (const t of meals.flatMap((m) => m.tags)) counts.set(t, (counts.get(t) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
}

// Hands an imported recipe to the editor without writing it to the library first.
interface PendingDraft {
  draft: MealDraft
  /** Photos the recipe was read from, shown beside the form for checking. */
  scans: Blob[]
}
let pending: PendingDraft | null = null
export const setPendingDraft = (draft: MealDraft | null, scans: Blob[] = []) => {
  pending = draft && { draft, scans }
}
/** The part of the day the new meal was started from. Kept like the draft, so it lasts through an import. */
let pendingSlot: Slot | undefined
export const setPendingSlot = (slot: Slot | undefined) => {
  pendingSlot = slot
}
export const peekPendingSlot = () => pendingSlot

export const peekPendingDraft = () => pending
