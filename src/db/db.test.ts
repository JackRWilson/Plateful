import { beforeEach, describe, expect, it } from 'vitest'
import { cleanSettings, getSettings, updateSettings } from '../lib/settings'
import { bySlot, nextSlot } from '../lib/slots'
import { createBackup, parseBackup, restoreBackup } from './backup'
import { db } from './db'
import { addManualItem, refileWeeks } from './groceries'
import { addToPlan, deleteMeals, duplicateMeal, emptyDraft, moveInPlan, removeFromPlan, saveMeal, setSlot, toggleFavorite } from './meals'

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

describe('breakfast, lunch, dinner and snack', () => {
  const day = '2026-12-14'
  const slots = async () => (await db.plan.where({ date: day }).sortBy('createdAt')).map((e) => e.slot)

  it('is off unless turned on', () => {
    expect(cleanSettings({}).mealSlots).toBe(false)
    expect(cleanSettings({ mealSlots: true }).mealSlots).toBe(true)
  })
  it('sorts, moves and unsorts a planned meal, still once a day', async () => {
    const id = await save('Soup')
    await addToPlan(day, id)
    expect(await slots()).toEqual([undefined])
    await addToPlan(day, id, 'lunch')
    expect(await slots()).toEqual(['lunch'])
    await setSlot(day, id, 'dinner')
    await addToPlan(day, id)
    expect(await slots()).toEqual(['dinner'])
    await setSlot(day, id, undefined)
    expect(await slots()).toEqual([undefined])
  })
  it('moves a meal to another day or part of one, still once a day', async () => {
    const id = await save('Soup')
    await addToPlan(day, id, 'lunch')
    const [{ id: entry }] = await db.plan.toArray()
    await moveInPlan(entry, '2026-12-15')
    expect(await db.plan.toArray()).toMatchObject([{ id: entry, date: '2026-12-15', slot: 'lunch' }])
    await moveInPlan(entry, day, 'snack')
    expect(await slots()).toEqual(['snack'])
    await addToPlan('2026-12-15', id)
    await moveInPlan(entry, '2026-12-15', 'dinner')
    expect(await db.plan.toArray()).toMatchObject([{ date: '2026-12-15', slot: 'dinner' }])
  })
  it('remembers the slots while it is off', async () => {
    updateSettings({ mealSlots: true })
    await addToPlan(day, await save('Soup'), 'lunch')
    updateSettings({ mealSlots: false })
    expect(getSettings().mealSlots).toBe(false)
    await addToPlan(day, await save('Cake'))
    updateSettings({ mealSlots: true })
    expect(await slots()).toEqual(['lunch', undefined])
    updateSettings({ mealSlots: false })
  })
  it('groups in the order of the day, unsorted last', () => {
    const entries = [{ slot: undefined }, { slot: 'snack' as const }, { slot: 'breakfast' as const }]
    expect(bySlot(entries).map((g) => g.name)).toEqual(['Breakfast', 'Snack', 'Not sorted'])
    expect(bySlot(entries, true).map((g) => g.name)).toEqual(['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Not sorted'])
    expect(bySlot([], true)).toHaveLength(4)
    expect(nextSlot(entries)).toBe('lunch')
  })
  it('is in backups, and an older backup does not unsort', async () => {
    const id = await save('Soup')
    await addToPlan(day, id)
    const [{ id: entry }] = await db.plan.toArray()
    const file = (slot?: string) => parseBackup(JSON.stringify({ app: 'plateful', version: 1, meals: [{ id, name: 'Soup' }], plan: [{ id: entry, date: day, mealId: id, slot }] }))
    await restoreBackup(file('lunch'), 'merge')
    expect(await slots()).toEqual(['lunch'])
    await restoreBackup(file(), 'merge')
    expect(await slots()).toEqual(['lunch'])
    await restoreBackup(file('brunch'), 'replace')
    expect(await slots()).toEqual([undefined])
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
