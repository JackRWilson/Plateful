import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { BackupNotice } from '../../components/BackupNotice'
import { WeekNav } from '../../components/WeekNav'
import { db } from '../../db/db'
import type { Meal } from '../../db/types'
import { useData } from '../../lib/data'
import { addDays, dayName, dayNumber, shortDate, weekDates } from '../../lib/dates'
import { useWeek } from '../../lib/hooks'
import { MealPicker } from './MealPicker'

export function PlanPage() {
  const { mealMap } = useData()
  const { weekStart, today } = useWeek()
  const [openDate, setOpenDate] = useState<string | null>(null)
  const entries = useLiveQuery(() => db.plan.where('date').between(weekStart, addDays(weekStart, 6), true, true).sortBy('createdAt'), [weekStart])

  const mealsOn = (date: string) => (entries ?? []).filter((e) => e.date === date).flatMap((e) => mealMap.get(e.mealId) ?? [])

  return (
    <div className="page">
      <h1 className="visually-hidden">Plan</h1>
      <BackupNotice />
      <WeekNav />
      <div className="days">
        {weekDates(weekStart).map((date) => (
          <Day key={date} date={date} isToday={date === today} meals={mealsOn(date)} onOpen={() => setOpenDate(date)} />
        ))}
      </div>
      {openDate && <MealPicker date={openDate} planned={new Set(mealsOn(openDate).map((m) => m.id))} onClose={() => setOpenDate(null)} />}
    </div>
  )
}

interface DayProps {
  date: string
  isToday: boolean
  meals: Meal[]
  onOpen: () => void
}

function Day({ date, isToday, meals, onOpen }: DayProps) {
  return (
    <section className={isToday ? 'card day day-today' : 'card day'}>
      <div className="day-top">
        <h2>
          {/* The button's hit area covers the whole card, under the pills. */}
          <button
            type="button"
            className="day-head"
            aria-haspopup="dialog"
            aria-label={`${dayName(date)}, ${shortDate(date)}${isToday ? ', today' : ''}. Choose meals`}
            onClick={onOpen}
          >
            <span className="day-number">{dayNumber(date)}</span>
            <span className="day-name">{dayName(date)}</span>
            <ChevronRight className="chevron" />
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
    </section>
  )
}
