import { Search } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Meal } from '../../db/types'
import { allTags } from './mealUtils'

interface Props {
  meals: Meal[]
  query: string
  onQuery: (q: string) => void
  tag: string | null
  onTag: (t: string | null) => void
  /** Sits beside the search box. */
  children?: ReactNode
}

/** Search box and tag filters for the library. */
export function MealFilters({ meals, query, onQuery, tag, onTag, children }: Props) {
  const tags = allTags(meals)
  return (
    <div className="filters">
      <div className="search-row">
        <label className="search">
        <Search aria-hidden="true" />
        <input type="search" placeholder="Search meals" aria-label="Search meals or ingredients" value={query} onChange={(e) => onQuery(e.target.value)} />
      </label>
        {children}
      </div>
      {tags.length > 0 && (
        <div className="chips" role="group" aria-label="Filter by tag">
          {tags.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={t === tag} onClick={() => onTag(t === tag ? null : t)}>
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
