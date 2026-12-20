import { beforeEach, describe, expect, it } from 'vitest'
import { backupNeeded, backups, missingFrom, openVersion, saveVersion, snoozeReminder } from './autoBackup'
import { restoreBackup } from './backup'
import { db } from './db'
import { addToPlan, deleteMeals, emptyDraft, saveMeal } from './meals'

beforeEach(async () => {
  await Promise.all([...db.tables, ...backups.tables].map((t) => t.clear()))
})
const save = (name: string) => saveMeal({ ...emptyDraft(), name })

describe('earlier versions', () => {
  it('updates one version through the day, and skips saves that change nothing', async () => {
    await save('Soup')
    const first = await saveVersion()
    expect(await saveVersion()).toEqual(first)
    await save('Stew')
    await saveVersion()
    expect((await backups.versions.toArray()).map((v) => v.data.meals.length)).toEqual([2])
  })
  it('can bring back a deleted meal and its plan', async () => {
    const id = await save('Soup')
    await addToPlan('2026-12-14', id)
    await save('Stew')
    const before = await saveVersion()
    await deleteMeals([id])
    await saveVersion()
    expect(await backups.versions.count()).toBe(2)
    await restoreBackup(await openVersion(before!.id), 'merge')
    expect([await db.meals.count(), await db.plan.count()]).toEqual([2, 1])
  })
  it('never replaces a version with an empty library', async () => {
    await save('Soup')
    await saveVersion()
    await db.meals.clear()
    await saveVersion()
    expect((await backups.versions.toArray()).map((v) => v.data.meals.length)).toEqual([1])
  })
  it('keeps a limited number', async () => {
    for (let i = 0; i < 10; i++) await backups.versions.add({ id: `${i}`, at: i, data: { meals: [] } as never })
    await save('Soup')
    await saveVersion()
    expect(await backups.versions.count()).toBe(7)
    expect(await backups.versions.get('3')).toBeUndefined()
  })
})

it('brings in only what is missing from a found backup', async () => {
  const [a, b] = [await save('A'), await save('B')]
  await addToPlan('2026-12-14', a)
  await addToPlan('2026-12-14', b)
  const all = await openVersion((await saveVersion())!.id)
  const missing = missingFrom(all, new Set([a]))
  expect(missing.meals.map((m) => m.name)).toEqual(['B'])
  expect(missing.plan.map((e) => e.mealId)).toEqual([b])
  expect(missingFrom(all, new Set())).toBe(all)
})

it('reminds after a few meals, then weekly while there is something new', async () => {
  const day = 86_400_000
  await save('A')
  expect(await backupNeeded()).toBeNull()
  await save('B')
  await save('C')
  expect(await backupNeeded()).toBe('due')
  await snoozeReminder()
  expect(await backupNeeded()).toBeNull()
  expect(await backupNeeded(Date.now() + 8 * day)).toBe('due')
  await backups.state.put({ key: 'exported', at: Date.now() + 1 })
  expect(await backupNeeded(Date.now() + 8 * day)).toBeNull()
})
