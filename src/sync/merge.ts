import type { CategoryOverride, GroceryCheck, ManualItem, Meal, PlanEntry } from '../db/types'

/** Everything that syncs. Photos travel separately, as files. */
export interface SyncDoc {
  meals: Meal[]
  plan: PlanEntry[]
  checks: GroceryCheck[]
  manual: ManualItem[]
  categories: CategoryOverride[]
  settings: Record<string, unknown>
}

export const emptyDoc = (): SyncDoc => ({ meals: [], plan: [], checks: [], manual: [], categories: [], settings: {} })

export const keyOf = {
  meals: (m: Meal) => m.id,
  plan: (e: PlanEntry) => e.id,
  checks: (c: GroceryCheck) => `${c.weekStart}|${c.itemKey}`,
  manual: (i: ManualItem) => i.id,
  categories: (c: CategoryOverride) => c.nameKey,
}

/** The same text for the same data. The database does not keep the order of an object's fields. */
export const fingerprint = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? ''
const same = (a: unknown, b: unknown) => fingerprint(a) === fingerprint(b)

/**
 * One record: whichever side changed it since `base` wins, and that includes deleting it.
 * If both did, an edit beats a deletion, and otherwise `newer` decides.
 */
function mergeOne<T>(base: T | undefined, mine: T | undefined, theirs: T | undefined, newer: (a: T, b: T) => T): T | undefined {
  if (same(mine, theirs) || same(base, theirs)) return mine
  if (same(base, mine)) return theirs
  return mine && theirs ? newer(mine, theirs) : (mine ?? theirs)
}

function mergeRows<T>(key: (row: T) => string, base: T[], mine: T[], theirs: T[], newer: (a: T, b: T) => T = (a) => a): T[] {
  const [b, m, t] = [base, mine, theirs].map((rows) => new Map(rows.map((r) => [key(r), r])))
  return [...new Set([...m.keys(), ...t.keys()])].flatMap((k) => mergeOne(b.get(k), m.get(k), t.get(k), newer) ?? [])
}

/** What a setting counts as where a version of Plateful without it left it out. */
const BEFORE: Record<string, unknown> = { mealSlots: false }

/** Combines this device with the account. `base` is what both had at the last sync, or empty the first time. */
export function mergeDocs(base: SyncDoc, mine: SyncDoc, theirs: SyncDoc): SyncDoc {
  const plan = mergeRows(keyOf.plan, base.plan, mine.plan, theirs.plan)
  const meals = mergeRows(keyOf.meals, base.meals, mine.meals, theirs.meals, (a, b) => (b.updatedAt > a.updatedAt ? b : a))
  // Deleting a meal here while planning it there would leave a plan for nothing: the plan goes too.
  const ids = new Set(meals.map((m) => m.id))
  const days = new Map<string, PlanEntry>()
  for (const e of plan) {
    if (!ids.has(e.mealId)) continue
    // Planned on two devices: once is enough, in the part of the day either of them chose.
    const day = `${e.date}|${e.mealId}`
    const kept = days.get(day)
    if (!kept) days.set(day, e)
    else if (!kept.slot && e.slot) days.set(day, { ...kept, slot: e.slot })
  }
  const settings: Record<string, unknown> = {}
  const first = !base.meals.length && !Object.keys(base.settings).length
  for (const k of new Set([...Object.keys(mine.settings), ...Object.keys(theirs.settings)])) {
    // The first time, the account's settings win: they are the ones used on other devices.
    const was = base.settings[k] ?? BEFORE[k]
    // Missing in the account means an older version saved last, not that anyone changed it.
    settings[k] = first && k in theirs.settings ? theirs.settings[k] : mergeOne(was, mine.settings[k] ?? was, theirs.settings[k] ?? was, (a) => a)
  }
  return {
    meals,
    plan: [...days.values()],
    checks: mergeRows(keyOf.checks, base.checks, mine.checks, theirs.checks, (a, b) => (b.amount > a.amount ? b : a)),
    manual: mergeRows(keyOf.manual, base.manual, mine.manual, theirs.manual),
    categories: mergeRows(keyOf.categories, base.categories, mine.categories, theirs.categories),
    settings,
  }
}

/** Compared without regard to the order of rows. */
export function sameDocs(a: SyncDoc, b: SyncDoc): boolean {
  const sorted = (d: SyncDoc) => ({ ...d, ...Object.fromEntries((['meals', 'plan', 'checks', 'manual', 'categories'] as const).map((t) => [t, d[t].map(fingerprint).sort()])) })
  return same(sorted(a), sorted(b))
}
