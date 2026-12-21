import { attempt } from '../components/feedback'
import { refileWeeks } from '../db/groceries'
import type { WeekStartDay } from './dates'
import { getSettings, updateSettings } from './settings'

/** Saves the choice once the shopping lists have been moved to the new weeks. */
export async function changeWeekStart(day: WeekStartDay): Promise<void> {
  if (day !== getSettings().weekStartsOn && (await attempt(() => refileWeeks(day)))) updateSettings({ weekStartsOn: day })
}
