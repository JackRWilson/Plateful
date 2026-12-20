import { CalendarPlus, Copy, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { attempt, confirm, toast } from '../../components/feedback'
import { MealPhoto } from '../../components/MealPhoto'
import { SubHead } from '../../components/PageHead'
import { Sheet } from '../../components/Sheet'
import { WeekNav } from '../../components/WeekNav'
import { db } from '../../db/db'
import { addToPlan, deleteMeals, duplicateMeal } from '../../db/meals'
import { SLOT_LABELS, SLOTS, type Meal, type Slot } from '../../db/types'
import { useData } from '../../lib/data'
import { dayName, shortDay, weekDates } from '../../lib/dates'
import { useWeek } from '../../lib/hooks'
import { navigate } from '../../lib/router'
import { formatAmount } from '../../lib/units'
import { formatMinutes } from './mealUtils'

async function deleteWithWarning(meal: Meal) {
  const planned = await db.plan.where('mealId').equals(meal.id).sortBy('date')
  const days = [...new Set(planned.map((e) => shortDay(e.date)))]
  const ok = await confirm({
    title: `Delete ${meal.name}?`,
    body: days.length ? (
      <>
        <p>
          This meal is in your plan on <strong>{days.slice(0, 4).join('; ')}</strong>
          {days.length > 4 && ` and ${days.length - 4} more days`}.
        </p>
        <p>Deleting it also removes it from your plan and takes its ingredients off your grocery list.</p>
      </>
    ) : (
      <p>The recipe and photo will be removed from this device. This can’t be undone.</p>
    ),
    confirmLabel: 'Delete meal',
    danger: true,
  })
  if (ok && (await attempt(() => deleteMeals([meal.id])))) {
    navigate('/meals', { replace: true })
    toast(`${meal.name} deleted`)
  }
}

export function MealDetailPage({ id }: { id: string }) {
  const { mealMap } = useData()
  const [planning, setPlanning] = useState(false)
  const meal = mealMap.get(id)

  if (!meal) {
    return (
      <div className="page">
        <SubHead title="Meal" back="/meals" />
        <div className="empty">
          <h2>This meal isn’t in your library</h2>
          <p>It may have been deleted.</p>
          <a className="btn btn-primary" href="#/meals">
            See all meals
          </a>
        </div>
      </div>
    )
  }

  const facts = [
    meal.prepMinutes && ['Prep', formatMinutes(meal.prepMinutes)],
    meal.cookMinutes && ['Cook', formatMinutes(meal.cookMinutes)],
    meal.servings && ['Serves', String(meal.servings)],
  ].filter(Boolean) as [string, string][]

  const duplicate = () =>
    attempt(async () => {
      navigate(`/meals/${await duplicateMeal(meal.id)}`)
      toast('Copy saved. You’re looking at it now.')
    })

  return (
    <article className="page detail">
      <SubHead title={meal.name} back="/meals">
        <a className="icon-btn" href={`#/meals/${meal.id}/edit`} aria-label="Edit meal">
          <Pencil />
        </a>
      </SubHead>

      {meal.photoId && <MealPhoto meal={meal} />}

      {facts.length > 0 && (
        <dl className="facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {meal.tags.length > 0 && <p className="muted">{meal.tags.join(' · ')}</p>}

      <button type="button" className="btn btn-primary btn-block" onClick={() => setPlanning(true)}>
        <CalendarPlus /> Add to plan
      </button>

      {meal.ingredients.length === 0 && meal.steps.length === 0 && (
        <div className="card note">
          <p>No recipe yet. Add ingredients and they’ll show up on your grocery list whenever this meal is planned.</p>
          <a className="btn" href={`#/meals/${meal.id}/edit`}>
            Add recipe
          </a>
        </div>
      )}

      {meal.ingredients.length > 0 && (
        <section>
          <h2>Ingredients</h2>
          <ul className="ingredients">
            {meal.ingredients.map((i) => (
              <li key={i.id}>
                <span className="amount">{formatAmount(i.quantity, i.unit)}</span>
                <span>{i.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {meal.steps.length > 0 && (
        <section>
          <h2>Method</h2>
          <ol className="steps">
            {meal.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </section>
      )}

      {meal.sourceUrl && (
        <a className="link" href={meal.sourceUrl} target="_blank" rel="noreferrer">
          <ExternalLink /> Original recipe
        </a>
      )}

      <div className="row-actions">
        <button type="button" className="btn" onClick={duplicate}>
          <Copy /> Duplicate
        </button>
        <button type="button" className="btn btn-quiet-danger" onClick={() => deleteWithWarning(meal)}>
          <Trash2 /> Delete
        </button>
      </div>

      {planning && <AddToPlanSheet meal={meal} onClose={() => setPlanning(false)} />}
    </article>
  )
}

function AddToPlanSheet({ meal, onClose }: { meal: Meal; onClose: () => void }) {
  const { weekStart, today } = useWeek()
  const dates = weekDates(weekStart)
  const [chosen, setChosen] = useState(today)
  const [slot, setSlot] = useState<Slot>('dinner')
  const date = dates.includes(chosen) ? chosen : dates[0]

  const save = async () => {
    if (await attempt(() => addToPlan({ date, slot, mealId: meal.id }))) {
      toast(`Added to ${dayName(date)}`, { label: 'View plan', run: () => navigate('/plan') })
    }
    onClose()
  }
  return (
    <Sheet title="Add to plan" onClose={onClose}>
      <div className="sheet-body stack">
        <WeekNav />
        <div className="day-picker" role="group" aria-label="Day">
          {dates.map((d) => (
            <button key={d} type="button" className="chip" aria-pressed={d === date} onClick={() => setChosen(d)}>
              {shortDay(d)}
            </button>
          ))}
        </div>
        <div className="day-picker" role="group" aria-label="Meal">
          {SLOTS.map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={s === slot} onClick={() => setSlot(s)}>
              {SLOT_LABELS[s]}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary btn-block" onClick={save}>
          Add to {dayName(date)}
        </button>
      </div>
    </Sheet>
  )
}
