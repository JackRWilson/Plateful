import Dexie, { type EntityTable, type Table } from 'dexie'
import type { CategoryOverride, GroceryCheck, ManualItem, Meal, Photo, PlanEntry } from './types'

export class PlatefulDB extends Dexie {
  meals!: EntityTable<Meal, 'id'>
  photos!: EntityTable<Photo, 'id'>
  plan!: EntityTable<PlanEntry, 'id'>
  checks!: Table<GroceryCheck, [string, string]>
  manual!: EntityTable<ManualItem, 'id'>
  categories!: EntityTable<CategoryOverride, 'nameKey'>

  constructor() {
    super('plateful')
    // Never edit a released version. Add version(2) with an upgrade instead.
    this.version(1).stores({
      meals: 'id, name, updatedAt',
      photos: 'id',
      plan: 'id, date, mealId',
      checks: '[weekStart+itemKey], weekStart',
      manual: 'id, weekStart',
      categories: 'nameKey',
      meta: 'key',
    })
    // Version 1 shipped example meals and filed plans under breakfast, lunch and dinner.
    this.version(2)
      .stores({ meta: null })
      .upgrade(async (tx) => {
        const meals = await tx.table('meals').toArray()
        const samples = meals.filter((m) => m.sample === true)
        const sampleIds = new Set(samples.map((m) => m.id))
        await tx.table('photos').bulkDelete(samples.flatMap((m) => m.photoId ?? []))
        await tx.table('meals').bulkDelete([...sampleIds])
        await tx.table('meals').toCollection().modify((m) => {
          m.favorite = false
        })
        const planned = new Set<string>()
        for (const entry of await tx.table('plan').toArray()) {
          const day = `${entry.date}|${entry.mealId}`
          if (sampleIds.has(entry.mealId) || planned.has(day)) await tx.table('plan').delete(entry.id)
          planned.add(day)
        }
        await tx.table('plan').toCollection().modify((e) => {
          delete e.slot
        })
      })
  }
}

export const db = new PlatefulDB()
