import { describe, expect, it } from 'vitest'
import type { Meal } from '../db/types'
import { emptyDoc, fingerprint, mergeDocs, sameDocs, type SyncDoc } from './merge'

const meal = (id: string, name = id, updatedAt = 1): Meal => ({
  id, name, updatedAt, photoId: null, ingredients: [], steps: [], prepMinutes: null, cookMinutes: null, servings: null, tags: [], sourceUrl: null, favorite: false, createdAt: 1,
})
const doc = (patch: Partial<SyncDoc>): SyncDoc => ({ ...emptyDoc(), settings: { weekStartsOn: 1 }, ...patch })
const names = (d: SyncDoc) => d.meals.map((m) => m.name).sort()
const plan = (id: string, mealId: string, date = '2026-12-14') => ({ id, mealId, date, createdAt: 1 })

describe('merging a device with the account', () => {
  it('keeps both libraries the first time', () => {
    expect(names(mergeDocs(emptyDoc(), doc({ meals: [meal('a')] }), doc({ meals: [meal('b')] })))).toEqual(['a', 'b'])
  })
  it('takes the account’s settings the first time, and later whichever changed', () => {
    const base = doc({ meals: [meal('a')] })
    const sunday = doc({ meals: [meal('a')], settings: { weekStartsOn: 0 } })
    expect(mergeDocs(emptyDoc(), base, sunday).settings.weekStartsOn).toBe(0)
    expect(mergeDocs(base, sunday, base).settings.weekStartsOn).toBe(0)
    expect(mergeDocs(sunday, sunday, base).settings.weekStartsOn).toBe(1)
  })
  it('carries deletions both ways', () => {
    const both = doc({ meals: [meal('a'), meal('b')], plan: [plan('p', 'a')] })
    const less = doc({ meals: [meal('b')] })
    expect(names(mergeDocs(both, less, both))).toEqual(['b'])
    expect(names(mergeDocs(both, both, less))).toEqual(['b'])
    expect(mergeDocs(both, both, less).plan).toEqual([])
  })
  it('combines separate edits, and keeps the newer edit of the same meal', () => {
    const base = doc({ meals: [meal('a'), meal('b')] })
    expect(names(mergeDocs(base, doc({ meals: [meal('a', 'A2', 5), meal('b')] }), doc({ meals: [meal('a'), meal('b', 'B2', 6)] })))).toEqual(['A2', 'B2'])
    expect(names(mergeDocs(base, doc({ meals: [meal('a', 'mine', 5), meal('b')] }), doc({ meals: [meal('a', 'theirs', 9), meal('b')] })))).toEqual(['b', 'theirs'])
  })
  it('lets an edit survive a deletion elsewhere', () => {
    expect(names(mergeDocs(doc({ meals: [meal('a')] }), doc({ meals: [meal('a', 'edited', 5)] }), doc({})))).toEqual(['edited'])
  })
  it('plans a meal once a day, and never one that is gone', () => {
    const base = doc({ meals: [meal('a'), meal('b')] })
    const mine = doc({ ...base, plan: [plan('1', 'a')] })
    expect(mergeDocs(base, mine, doc({ ...base, plan: [plan('2', 'a')] })).plan).toHaveLength(1)
    expect(mergeDocs(base, mine, doc({ meals: [meal('b')] })).plan).toEqual([])
  })
  it('carries the split day across devices, off until someone turns it on', () => {
    const on = doc({ settings: { weekStartsOn: 1, mealSlots: true }, meals: [meal('a')] })
    const off = doc({ settings: { weekStartsOn: 1, mealSlots: false }, meals: [meal('a')] })
    const old = doc({ meals: [meal('a')] })
    const slots = (base: SyncDoc, mine: SyncDoc, theirs: SyncDoc) => mergeDocs(base, mine, theirs).settings.mealSlots
    expect(slots(emptyDoc(), off, on)).toBe(true) // a newly linked device
    expect(slots(off, off, on)).toBe(true)
    expect(slots(on, on, off)).toBe(false)
    // Devices last synced by a version without the setting, in either order.
    expect(slots(old, off, on)).toBe(true)
    expect(slots(old, on, off)).toBe(true)
    // An older version saving to the account drops the setting, but does not turn it off.
    expect(slots(on, on, old)).toBe(true)
  })
  it('carries which part of the day a meal is for', () => {
    const base = doc({ meals: [meal('a')], plan: [plan('1', 'a')] })
    const sorted = doc({ ...base, plan: [{ ...plan('1', 'a'), slot: 'lunch' }] })
    expect(mergeDocs(base, base, sorted).plan[0].slot).toBe('lunch')
    expect(mergeDocs(sorted, base, sorted).plan[0].slot).toBeUndefined()
    expect(mergeDocs(doc({ meals: base.meals }), base, doc({ ...base, plan: [{ ...plan('2', 'a'), slot: 'snack' }] })).plan).toMatchObject([{ id: '1', slot: 'snack' }])
  })
  it('unticks what was unticked elsewhere', () => {
    const ticked = doc({ checks: [{ weekStart: '2026-12-14', itemKey: 'milk', amount: 1 }] })
    expect(mergeDocs(ticked, ticked, doc({})).checks).toEqual([])
  })
})

it('compares data, not the order it is stored in', () => {
  expect(fingerprint({ a: 1, b: { c: 2, d: 3 } })).toBe(fingerprint({ b: { d: 3, c: 2 }, a: 1 }))
  expect(sameDocs(doc({ meals: [meal('a'), meal('b')] }), doc({ meals: [meal('b'), meal('a')] }))).toBe(true)
})
