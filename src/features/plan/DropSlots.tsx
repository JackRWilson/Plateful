import { useLayoutEffect, useRef, useState } from 'react'
import type { PlanEntry } from '../../db/types'
import { useData } from '../../lib/data'
import { SLOTS } from '../../lib/slots'
import { dropZone, type Drop } from './mealDrag'

/** Covers a day while a meal is dragged: breakfast, lunch, dinner and snack, each a place to drop it. */
export function DropSlots({ date, entries, over }: { date: string; entries: PlanEntry[]; over: Drop | null }) {
  const { mealMap } = useData()
  const box = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ top: number; left: number; stacked: boolean } | null>(null)
  useLayoutEffect(() => {
    const day = box.current!.parentElement!
    day.scrollTop = 0
    const head = day.querySelector<HTMLElement>('.day-head')!.offsetHeight
    const stacked = day.clientWidth < 300
    // Under the day's name where there is room, and otherwise beside its number.
    const under = day.clientHeight - head >= (stacked ? 120 : 44)
    setFit({ top: under ? head : 0, left: under ? 0 : 56, stacked })
  }, [])
  return (
    <div ref={box} className="drop-slots" data-stacked={fit?.stacked || undefined} style={fit ? { top: fit.top, left: fit.left } : { visibility: 'hidden' }}>
      {SLOTS.map(([slot, name]) => (
        <div key={slot} className="drop-slot" {...dropZone(date, slot)} data-over={(over?.date === date && over.slot === slot) || undefined}>
          <strong>{name}</strong>
          <small>{entries.filter((e) => e.slot === slot).map((e) => mealMap.get(e.mealId)?.name).join(', ')}</small>
        </div>
      ))}
    </div>
  )
}
