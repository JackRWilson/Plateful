import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { db } from '../db/db'
import type { Meal } from '../db/types'

interface Data {
  /** Favorites first, then by name. */
  meals: Meal[]
  mealMap: Map<string, Meal>
}

const DataContext = createContext<Data | null>(null)

/** Keeps the library loaded for the whole app, so every section opens instantly. */
export function DataProvider({ children }: { children: ReactNode }) {
  const meals = useLiveQuery(() => db.meals.orderBy('name').toArray())
  const data = useMemo(
    () => meals && { meals: [...meals].sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name)), mealMap: new Map(meals.map((m) => [m.id, m])) },
    [meals],
  )
  if (!data) return null
  return <DataContext value={data}>{children}</DataContext>
}

export function useData(): Data {
  const data = useContext(DataContext)
  if (!data) throw new Error('useData must be used inside DataProvider')
  return data
}
