export interface Ingredient {
  id: string
  /** null means "no amount given", e.g. salt to taste. */
  quantity: number | null
  /** A unit id from lib/units, or '' for plain counts. */
  unit: string
  name: string
}

export interface Meal {
  id: string
  name: string
  photoId: string | null
  ingredients: Ingredient[]
  steps: string[]
  prepMinutes: number | null
  cookMinutes: number | null
  servings: number | null
  tags: string[]
  sourceUrl: string | null
  /** Favorites are listed first everywhere. */
  favorite: boolean
  createdAt: number
  updatedAt: number
}

export interface Photo {
  id: string
  blob: Blob
}

export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export interface PlanEntry {
  id: string
  /** Local calendar date, YYYY-MM-DD. */
  date: string
  mealId: string
  /** Kept while the day isn't split into meals, so turning that back on finds everything where it was. */
  slot?: Slot
  createdAt: number
}

/** Records that a generated grocery item was ticked off for a given week. */
export interface GroceryCheck {
  weekStart: string
  itemKey: string
  /** Amount needed when ticked. If the plan later needs more, the tick lapses. */
  amount: number
}

/** A hand-added item. It carries over to later weeks until it is bought. */
export interface ManualItem {
  id: string
  name: string
  quantity: number | null
  unit: string
  weekStart: string
  checkedWeek: string | null
  createdAt: number
}

/** The user's choice of aisle for an ingredient, overriding the guess. */
export interface CategoryOverride {
  nameKey: string
  category: string
}
