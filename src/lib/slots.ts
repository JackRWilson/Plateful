import type { PlanEntry, Slot } from '../db/types'
import { useSettings } from './settings'

/** The parts of a day, in order. */
export const SLOTS: [Slot, string][] = [
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
  ['snack', 'Snack'],
]
export const UNSORTED = 'Not sorted'

export const isSlot = (v: unknown): v is Slot => SLOTS.some(([slot]) => slot === v)

/** A day's entries by part of the day, with the unsorted ones last. Empty parts are left out, unless `all` four are wanted. */
export const bySlot = <T extends Pick<PlanEntry, 'slot'>>(entries: T[], all = false): { slot?: Slot; name: string; entries: T[] }[] =>
  [...SLOTS.map(([slot, name]) => ({ slot, name })), { slot: undefined, name: UNSORTED }]
    .map((group) => ({ ...group, entries: entries.filter((e) => e.slot === group.slot) }))
    .filter((group) => group.entries.length > 0 || (all && group.slot !== undefined))

/** Where the next meal most likely goes: the first part of the day with nothing in it. */
export const nextSlot = (entries: Pick<PlanEntry, 'slot'>[]): Slot =>
  (SLOTS.find(([slot]) => !entries.some((e) => e.slot === slot)) ?? SLOTS[0])[0]

export const useMealSlots = () => useSettings().mealSlots
