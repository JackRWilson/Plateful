import Dexie, { type EntityTable, type Table } from 'dexie'
import type { CategoryOverride, GroceryCheck, ManualItem, Meal, Photo, PlanEntry } from './types'

export class PlatefulDB extends Dexie {
  meals!: EntityTable<Meal, 'id'>
  photos!: EntityTable<Photo, 'id'>
  plan!: EntityTable<PlanEntry, 'id'>
  checks!: Table<GroceryCheck, [string, string]>
  manual!: EntityTable<ManualItem, 'id'>
  categories!: EntityTable<CategoryOverride, 'nameKey'>
  meta!: Table<{ key: string; value: unknown }, string>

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
  }
}

export const db = new PlatefulDB()
