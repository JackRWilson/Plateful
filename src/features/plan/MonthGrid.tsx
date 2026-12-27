import { dayNumber, monthDates, shortDate, startOfMonth, weekdayShort } from '../../lib/dates'
import { useWeek } from '../../lib/hooks'
import { useSettings } from '../../lib/settings'
import { dropZone, type Drop } from './mealDrag'

/** A month at a glance. Dots show how many meals a day has, up to three. */
export function MonthGrid({ countOn, over }: { countOn: (date: string) => number; over: Drop | null }) {
  const { selected, today, select } = useWeek()
  const dates = monthDates(selected, useSettings().weekStartsOn)
  const month = startOfMonth(selected)
  return (
    <div className="card month">
      {dates.slice(0, 7).map((d) => (
        <span key={d} className="month-weekday" aria-hidden="true">
          {weekdayShort(d)}
        </span>
      ))}
      {dates.map((date) => {
        const count = countOn(date)
        return (
          <button
            key={date}
            {...dropZone(date)}
            data-over={over?.date === date || undefined}
            type="button"
            className={startOfMonth(date) === month ? 'month-day' : 'month-day outside'}
            aria-label={`${weekdayShort(date)}, ${shortDate(date)}, ${count ? `${count} meal${count === 1 ? '' : 's'}` : 'nothing planned'}`}
            aria-current={date === today ? 'date' : undefined}
            aria-pressed={date === selected}
            onClick={() => select(date)}
          >
            <span className="month-number">{dayNumber(date)}</span>
            <span className="dots">
              {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                <i key={i} />
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}
