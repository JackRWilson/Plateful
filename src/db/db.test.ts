import { beforeEach, describe, expect, it } from 'vitest'
import { updateSettings } from '../lib/settings'
import { createBackup, parseBackup, restoreBackup } from './backup'
import { db } from './db'
import { addManualItem, refileWeeks } from './groceries'
import { addToPlan, deleteMeals, duplicateMeal, emptyDraft, removeFromPlan, saveMeal, toggleFavorite } from './meals'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  updateSettings({ weekStartsOn: 1 })
})

const save = (name: string, id?: string) => saveMeal({ ...emptyDraft(), name }, id)

describe('meals', () => {
  it('creates, updates in place and duplicates', async () => {
    const id = await save('Soup')
    expect(await save('Stew', id)).toBe(id)
    const copy = await duplicateMeal(id)
    expect((await db.meals.toArray()).map((m) => m.name).sort()).toEqual(['Stew', 'Stew (copy)'])
    expect(copy).not.toBe(id)
  })
  it('keeps a favorite through edits, but not onto copies', async () => {
    const id = await save('Soup')
    await toggleFavorite((await db.meals.get(id))!)
    await save('Stew', id)
    expect((await db.meals.get(id))!.favorite).toBe(true)
    expect((await db.meals.get(await duplicateMeal(id)))!.favorite).toBe(false)
  })
  it('plans a meal once per day', async () => {
    const id = await save('Soup')
    await addToPlan('2026-12-14', id)
    await addToPlan('2026-12-14', id)
    await addToPlan('2026-12-15', id)
    expect(await db.plan.count()).toBe(2)
    await removeFromPlan('2026-12-14', id)
    expect((await db.plan.toArray()).map((e) => e.date)).toEqual(['2026-12-15'])
  })
  it('removes plan entries along with a deleted meal', async () => {
    const [a, b] = [await save('A'), await save('B')]
    for (const mealId of [a, b]) await addToPlan('2026-12-14', mealId)
    await deleteMeals([a])
    expect((await db.plan.toArray()).map((e) => e.mealId)).toEqual([b])
  })
})

describe('changing the first day of the week', () => {
  it('moves ticks to the matching week and back', async () => {
    await db.checks.add({ weekStart: '2026-12-14', itemKey: 'egg|each', amount: 2 })
    await refileWeeks(0)
    expect((await db.checks.toArray())[0].weekStart).toBe('2026-12-13')
    await refileWeeks(1)
    expect((await db.checks.toArray())[0].weekStart).toBe('2026-12-14')
  })
})

describe('backup', () => {
  it('round-trips, and merge keeps meals added since', async () => {
    const id = await save('Soup')
    await addToPlan('2026-12-14', id)
    await addManualItem('2 lbs apples', '2026-12-14')
    const text = await new Promise<string>(async (resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.readAsText(await createBackup())
    })
    await deleteMeals([id])
    const later = await save('Later')
    await restoreBackup(parseBackup(text), 'merge')
    expect(await db.meals.count()).toBe(2)
    expect(await db.plan.count()).toBe(1)
    expect(await db.manual.toCollection().first()).toMatchObject({ name: 'Apples', quantity: 2, unit: 'lb' })
    await restoreBackup(parseBackup(text), 'replace')
    expect(await db.meals.get(later)).toBeUndefined()
  })
  it('rejects other files and drops broken rows', () => {
    expect(() => parseBackup('{"app":')).toThrow(/isn’t a Plateful backup/)
    expect(() => parseBackup('{"a":1}')).toThrow(/isn’t a Plateful backup/)
    const b = parseBackup(
      JSON.stringify({ app: 'plateful', version: 1, meals: [{ id: 'a', name: 'A', sourceUrl: 'javascript:1' }, { name: 'no id' }], plan: [{ id: 'p', date: '2026-12-14', slot: 'lunch', mealId: 'gone' }] }),
    )
    expect(b.meals).toMatchObject([{ id: 'a', sourceUrl: null, steps: [] }])
    expect(b.plan).toEqual([])
  })
})
