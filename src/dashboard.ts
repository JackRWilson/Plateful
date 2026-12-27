import { liveQuery } from 'dexie'
import { db } from './db/db'
import type { CategoryOverride, GroceryCheck, ManualItem, Meal, PlanEntry, Slot } from './db/types'
import { addDays } from './lib/dates'
import { buildGroceryList } from './lib/grocery'
import { loadPhoto } from './lib/hooks'
import { getSettings, onSettings, updateSettings } from './lib/settings'
import { bySlot } from './lib/slots'
import { changeWeekStart } from './lib/weekStart'
import { getSyncState, onSyncState, syncNow } from './sync/sync'

/** What the Life Dashboard uses when Plateful runs inside it. Nothing here is used by Plateful itself. */
let meals = new Map<string, Meal>()
let plan = new Map<string, PlanEntry[]>()
let lists: { checks: GroceryCheck[]; manual: ManualItem[]; overrides: CategoryOverride[] } = { checks: [], manual: [], overrides: [] }
let loaded = false
const watchers = new Set<() => void>()
const tell = () => watchers.forEach((fn) => fn())

export const PlatefulApp = {
  sync: getSyncState,
  check: () => void syncNow(),
  isLoaded: () => loaded,
  hasMeals: () => meals.size > 0,
  weekStart: () => getSettings().weekStartsOn,
  setWeekStart: changeWeekStart,
  onChange: (fn: () => void) => void watchers.add(fn),
  /** Whether days are split into breakfast, lunch, dinner and snack. */
  mealSlots: () => getSettings().mealSlots,
  setMealSlots: (mealSlots: boolean) => updateSettings({ mealSlots }),
  /** The meals planned for a day, in the order they were added. Split days go from breakfast to snack, unsorted meals last. */
  on(date: string) {
    const split = getSettings().mealSlots
    const entries = plan.get(date) ?? []
    return (split ? bySlot(entries).flatMap((g) => g.entries) : entries).flatMap((e) => {
      const m = meals.get(e.mealId)
      const slot: Slot | null = (split && e.slot) || null
      return m ? [{ id: m.id, name: m.name, minutes: (m.prepMinutes ?? 0) + (m.cookMinutes ?? 0) || null, servings: m.servings, slot, photoId: m.photoId }] : []
    })
  },
  /** A photo's address, or null while it hasn't reached this device. */
  photo: loadPhoto,
  /** How many things are left on the shopping list of the week starting on this day. */
  toBuy(weekStart: string) {
    const end = addDays(weekStart, 6)
    const entries = [...plan.values()].flat().filter((e) => e.date >= weekStart && e.date <= end)
    return buildGroceryList({ ...lists, entries, meals, weekStart }).filter((i) => !i.checked).length
  },
}

export function startDashboard(): void {
  liveQuery(async () => [await db.meals.toArray(), await db.plan.orderBy('date').toArray(), await db.checks.toArray(), await db.manual.toArray(), await db.categories.toArray()] as const).subscribe(([m, p, checks, manual, overrides]) => {
    lists = { checks, manual, overrides }
    meals = new Map(m.map((x) => [x.id, x]))
    plan = new Map()
    for (const e of [...p].sort((a, b) => a.createdAt - b.createdAt)) plan.set(e.date, [...(plan.get(e.date) ?? []), e])
    loaded = true
    tell()
  })
  onSyncState(tell)
  onSettings(tell)
}
