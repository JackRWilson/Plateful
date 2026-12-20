import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, addMonths, monthLabel, startOfMonth, weekLabel, weekRange } from '../lib/dates'
import { useWeek } from '../lib/hooks'
import { useSwipe } from '../lib/swipe'

interface Props {
  unit: 'week' | 'month'
  label: string
  detail?: string
  onStep: (by: 1 | -1) => void
  /** Left out when today is already showing. */
  onToday?: () => void
}

/** Steps through time with the arrows, or by swiping anywhere on the page. */
function PeriodNav({ unit, label, detail, onStep, onToday }: Props) {
  useSwipe({ left: () => onStep(1), right: () => onStep(-1) })
  return (
    <div className="week-nav">
      <button type="button" className="icon-btn" aria-label={`Previous ${unit}`} onClick={() => onStep(-1)}>
        <ChevronLeft />
      </button>
      <div className="week-nav-label" aria-live="polite">
        <strong>{label}</strong>
        {detail && <span>{detail}</span>}
      </div>
      {onToday && (
        <button type="button" className="btn btn-small" onClick={onToday}>
          Today
        </button>
      )}
      <button type="button" className="icon-btn" aria-label={`Next ${unit}`} onClick={() => onStep(1)}>
        <ChevronRight />
      </button>
    </div>
  )
}

export function WeekNav() {
  const { weekStart, currentWeek, setWeek } = useWeek()
  const label = weekLabel(weekStart, currentWeek)
  const range = weekRange(weekStart)
  return (
    <PeriodNav
      unit="week"
      label={label}
      detail={label === range ? undefined : range}
      onStep={(by) => setWeek(addDays(weekStart, 7 * by))}
      onToday={weekStart === currentWeek ? undefined : () => setWeek(currentWeek)}
    />
  )
}

export function MonthNav() {
  const { selected, today, select } = useWeek()
  const step = (by: number) => {
    const month = addMonths(startOfMonth(selected), by)
    select(month === startOfMonth(today) ? today : month)
  }
  return <PeriodNav unit="month" label={monthLabel(selected)} onStep={step} onToday={selected === today ? undefined : () => select(today)} />
}
