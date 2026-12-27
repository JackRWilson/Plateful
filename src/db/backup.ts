import { CATEGORIES } from '../lib/categories'
import { isSlot } from '../lib/slots'
import { cleanSettings, getSettings, updateSettings } from '../lib/settings'
import { uid } from '../lib/uid'
import { db } from './db'
import { refileWeeks } from './groceries'
import { type CategoryOverride, type GroceryCheck, type Ingredient, type ManualItem, type Meal, type Photo, type PlanEntry } from './types'

interface BackupFile {
  app: 'plateful'
  version: 1
  exportedAt: string
  meals: Meal[]
  photos: { id: string; type: string; data: string }[]
  plan: PlanEntry[]
  checks: GroceryCheck[]
  manual: ManualItem[]
  categories: CategoryOverride[]
  settings: unknown
}

export interface ParsedBackup {
  exportedAt: string | null
  meals: Meal[]
  photos: Photo[]
  plan: PlanEntry[]
  checks: GroceryCheck[]
  manual: ManualItem[]
  categories: CategoryOverride[]
  settings: unknown
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

const fromBase64 = (data: string, type: string) => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type })

/** Everything the user has entered, as of one moment. */
export async function readEverything() {
  const [meals, photos, plan, checks, manual, categories] = await db.transaction('r', db.tables, () =>
    Promise.all([db.meals.toArray(), db.photos.toArray(), db.plan.toArray(), db.checks.toArray(), db.manual.toArray(), db.categories.toArray()]),
  )
  return { meals, photos, plan, checks, manual, categories, settings: getSettings() }
}

export async function createBackup(): Promise<Blob> {
  const { photos, ...rest } = await readEverything()
  const file: BackupFile = {
    app: 'plateful',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...rest,
    photos: await Promise.all(photos.map(async (p) => ({ id: p.id, type: p.blob.type, data: await toBase64(p.blob) }))),
  }
  return new Blob([JSON.stringify(file)], { type: 'application/json' })
}

type Raw = Record<string, unknown>
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)
const time = (v: unknown) => num(v) ?? Date.now()
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const rows = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter((r) => r && typeof r === 'object') : [])

/**
 * Reads a backup into known-good records. Files can be edited or truncated, so
 * every field is checked, and rows pointing at missing meals are dropped.
 */
export function parseBackup(text: string): ParsedBackup {
  let raw: Raw
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('That file isn’t a Plateful backup, or it’s damaged.')
  }
  if (raw?.app !== 'plateful') throw new Error('That file isn’t a Plateful backup.')
  if (raw.version !== 1) throw new Error('Update Plateful to open that backup.')

  const photos = rows(raw.photos).flatMap((p): Photo[] => {
    try {
      return str(p.id) && /^image\//.test(str(p.type)) ? [{ id: str(p.id), blob: fromBase64(str(p.data), str(p.type)) }] : []
    } catch {
      return []
    }
  })
  const photoIds = new Set(photos.map((p) => p.id))

  const meals = rows(raw.meals)
    .filter((m) => str(m.id) && str(m.name).trim())
    .map((m): Meal => ({
      id: str(m.id),
      name: str(m.name),
      photoId: photoIds.has(str(m.photoId)) ? str(m.photoId) : null,
      ingredients: rows(m.ingredients).map((i): Ingredient => ({ id: str(i.id) || uid(), quantity: num(i.quantity), unit: str(i.unit), name: str(i.name) })),
      steps: Array.isArray(m.steps) ? m.steps.filter((s) => typeof s === 'string') : [],
      prepMinutes: num(m.prepMinutes),
      cookMinutes: num(m.cookMinutes),
      servings: num(m.servings),
      tags: Array.isArray(m.tags) ? m.tags.filter((t) => typeof t === 'string') : [],
      sourceUrl: /^https?:\/\//i.test(str(m.sourceUrl)) ? str(m.sourceUrl) : null,
      favorite: m.favorite === true,
      createdAt: time(m.createdAt),
      updatedAt: time(m.updatedAt),
    }))
  const mealIds = new Set(meals.map((m) => m.id))

  return {
    exportedAt: str(raw.exportedAt) || null,
    meals,
    photos,
    plan: rows(raw.plan)
      .filter((e) => str(e.id) && isDate(e.date) && mealIds.has(str(e.mealId)))
      .map((e) => ({ id: str(e.id), date: e.date as string, mealId: str(e.mealId), ...(isSlot(e.slot) && { slot: e.slot }), createdAt: time(e.createdAt) })),
    checks: rows(raw.checks)
      .filter((c) => isDate(c.weekStart) && str(c.itemKey))
      .map((c) => ({ weekStart: c.weekStart as string, itemKey: str(c.itemKey), amount: num(c.amount) ?? 0 })),
    manual: rows(raw.manual)
      .filter((i) => str(i.id) && str(i.name) && isDate(i.weekStart))
      .map((i) => ({
        id: str(i.id), name: str(i.name), quantity: num(i.quantity), unit: str(i.unit), weekStart: i.weekStart as string,
        checkedWeek: isDate(i.checkedWeek) ? i.checkedWeek : null, createdAt: time(i.createdAt),
      })),
    categories: rows(raw.categories)
      .filter((c) => str(c.nameKey) && (CATEGORIES as readonly string[]).includes(str(c.category)))
      .map((c) => ({ nameKey: str(c.nameKey), category: str(c.category) })),
    settings: raw.settings,
  }
}

/** "merge" keeps what is here and lets the backup win where both have the same record. */
export async function restoreBackup(b: ParsedBackup, mode: 'merge' | 'replace'): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    if (mode === 'replace') {
      await Promise.all([db.meals, db.photos, db.plan, db.checks, db.manual, db.categories].map((t) => t.clear()))
    } else {
      // A meal about to be overwritten may hold a different photo; do not leave it orphaned.
      const old = await db.meals.bulkGet(b.meals.map((m) => m.id))
      await db.photos.bulkDelete(old.flatMap((m) => m?.photoId ?? []))
    }
    await db.photos.bulkPut(b.photos)
    await db.meals.bulkPut(b.meals)
    // A backup from before a meal was sorted doesn't unsort it. After "replace" there is nothing here to keep.
    const planned = await db.plan.bulkGet(b.plan.map((e) => e.id))
    await db.plan.bulkPut(b.plan.map((e, i) => (e.slot || !planned[i]?.slot ? e : { ...e, slot: planned[i].slot })))
    await db.checks.bulkPut(b.checks)
    await db.manual.bulkPut(b.manual)
    await db.categories.bulkPut(b.categories)
  })
  // Ticks are filed by week start, so both sides must agree on the first day of the week.
  if (mode === 'replace') updateSettings(cleanSettings(b.settings))
  else await refileWeeks(getSettings().weekStartsOn)
}
