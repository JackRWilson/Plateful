import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, weekLabel, weekRange } from '../lib/dates'
import { useWeek } from '../lib/hooks'

export function WeekNav() {
  const { weekStart, currentWeek, setWeek } = useWeek()
  const label = weekLabel(weekStart, currentWeek)
  const range = weekRange(weekStart)
  return (
    <div className="week-nav">
      <button type="button" className="icon-btn" aria-label="Previous week" onClick={() => setWeek(addDays(weekStart, -7))}>
        <ChevronLeft />
      </button>
      <div className="week-nav-label" aria-live="polite">
        <strong>{label}</strong>
        {label !== range && <span>{range}</span>}
      </div>
      {weekStart !== currentWeek && (
        <button type="button" className="btn btn-small" onClick={() => setWeek(currentWeek)}>
          Today
        </button>
      )}
      <button type="button" className="icon-btn" aria-label="Next week" onClick={() => setWeek(addDays(weekStart, 7))}>
        <ChevronRight />
      </button>
    </div>
  )
}
