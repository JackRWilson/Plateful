import { useSyncExternalStore } from 'react'
import type { WeekStartDay } from './dates'

export type Theme = 'system' | 'light' | 'dark'

export interface Settings {
  theme: Theme
  weekStartsOn: WeekStartDay
  hideChecked: boolean
  planView: 'week' | 'month'
  mealsView: 'grid' | 'list'
}

const KEY = 'plateful.settings'
const DEFAULTS: Settings = { theme: 'system', weekStartsOn: 1, hideChecked: false, planView: 'week', mealsView: 'grid' }

/** Keeps only known, valid values, whatever an old version or a backup file contains. */
export function cleanSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    theme: r.theme === 'light' || r.theme === 'dark' ? r.theme : 'system',
    weekStartsOn: r.weekStartsOn === 0 ? 0 : 1,
    hideChecked: r.hideChecked === true,
    planView: r.planView === 'month' ? 'month' : 'week',
    mealsView: r.mealsView === 'list' ? 'list' : 'grid',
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

export const useSettings = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )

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
