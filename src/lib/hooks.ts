import { useEffect, useState, useSyncExternalStore } from 'react'
import { db } from '../db/db'
import { addDays, startOfWeek, toISO } from './dates'
import { useSettings } from './settings'

const memory = new Map<string, unknown>()

/** useState that survives moving between sections, but not a restart. */
export function useSessionState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => (memory.has(key) ? (memory.get(key) as T) : initial))
  useEffect(() => {
    memory.set(key, value)
  }, [key, value])
  return [value, setValue] as const
}

function subscribeToDay(notify: () => void) {
  // An installed app can stay open for days, so notice when the date changes.
  const timer = setInterval(notify, 60_000)
  document.addEventListener('visibilitychange', notify)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', notify)
  }
}
export const useToday = () => useSyncExternalStore(subscribeToDay, () => toISO(new Date()))

let selectedDate: string | null = null
const weekListeners = new Set<() => void>()
const subscribeToWeek = (l: () => void) => {
  weekListeners.add(l)
  return () => weekListeners.delete(l)
}

/** The week being viewed. Shared, so the grocery list always matches the planner. */
export function useWeek() {
  const today = useToday()
  const { weekStartsOn } = useSettings()
  const selected = useSyncExternalStore(subscribeToWeek, () => selectedDate)
  const currentWeek = startOfWeek(today, weekStartsOn)
  const weekStart = startOfWeek(selected ?? today, weekStartsOn)

  const setWeek = (start: string) => {
    // Remember a midweek date so the choice survives changing the first day of the week.
    selectedDate = start === currentWeek ? null : addDays(start, 3)
    weekListeners.forEach((l) => l())
  }
  return { today, currentWeek, weekStart, setWeek }
}

// Photo ids are never reused for a different image, so URLs can be cached by id.
const photoUrls = new Map<string, string>()

export function usePhotoUrl(photoId: string | null): string | null {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!photoId || photoUrls.has(photoId)) return
    let live = true
    db.photos.get(photoId).then((photo) => {
      if (!photo) return
      if (!photoUrls.has(photoId)) photoUrls.set(photoId, URL.createObjectURL(photo.blob))
      if (live) refresh((n) => n + 1)
    })
    return () => {
      live = false
    }
  }, [photoId])
  return photoId ? (photoUrls.get(photoId) ?? null) : null
}
