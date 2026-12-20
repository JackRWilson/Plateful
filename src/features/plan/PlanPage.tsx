import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { WeekNav } from '../../components/WeekNav'
import { db } from '../../db/db'
import type { Meal } from '../../db/types'
import { useData } from '../../lib/data'
import { addDays, dayName, dayNumber, shortDate, weekDates } from '../../lib/dates'
import { useWeek } from '../../lib/hooks'
import { MealDropdown } from './MealDropdown'

export function PlanPage() {
  const { mealMap } = useData()
  const { weekStart, today } = useWeek()
  const [openDate, setOpenDate] = useState<string | null>(null)
  const entries = useLiveQuery(() => db.plan.where('date').between(weekStart, addDays(weekStart, 6), true, true).sortBy('createdAt'), [weekStart])

  useEffect(() => {
    if (!openDate) return
    const onClick = (e: MouseEvent) => {
      // composedPath still lists elements that this same click removed from the page.
      if (!e.composedPath().some((n) => n instanceof Element && n.classList.contains('day'))) setOpenDate(null)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenDate(null)
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [openDate])

  return (
    <div className="page">
      <h1 className="visually-hidden">Plan</h1>
      <WeekNav />
      <div className="days">
        {weekDates(weekStart).map((date) => (
          <Day
            key={date}
            date={date}
            isToday={date === today}
            meals={(entries ?? []).filter((e) => e.date === date).flatMap((e) => mealMap.get(e.mealId) ?? [])}
            open={date === openDate}
            onToggle={() => setOpenDate((d) => (d === date ? null : date))}
          />
        ))}
      </div>
    </div>
  )
}

interface DayProps {
  date: string
  isToday: boolean
  meals: Meal[]
  open: boolean
  onToggle: () => void
}

function Day({ date, isToday, meals, open, onToggle }: DayProps) {
  return (
    <section className={isToday ? 'card day day-today' : 'card day'}>
      <div className="day-top">
        <h2>
          {/* The button's hit area covers the whole card, under the pills. */}
          <button
            type="button"
            className="day-head"
            aria-expanded={open}
            aria-label={`${dayName(date)}, ${shortDate(date)}${isToday ? ', today' : ''}. Choose meals`}
            onClick={onToggle}
          >
            <span className="day-number">{dayNumber(date)}</span>
            <span className="day-name">{dayName(date)}</span>
            <ChevronDown className="chevron" />
          </button>
        </h2>
        {meals.length > 0 && (
          <ul className="pills">
            {meals.map((m) => (
              <li key={m.id}>
                <a className="pill" href={`#/meals/${m.id}`}>
                  {m.name}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {open && <MealDropdown date={date} planned={new Set(meals.map((m) => m.id))} />}
    </section>
  )
}
