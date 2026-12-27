import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { BackupNotice } from '../../components/BackupNotice'
import { Segmented } from '../../components/Segmented'
import { MealPhoto } from '../../components/MealPhoto'
import { MonthNav, WeekNav } from '../../components/WeekNav'
import { db } from '../../db/db'
import type { Meal, PlanEntry } from '../../db/types'
import { useData } from '../../lib/data'
import { dayName, weekdayShort, monthDates, startOfMonth, dayNumber, shortDate, weekDates } from '../../lib/dates'
import { useDirection, usePhone, useWeek } from '../../lib/hooks'
import { updateSettings, useSettings } from '../../lib/settings'
import { bySlot } from '../../lib/slots'
import { host } from '../../sync/sync'
import { MealPicker } from './MealPicker'
import { MonthGrid } from './MonthGrid'
import { WeekSummary } from './WeekSummary'

export function PlanPage() {
  const { mealMap } = useData()
  const { weekStart, today, selected } = useWeek()
  const { planView, weekStartsOn } = useSettings()
  // Phones show the plan a week at a time: a month of days is too cramped there.
  const phone = usePhone()
  const monthly = planView === 'month' && !phone
  const period = monthly ? startOfMonth(selected) : weekStart
  const slide = `slide ${useDirection(period)}`
  const [openDate, setOpenDate] = useState<string | null>(null)
  const entries = useLiveQuery(() => {
    const dates = monthly ? monthDates(period, weekStartsOn) : weekDates(period)
    return db.plan.where('date').between(dates[0], dates.at(-1), true, true).sortBy('createdAt')
  }, [period, monthly, weekStartsOn])

  const entriesOn = (date: string) => (entries ?? []).filter((e) => e.date === date && mealMap.has(e.mealId))
  const mealsOn = (date: string) => entriesOn(date).map((e) => mealMap.get(e.mealId)!)

  return (
    <div className={monthly ? 'page plan' : 'page plan plan-week'}>
      <h1 className="visually-hidden">Plan</h1>
      <BackupNotice />
      {!phone && !host && <Segmented
        label="Calendar view"
        value={planView}
        options={[
          ['week', 'Week'],
          ['month', 'Month'],
        ]}
        onChange={(view) => updateSettings({ planView: view })}
      />}
      {/* In Orbit on a wide screen these are in the top bar (PlanTools). */}
      {(!host || phone) && (monthly ? <MonthNav /> : <WeekNav />)}
      <div className="plan-body">
        <div className={slide} key={period}>
          {monthly && <MonthGrid countOn={(date) => mealsOn(date).length} />}
          <div className="days">
            {(monthly ? [selected] : weekDates(weekStart)).map((date) => (
              <Day key={date} date={date} isToday={date === today} entries={entriesOn(date)} onOpen={() => setOpenDate(date)} />
            ))}
          </div>
        </div>
        {/* Shown beside the week on wide screens (styles.css). */}
        {!monthly && <WeekSummary weekStart={weekStart} mealsOn={mealsOn} />}
      </div>
      {openDate && <MealPicker date={openDate} planned={entriesOn(openDate)} onClose={() => setOpenDate(null)} />}
    </div>
  )
}

interface DayProps {
  date: string
  isToday: boolean
  entries: PlanEntry[]
  onOpen: () => void
}

function Day({ date, isToday, entries, onOpen }: DayProps) {
  const { mealSlots } = useSettings()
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
            <span className="day-name" data-short={weekdayShort(date)}>{dayName(date)}</span>
            <ChevronRight className="chevron" />
          </button>
        </h2>
        {entries.length > 0 &&
          (mealSlots ? (
            <div className="slots">
              {bySlot(entries).map((g) => (
                <section key={g.name} className="slot">
                  <h3>{g.name}</h3>
                  <Pills entries={g.entries} />
                </section>
              ))}
            </div>
          ) : (
            <Pills entries={entries} />
          ))}
      </div>
    </section>
  )
}

function Pills({ entries }: { entries: PlanEntry[] }) {
  const { mealMap } = useData()
  return (
    <ul className="pills">
      {entries.flatMap((e) => mealMap.get(e.mealId) ?? []).map((m) => (
        <li key={m.id}>
          <a className="pill" href={`#/meals/${m.id}`}>
            <MealPhoto meal={m} />
            <span className="pill-name">{m.name}</span>
            {totalMinutes(m) > 0 && <small className="pill-time">{totalMinutes(m)} min</small>}
          </a>
        </li>
      ))}
    </ul>
  )
}

const totalMinutes = (m: Meal) => (m.prepMinutes ?? 0) + (m.cookMinutes ?? 0)
