import { useSyncExternalStore } from 'react'
import type { WeekStartDay } from './dates'

export type Theme = 'system' | 'light' | 'dark'

export interface Settings {
  theme: Theme
  weekStartsOn: WeekStartDay
  hideChecked: boolean
  planView: 'week' | 'month'
  mealsView: 'grid' | 'list'
  /** Splits each day into breakfast, lunch, dinner and snack. */
  mealSlots: boolean
}

const KEY = 'plateful.settings'
const DEFAULTS: Settings = { theme: 'system', weekStartsOn: 1, hideChecked: false, planView: 'week', mealsView: 'grid', mealSlots: false }

/** Keeps only known, valid values, whatever an old version or a backup file contains. */
export function cleanSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    theme: r.theme === 'light' || r.theme === 'dark' ? r.theme : 'system',
    weekStartsOn: r.weekStartsOn === 0 ? 0 : 1,
    hideChecked: r.hideChecked === true,
    planView: r.planView === 'month' ? 'month' : 'week',
    mealsView: r.mealsView === 'list' ? 'list' : 'grid',
    mealSlots: r.mealSlots === true,
  }
}

// Kept in localStorage, not IndexedDB, because the theme is needed before first paint.
function load(): Settings {
  try {
    return cleanSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return DEFAULTS
  }
}

let current = load()
const listeners = new Set<() => void>()

export const getSettings = () => current

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Storage is blocked: the choice still applies until the app closes.
  }
  applyTheme()
  listeners.forEach((l) => l())
}

export function onSettings(fn: () => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
export const useSettings = () => useSyncExternalStore(onSettings, getSettings)

// Another tab changed them. Without this, this tab's old copy would count as a change of its own and be synced.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  const { weekStartsOn, mealSlots } = load()
  if (weekStartsOn === current.weekStartsOn && mealSlots === current.mealSlots) return
  current = { ...current, weekStartsOn, mealSlots }
  listeners.forEach((l) => l())
})

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)')

export function applyTheme(): void {
  const { theme } = current
  if (theme === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
  const dark = theme === 'dark' || (theme === 'system' && systemDark().matches)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#10151d' : '#f3f6fa')
}

export function initTheme(): void {
  applyTheme()
  systemDark().addEventListener('change', applyTheme)
}
