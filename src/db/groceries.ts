import type { GroceryItem } from '../lib/grocery'
import { addDays, startOfWeek, type WeekStartDay } from '../lib/dates'
import { parseIngredientLine } from '../lib/ingredients'
import { uid } from '../lib/uid'
import { db } from './db'

export async function toggleItem(item: GroceryItem, weekStart: string): Promise<void> {
  if (item.manual) {
    await db.manual.update(item.manual.id, { checkedWeek: item.checked ? null : weekStart })
  } else if (item.checked) {
    await db.checks.delete([weekStart, item.key])
  } else {
    await db.checks.put({ weekStart, itemKey: item.key, amount: item.total })
  }
}

/** Accepts free text, so "2 lb apples" becomes an amount and a name. */
export async function addManualItem(text: string, weekStart: string): Promise<void> {
  const { name, quantity, unit } = parseIngredientLine(text)
  if (!name) return
  await db.manual.add({
    id: uid(), name: name.charAt(0).toUpperCase() + name.slice(1), quantity, unit, weekStart, checkedWeek: null, createdAt: Date.now(),
  })
}

export async function uncheckAll(items: GroceryItem[], weekStart: string): Promise<void> {
  await db.transaction('rw', db.checks, db.manual, async () => {
    await db.checks.where('weekStart').equals(weekStart).delete()
    for (const { manual } of items) if (manual?.checkedWeek) await db.manual.update(manual.id, { checkedWeek: null })
  })
}

/**
 * Ticks are filed under the first day of their week. When that day changes
 * between Sunday and Monday, refile them so progress is kept.
 */
export async function refileWeeks(weekStartsOn: WeekStartDay): Promise<void> {
  // Midweek decides which new week overlaps the old one most.
  const move = (week: string) => startOfWeek(addDays(week, 3), weekStartsOn)
  await db.transaction('rw', db.checks, db.manual, async () => {
    const checks = await db.checks.toArray()
    await db.checks.clear()
    await db.checks.bulkPut(checks.map((c) => ({ ...c, weekStart: move(c.weekStart) })))
    await db.manual.toCollection().modify((m) => {
      m.weekStart = move(m.weekStart)
      if (m.checkedWeek) m.checkedWeek = move(m.checkedWeek)
    })
  })
}
