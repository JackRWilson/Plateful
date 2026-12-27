import { useLiveQuery } from 'dexie-react-hooks'
import { MealPhoto } from '../../components/MealPhoto'
import { db } from '../../db/db'
import type { Meal } from '../../db/types'
import { useData } from '../../lib/data'
import { addDays, weekDates } from '../../lib/dates'
import { buildGroceryList } from '../../lib/grocery'
import type { Grab } from './mealDrag'

const IDEAS = 20

/** The week at a glance, beside the plan on wide screens: how full it is, what's left to buy, and meals to drag onto a day. */
export function WeekSummary({ weekStart, mealsOn, grab }: { weekStart: string; mealsOn(date: string): Meal[]; grab: Grab }) {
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
  const favorites = meals.filter((m) => m.favorite)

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
          <MealList meals={ideas} grab={grab} />
        </section>
      )}
      <section className="card summary">
        <h2>Favorites</h2>
        {favorites.length ? <MealList meals={favorites} grab={grab} /> : <p className="muted">Star a meal to see it here</p>}
      </section>
    </aside>
  )
}

function MealList({ meals, grab }: { meals: Meal[]; grab: Grab }) {
  return (
    <ul className="ideas">
      {meals.map((m) => (
        <li key={m.id}>
          <a href={`#/meals/${m.id}`} {...grab({ meal: m })}>
            <MealPhoto meal={m} />
            <span>{m.name}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
