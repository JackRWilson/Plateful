export type WeekStartDay = 0 | 1

export function toISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Parses as local time. `new Date('2026-01-05')` would be UTC and can land on the wrong day. */
export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(iso: string, days: number): string {
  const d = fromISO(iso)
  d.setDate(d.getDate() + days)
  return toISO(d)
}

export function startOfWeek(iso: string, weekStartsOn: WeekStartDay): string {
  return addDays(iso, -((fromISO(iso).getDay() - weekStartsOn + 7) % 7))
}

export const startOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`

/** Moves the first of a month. Other days could land in the wrong month. */
export function addMonths(firstOfMonth: string, months: number): string {
  const d = fromISO(firstOfMonth)
  d.setMonth(d.getMonth() + months)
  return toISO(d)
}

/** Every day of the whole weeks that a month touches. */
export function monthDates(iso: string, weekStartsOn: WeekStartDay): string[] {
  const month = startOfMonth(iso)
  const end = addMonths(month, 1)
  const dates: string[] = []
  for (let d = startOfWeek(month, weekStartsOn); d < end || dates.length % 7; d = addDays(d, 1)) dates.push(d)
  return dates
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
}

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => fromISO(iso).toLocaleDateString(undefined, opts)

export const dayNumber = (iso: string) => fromISO(iso).getDate()
export const dayName = (iso: string) => fmt(iso, { weekday: 'long' })
export const weekdayShort = (iso: string) => fmt(iso, { weekday: 'short' })
export const monthLabel = (iso: string) => fmt(iso, { month: 'long', year: 'numeric' })
export const shortDate = (iso: string) => fmt(iso, { month: 'short', day: 'numeric' })
export const shortDay = (iso: string) => fmt(iso, { weekday: 'short', month: 'short', day: 'numeric' })
export const weekRange = (weekStart: string) => `${shortDate(weekStart)} – ${shortDate(addDays(weekStart, 6))}`

export function weekLabel(weekStart: string, currentWeekStart: string): string {
  if (weekStart === currentWeekStart) return 'This week'
  if (weekStart === addDays(currentWeekStart, 7)) return 'Next week'
  if (weekStart === addDays(currentWeekStart, -7)) return 'Last week'
  return weekRange(weekStart)
}
