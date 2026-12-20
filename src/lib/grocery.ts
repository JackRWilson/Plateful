import type { CategoryOverride, GroceryCheck, ManualItem, Meal, PlanEntry } from '../db/types'
import { CATEGORIES, guessCategory, type Category } from './categories'
import { ingredientKey, normalizeUnit, shoppingName } from './ingredients'
import { formatAmount, formatQuantity, unitBase, unitGroup } from './units'

export interface GrocerySource {
  entryId: string
  mealId: string
  mealName: string
  date: string
  amount: string
}

export interface GroceryItem {
  /** Stable across recalculation; used to remember ticks. */
  key: string
  nameKey: string
  name: string
  amount: string
  /** Total in base units, compared against the amount that was ticked off. */
  total: number
  category: Category
  checked: boolean
  /** Set when a tick lapsed because the plan now needs more than was bought. */
  increased: boolean
  sources: GrocerySource[]
  manual: ManualItem | null
}

interface Bucket {
  nameKey: string
  name: string
  total: number
  hasQuantity: boolean
  units: Set<string>
  sources: GrocerySource[]
}

const EIGHTHS = new Set(['cup', 'pint', 'quart', 'gallon', 'lb'])

/** Uses the largest unit the recipes used, so 2 tbsp + 1 cup reads in cups. */
function displayAmount(b: Bucket): string {
  if (!b.hasQuantity) return ''
  const unit = [...b.units].reduce((a, z) => (unitBase(z) > unitBase(a) ? z : a))
  const quantity = b.total / unitBase(unit)
  // Mixed units leave awkward totals like 0.85 cup. Round up to an eighth you can measure.
  const awkward = EIGHTHS.has(unit) && formatQuantity(quantity, unit).includes('.')
  return formatAmount(awkward ? Math.ceil(quantity * 8) / 8 : quantity, unit)
}

interface Input {
  entries: PlanEntry[]
  meals: Map<string, Meal>
  checks: GroceryCheck[]
  manual: ManualItem[]
  overrides: CategoryOverride[]
  weekStart: string
}

/**
 * Derives the week's list from the plan. Nothing generated is stored, so the
 * list can never drift from the plan; only ticks and hand-added items persist.
 */
export function buildGroceryList({ entries, meals, checks, manual, overrides, weekStart }: Input): GroceryItem[] {
  const buckets = new Map<string, Bucket>()

  for (const entry of entries) {
    const meal = meals.get(entry.mealId)
    if (!meal) continue
    for (const ing of meal.ingredients) {
      if (!ing.name.trim()) continue
      const unit = normalizeUnit(ing)
      const nameKey = ingredientKey(ing.name, unit)
      const key = `${nameKey}|${ing.quantity === null ? 'unspecified' : unitGroup(unit)}`
      let b = buckets.get(key)
      if (!b) {
        b = { nameKey, name: shoppingName(ing.name, unit), total: 0, hasQuantity: false, units: new Set(), sources: [] }
        buckets.set(key, b)
      }
      if (ing.quantity !== null) {
        b.total += ing.quantity * unitBase(unit)
        b.hasQuantity = true
      }
      b.units.add(unit)
      b.sources.push({
        entryId: entry.id,
        mealId: meal.id,
        mealName: meal.name,
        date: entry.date,
        amount: formatAmount(ing.quantity, ing.unit),
      })
    }
  }

  // "Salt to taste" adds nothing to the trip if another recipe already lists salt.
  for (const [key, b] of buckets) {
    if (b.hasQuantity) continue
    const host = [...buckets.values()].find((o) => o.hasQuantity && o.nameKey === b.nameKey)
    if (host) {
      host.sources.push(...b.sources)
      buckets.delete(key)
    }
  }

  const overrideMap = new Map(overrides.map((o) => [o.nameKey, o.category as Category]))
  const checkMap = new Map(checks.filter((c) => c.weekStart === weekStart).map((c) => [c.itemKey, c.amount]))
  const categoryOf = (nameKey: string, unit: string) => overrideMap.get(nameKey) ?? guessCategory(nameKey, unit)

  const items: GroceryItem[] = [...buckets].map(([key, b]) => {
    const ticked = checkMap.get(key)
    const checked = ticked !== undefined && b.total <= ticked + 0.01
    return {
      key,
      nameKey: b.nameKey,
      name: b.name,
      amount: displayAmount(b),
      total: b.total,
      category: categoryOf(b.nameKey, [...b.units][0]),
      checked,
      increased: ticked !== undefined && !checked,
      sources: b.sources,
      manual: null,
    }
  })

  for (const m of manual) {
    if (!isManualVisible(m, weekStart)) continue
    const nameKey = ingredientKey(m.name, m.unit)
    items.push({
      key: `manual:${m.id}`,
      nameKey,
      name: m.name,
      amount: formatAmount(m.quantity, m.unit),
      total: 0,
      category: categoryOf(nameKey, m.unit),
      checked: m.checkedWeek !== null,
      increased: false,
      sources: [],
      manual: m,
    })
  }

  return items.sort(
    (a, z) =>
      CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(z.category) || a.name.localeCompare(z.name) || a.key.localeCompare(z.key),
  )
}

/** Unbought items follow the user into later weeks; bought ones stay in the week they were bought. */
export const isManualVisible = (m: ManualItem, weekStart: string) =>
  m.weekStart <= weekStart && (m.checkedWeek === null || weekStart <= m.checkedWeek)
