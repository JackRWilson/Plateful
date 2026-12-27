import { uid } from '../lib/uid'
import { db } from './db'
import type { Meal, Slot } from './types'

/** Everything the editor can change. `photo` is undefined when it was left alone. */
export interface MealDraft extends Omit<Meal, 'id' | 'photoId' | 'favorite' | 'createdAt' | 'updatedAt'> {
  photo?: Blob | null
  /** Ids of ingredients the photo reader was unsure about. For the editor only, never saved. */
  review?: string[]
}

export const emptyDraft = (): MealDraft => ({
  name: '',
  ingredients: [],
  steps: [],
  prepMinutes: null,
  cookMinutes: null,
  servings: null,
  tags: [],
  sourceUrl: null,
})

/** Creates a meal, or updates it when `id` is given. Photo and meal change together or not at all. */
export async function saveMeal(draft: MealDraft, id?: string): Promise<string> {
  const { photo, review: _, ...fields } = draft
  return db.transaction('rw', db.meals, db.photos, async () => {
    const existing = id ? await db.meals.get(id) : undefined
    let photoId = existing?.photoId ?? null
    if (photo !== undefined) {
      if (photoId) await db.photos.delete(photoId)
      photoId = photo ? uid() : null
      if (photo && photoId) await db.photos.add({ id: photoId, blob: photo })
    }
    const now = Date.now()
    const meal: Meal = { ...fields, id: existing?.id ?? id ?? uid(), photoId, favorite: existing?.favorite ?? false, createdAt: existing?.createdAt ?? now, updatedAt: now }
    await db.meals.put(meal)
    return meal.id
  })
}

export async function duplicateMeal(id: string): Promise<string> {
  return db.transaction('rw', db.meals, db.photos, async () => {
    const meal = await db.meals.get(id)
    if (!meal) throw new Error('That meal no longer exists.')
    const photo = meal.photoId ? await db.photos.get(meal.photoId) : undefined
    const photoId = photo ? uid() : null
    if (photo && photoId) await db.photos.add({ id: photoId, blob: photo.blob })
    const now = Date.now()
    const copy: Meal = { ...meal, id: uid(), name: `${meal.name} (copy)`, photoId, favorite: false, createdAt: now, updatedAt: now }
    await db.meals.add(copy)
    return copy.id
  })
}

/** Deletes meals with their photos and every plan entry that points at them. */
export async function deleteMeals(ids: string[]): Promise<void> {
  await db.transaction('rw', db.meals, db.photos, db.plan, async () => {
    const meals = (await db.meals.bulkGet(ids)).filter((m) => m !== undefined)
    await db.photos.bulkDelete(meals.flatMap((m) => m.photoId ?? []))
    await db.plan.where('mealId').anyOf(ids).delete()
    await db.meals.bulkDelete(ids)
  })
}

export async function toggleFavorite(meal: Meal): Promise<void> {
  await db.meals.update(meal.id, { favorite: !meal.favorite })
}

/** Plans a meal for a day. A meal appears at most once per day: planning it again only moves it to the given slot. */
export async function addToPlan(date: string, mealId: string, slot?: Slot): Promise<void> {
  await db.transaction('rw', db.plan, async () => {
    if (await db.plan.where({ date }).filter((e) => e.mealId === mealId).count()) {
      if (slot) await setSlot(date, mealId, slot)
      return
    }
    await db.plan.add({ id: uid(), date, mealId, ...(slot && { slot }), createdAt: Date.now() })
  })
}

/** Moves a planned meal to another day, or part of a day. Without a slot it keeps its own. A meal already on that day stays there once. */
export async function moveInPlan(id: string, date: string, slot?: Slot): Promise<void> {
  await db.transaction('rw', db.plan, async () => {
    const entry = await db.plan.get(id)
    if (!entry) return
    const there = await db.plan.where({ date }).filter((e) => e.mealId === entry.mealId && e.id !== id).first()
    if (there) {
      await db.plan.delete(id)
      await setSlot(date, entry.mealId, slot ?? there.slot ?? entry.slot)
    } else await db.plan.put({ ...entry, date, ...(slot && { slot }) })
  })
}

/** Sorts a planned meal into a part of its day, or back out of one. */
export async function setSlot(date: string, mealId: string, slot: Slot | undefined): Promise<void> {
  await db.plan.where({ date }).filter((e) => e.mealId === mealId).modify((e) => {
    if (slot) e.slot = slot
    else delete e.slot
  })
}

export async function removeFromPlan(date: string, mealId: string): Promise<void> {
  await db.plan.where({ date }).filter((e) => e.mealId === mealId).delete()
}
