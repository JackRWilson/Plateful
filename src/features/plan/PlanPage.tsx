import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight, ChevronDown, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { attempt, toast } from '../../components/feedback'
import { Plate } from '../../components/MealPhoto'
import { PageHead } from '../../components/PageHead'
import { WeekNav } from '../../components/WeekNav'
import { db } from '../../db/db'
import { addToPlan, deleteSampleMeals } from '../../db/meals'
import { SLOT_LABELS, SLOTS, type Meal, type PlanEntry, type Slot } from '../../db/types'
import { useData } from '../../lib/data'
import { addDays, dayName, shortDate, weekDates } from '../../lib/dates'
import { useSessionState, useWeek } from '../../lib/hooks'
import { mealSummary } from '../meals/mealUtils'
import { MealPicker } from './MealPicker'

type Planned = PlanEntry & { meal: Meal }
type Picking = { date: string; slot: Slot; replace?: Planned }

export function PlanPage() {
  const { mealMap } = useData()
  const { weekStart, today } = useWeek()
  const [open, setOpen] = useSessionState<Record<string, boolean>>('plan.open', {})
  const [picking, setPicking] = useState<Picking | null>(null)
  const entries = useLiveQuery(() => db.plan.where('date').between(weekStart, addDays(weekStart, 6), true, true).sortBy('createdAt'), [weekStart])
  const planned = (entries ?? []).flatMap((e): Planned[] => {
    const meal = mealMap.get(e.mealId)
    return meal ? [{ ...e, meal }] : []
  })

  const pick = async (meal: Meal) => {
    if (!picking) return
    const { date, slot, replace } = picking
    setPicking(null)
    await attempt(() => (replace ? db.plan.update(replace.id, { mealId: meal.id }) : addToPlan({ date, slot, mealId: meal.id })))
  }

  const remove = async ({ meal, ...entry }: Planned) => {
    if (await attempt(() => db.plan.delete(entry.id))) {
      toast(`${meal.name} removed from ${dayName(entry.date)}`, { label: 'Undo', run: () => void attempt(() => db.plan.put(entry)) })
    }
  }

  return (
    <div className="page">
      <PageHead title="Plan" />
      <WeekNav />
      <SampleNote />
      <div className="days">
        {weekDates(weekStart).map((date) => (
          <Day
            key={date}
            date={date}
            isToday={date === today}
            planned={planned.filter((p) => p.date === date)}
            open={open[date] ?? date === today}
            onToggle={(next) => setOpen((o) => ({ ...o, [date]: next }))}
            onPick={setPicking}
            onRemove={remove}
          />
        ))}
      </div>
      {picking && (
        <MealPicker
          title={picking.replace ? `Replace ${picking.replace.meal.name}` : `${dayName(picking.date)}: ${SLOT_LABELS[picking.slot]}`}
          onPick={pick}
          onClose={() => setPicking(null)}
        />
      )}
    </div>
  )
}

interface DayProps {
  date: string
  isToday: boolean
  planned: Planned[]
  open: boolean
  onToggle: (open: boolean) => void
  onPick: (p: Picking) => void
  onRemove: (p: Planned) => void
}

function Day({ date, isToday, planned, open, onToggle, onPick, onRemove }: DayProps) {
  const name = dayName(date)
  const inOrder = SLOTS.flatMap((s) => planned.filter((p) => p.slot === s))
  return (
    <section className={isToday ? 'card day day-today' : 'card day'}>
      <h2>
        <button type="button" className="day-head" aria-expanded={open} aria-controls={`day-${date}`} onClick={() => onToggle(!open)}>
          <span className="day-title">
            <span className="day-name">
              {name} {isToday && <span className="today-badge">Today</span>}
            </span>
            <span className="day-sub">{open || !inOrder.length ? shortDate(date) : inOrder.map((p) => p.meal.name).join(', ')}</span>
          </span>
          {!open && (
            <span className="plate-stack">
              {inOrder.slice(0, 3).map((p) => (
                <Plate key={p.id} meal={p.meal} size={40} />
              ))}
              {inOrder.length > 3 && <span className="more">+{inOrder.length - 3}</span>}
            </span>
          )}
          <ChevronDown className="chevron" aria-hidden="true" />
        </button>
      </h2>
      {open && (
        <div className="day-body" id={`day-${date}`}>
          {SLOTS.map((slot) => (
            <div className="slot" key={slot}>
              <div className="slot-head">
                <h3>{SLOT_LABELS[slot]}</h3>
                <button type="button" className="btn btn-text btn-small" aria-label={`Add meal to ${name} ${SLOT_LABELS[slot]}`} onClick={() => onPick({ date, slot })}>
                  <Plus /> Add meal
                </button>
              </div>
              {planned
                .filter((p) => p.slot === slot)
                .map((p) => (
                  <div className="planned" key={p.id}>
                    <a className="meal-row" href={`#/meals/${p.mealId}`}>
                      <Plate meal={p.meal} size={52} />
                      <span>
                        <strong>{p.meal.name}</strong>
                        <span>{mealSummary(p.meal)}</span>
                      </span>
                    </a>
                    <button type="button" className="icon-btn" aria-label={`Replace ${p.meal.name}`} title="Replace" onClick={() => onPick({ date, slot, replace: p })}>
                      <ArrowLeftRight />
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Remove ${p.meal.name} from ${name}`} title="Remove" onClick={() => onRemove(p)}>
                      <X />
                    </button>
                  </div>
                ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

/** Explains the example content on first launch, and offers to clear it. */
function SampleNote() {
  const { meals } = useData()
  const show = useLiveQuery(async () => (await db.meta.get('showSampleNote'))?.value === true)
  if (!show || !meals.some((m) => m.sample)) return null
  const dismiss = () => db.meta.delete('showSampleNote')
  return (
    <div className="card note">
      <p>We’ve added a few example meals so you can look around. Keep them, or start with an empty library.</p>
      <div className="row-actions">
        <button type="button" className="btn btn-small" onClick={() => attempt(dismiss)}>
          Keep them
        </button>
        <button
          type="button"
          className="btn btn-small"
          onClick={() =>
            attempt(async () => {
              await deleteSampleMeals()
              await dismiss()
            })
          }
        >
          Start empty
        </button>
      </div>
    </div>
  )
}
