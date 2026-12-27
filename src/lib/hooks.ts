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

/** Which way `key` last moved, for sliding new content in from that side. */
export function useDirection(key: string): 'next' | 'previous' | '' {
  const [last, setLast] = useState<{ key: string; way: 'next' | 'previous' | '' }>({ key, way: '' })
  if (last.key !== key) setLast({ key, way: key > last.key ? 'next' : 'previous' })
  return last.way
}

/** The day being viewed, and its week. Shared, so the grocery list always matches the planner. */
export function useWeek() {
  const today = useToday()
  const { weekStartsOn } = useSettings()
  const selected = useSyncExternalStore(subscribeToWeek, () => selectedDate) ?? today
  const currentWeek = startOfWeek(today, weekStartsOn)
  const weekStart = startOfWeek(selected, weekStartsOn)

  const select = (date: string) => {
    // Null follows today, even past midnight.
    selectedDate = date === today ? null : date
    weekListeners.forEach((l) => l())
  }
  // Remember a midweek date so the choice survives changing the first day of the week.
  const setWeek = (start: string) => select(start === currentWeek ? today : addDays(start, 3))
  return { today, currentWeek, weekStart, setWeek, selected, select }
}

// Photo ids are never reused for a different image, so URLs can be cached by id.
const photoUrls = new Map<string, string>()

export async function loadPhoto(photoId: string): Promise<string | null> {
  if (!photoUrls.has(photoId)) {
    const photo = await db.photos.get(photoId)
    if (photo && !photoUrls.has(photoId)) photoUrls.set(photoId, URL.createObjectURL(photo.blob))
  }
  return photoUrls.get(photoId) ?? null
}

export function usePhotoUrl(photoId: string | null): string | null {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!photoId || photoUrls.has(photoId)) return
    let live = true
    void loadPhoto(photoId).then((url) => {
      if (url && live) refresh((n) => n + 1)
    })
    return () => {
      live = false
    }
  }, [photoId])
  return photoId ? (photoUrls.get(photoId) ?? null) : null
}

const PHONE = '(max-width: 820px), (pointer: coarse) and (max-height: 500px)'
/** A phone-sized screen, upright or on its side (as short as a phone held sideways, by touch), kept up to date. */
export const usePhone = () => useSyncExternalStore(
  (fn) => { const q = matchMedia(PHONE); q.addEventListener('change', fn); return () => q.removeEventListener('change', fn) },
  () => matchMedia(PHONE).matches,
)
