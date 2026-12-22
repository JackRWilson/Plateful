import { useLiveQuery } from 'dexie-react-hooks'
import { MealPhoto } from '../../components/MealPhoto'
import { db } from '../../db/db'
import type { Meal } from '../../db/types'
import { useData } from '../../lib/data'
import { addDays, weekDates } from '../../lib/dates'
import { buildGroceryList } from '../../lib/grocery'

const IDEAS = 4

/** The week at a glance, beside the plan on wide screens: how full it is, what's left to buy, and ideas. */
export function WeekSummary({ weekStart, mealsOn }: { weekStart: string; mealsOn(date: string): Meal[] }) {
  const { meals, mealMap } = useData()
  const dates = weekDates(weekStart)
  const planned = dates.filter((d) => mealsOn(d).length > 0).length
  const weekMeals = dates.flatMap(mealsOn)
  const minutes = weekMeals.reduce((a, m) => a + (m.prepMinutes ?? 0) + (m.cookMinutes ?? 0), 0)

  const shopping = useLiveQuery(async () => {
    const [entries, checks, manual, overrides] = await Promise.all([
      db.plan.where('date').between(weekStart, addDays(weekStart, 6), true, true).sortBy('date'),
      db.checks.where('weekStart').equals(weekStart).toArray(),
      db.manual.toArray(),
      db.categories.toArray(),
    ])
    const items = buildGroceryList({ entries, checks, manual, overrides, weekStart, meals: mealMap })
    return { left: items.filter((i) => !i.checked).length, all: items.length }
  }, [weekStart, mealMap])

  // Meals not on the plan for the last three weeks, favorites first.
  const recent = useLiveQuery(
    () => db.plan.where('date').between(addDays(weekStart, -21), addDays(weekStart, 6), true, true).toArray(),
    [weekStart],
  )
  const recentIds = new Set(recent?.map((e) => e.mealId))
  const ideas = meals.filter((m) => !recentIds.has(m.id)).slice(0, IDEAS)

  return (
    <aside className="week-summary" aria-label="This week">
      <section className="card summary">
        <h2>This week</h2>
        <dl className="summary-stats">
          <div><dt>Days planned</dt><dd>{planned}<small>/7</small></dd></div>
          <div><dt>Meals</dt><dd>{weekMeals.length}</dd></div>
          <div><dt>Cooking time</dt><dd>{minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60}` : minutes}<small> min</small></dd></div>
          <div><dt>To buy</dt><dd>{shopping?.left ?? '–'}<small>{shopping ? ` of ${shopping.all}` : ''}</small></dd></div>
        </dl>
        <progress value={planned} max={7} aria-label="Days planned" />
        <a className="btn" href="#/shop">Shopping list</a>
      </section>
      {ideas.length > 0 && (
        <section className="card summary">
          <h2>Not had in a while</h2>
          <ul className="ideas">
            {ideas.map((m) => (
              <li key={m.id}>
                <a href={`#/meals/${m.id}`}>
                  <MealPhoto meal={m} />
                  <span>{m.name}{m.favorite && <small> Favorite</small>}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}
