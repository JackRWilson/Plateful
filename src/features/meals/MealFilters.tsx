import { Search } from 'lucide-react'
import type { Meal } from '../../db/types'
import { allTags } from './mealUtils'

interface Props {
  meals: Meal[]
  query: string
  onQuery: (q: string) => void
  tag: string | null
  onTag: (t: string | null) => void
}

/** Search box and tag filters shared by the library and the planner's meal picker. */
export function MealFilters({ meals, query, onQuery, tag, onTag }: Props) {
  const tags = allTags(meals)
  return (
    <div className="filters">
      <label className="search">
        <Search aria-hidden="true" />
        <input type="search" placeholder="Search meals or ingredients" aria-label="Search meals or ingredients" value={query} onChange={(e) => onQuery(e.target.value)} />
      </label>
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
