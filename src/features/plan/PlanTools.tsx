import { useLiveQuery } from 'dexie-react-hooks'
import { Segmented } from '../../components/Segmented'
import { db } from '../../db/db'
import { useData } from '../../lib/data'
import { MonthNav, WeekNav } from '../../components/WeekNav'
import { usePhone, useWeek } from '../../lib/hooks'
import { updateSettings, useSettings } from '../../lib/settings'

/** What's planned for today, in a few words: the meal's name, or how many. */
export function TodayMeals() {
  const { mealMap } = useData()
  const { today } = useWeek()
  const names = useLiveQuery(() => db.plan.where('date').equals(today).sortBy('createdAt'), [today])
    ?.flatMap((e) => mealMap.get(e.mealId)?.name ?? [])
  if (!names) return null
  const text = !names.length ? 'Nothing planned for today' : names.length === 1 ? `Today: ${names[0]}` : `${names.length} meals planned for today`
  return <p className="today-meals" aria-live="polite">{text}</p>
}

/** In Orbit on a wide screen, the plan's controls sit in the top bar beside the tabs, as in Tally:
 *  back to today, week or month, and the arrows around the week or month shown. */
export function PlanTools() {
  const { today, currentWeek, setWeek, select } = useWeek()
  const { planView } = useSettings()
  if (usePhone()) return null
  return (
    <div className="plan-tools">
      <button type="button" className="btn btn-small" onClick={() => (planView === 'month' ? select(today) : setWeek(currentWeek))}>
        Today
      </button>
      <Segmented label="Calendar view" value={planView} options={[['week', 'Week'], ['month', 'Month']]} onChange={(view) => updateSettings({ planView: view })} />
      {planView === 'month' ? <MonthNav /> : <WeekNav />}
    </div>
  )
}
