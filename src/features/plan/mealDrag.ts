import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import type { Meal, PlanEntry, Slot } from '../../db/types'
import { isSlot } from '../../lib/slots'
import { endedDrag } from '../../lib/swipe'

/** How long a finger rests on a meal before picking it up. Moving sooner scrolls the page. */
const HOLD = 320
const SLIP = 8
/** How near the edge of the window the page starts scrolling along. On phones, bars cover the top and bottom. */
const EDGE = 70
const EDGE_TOUCH = 150
const EDGE_TOUCH_TOP = 110

export interface Drop {
  date: string
  slot?: Slot
}
/** What is being dragged: a meal, and its place on the plan when it comes from there. */
export interface Dragged {
  meal: Meal
  entry?: PlanEntry
}
export type Grab = (item: Dragged) => { draggable: false; onPointerDown: (e: ReactPointerEvent) => void }

export interface MealDrag {
  dragged: Dragged | null
  over: Drop | null
  grab: Grab
  /** Follows the pointer. */
  ghost: RefObject<HTMLDivElement | null>
}

/** Marks an element as a place to drop meals. */
export const dropZone = (date: string, slot?: Slot) => ({ 'data-drop': date, 'data-drop-slot': slot })

function zoneAt(x: number, y: number): Drop | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]')
  if (!el) return null
  const { drop, dropSlot } = el.dataset
  if (isSlot(dropSlot)) return { date: drop!, slot: dropSlot }
  // Between or below the parts of a split day, the nearest one. Its name, and the unsorted meals, stand for the day as a whole.
  let slot: Slot | undefined
  const head = el.querySelector('.day-head')?.getBoundingClientRect()
  if (head && y > head.bottom && !document.elementFromPoint(x, y)?.closest('.slot')) {
    let near = Infinity
    for (const part of el.querySelectorAll<HTMLElement>('[data-drop-slot]')) {
      const r = part.getBoundingClientRect()
      const off = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
      if (off < near && isSlot(part.dataset.dropSlot)) [near, slot] = [off, part.dataset.dropSlot]
    }
  }
  return { date: drop!, slot }
}

/** Dragging meals with a mouse, or on a touch screen after holding a finger on one. `page` is what scrolls under it. */
export function useMealDrag(page: RefObject<HTMLElement | null>, onDrop: (item: Dragged, to: Drop) => void): MealDrag {
  const [dragged, setDragged] = useState<Dragged | null>(null)
  const [over, setOver] = useState<Drop | null>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const drop = useRef(onDrop)
  const active = useRef(false)
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => {
    drop.current = onDrop
  })
  useEffect(() => () => stop.current?.(), [])

  // Split days grow while dragging. On phones the page scrolls along, so what is under the finger stays there.
  const anchor = useRef<{ el: Element; top: number } | null>(null)
  const hold = (el: Element | null | undefined) => {
    anchor.current = el ? { el, top: el.getBoundingClientRect().top } : null
  }
  useLayoutEffect(() => {
    const a = anchor.current
    anchor.current = null
    if (a?.el.isConnected) window.scrollBy(0, a.el.getBoundingClientRect().top - a.top)
  }, [dragged])

  // Has to be there before the finger comes down, or iPhones scroll anyway.
  useEffect(() => {
    const el = page.current
    if (!el) return
    const keep = (e: TouchEvent) => {
      if (active.current && e.cancelable) e.preventDefault()
    }
    el.addEventListener('touchmove', keep, { passive: false })
    return () => el.removeEventListener('touchmove', keep)
  }, [page])

  const grab = useCallback<Grab>((item) => ({
    draggable: false,
    onPointerDown(down) {
      if (down.button !== 0 || !down.isPrimary) return
      stop.current?.()
      const touch = down.pointerType !== 'mouse'
      const source = down.currentTarget
      let x = down.clientX
      let y = down.clientY
      const from = { x, y }
      let frame = 0
      let last = ''

      const look = () => {
        if (ghost.current) ghost.current.style.translate = `${x}px ${y}px`
        const zone = zoneAt(x, y)
        const key = zone ? `${zone.date} ${zone.slot ?? ''}` : ''
        if (key !== last) setOver(zone)
        last = key
      }
      const follow = () => {
        const bottom = touch ? EDGE_TOUCH : EDGE
        const top = touch ? EDGE_TOUCH_TOP : EDGE
        const by = y < top ? y - top : y > window.innerHeight - bottom ? y - window.innerHeight + bottom : 0
        if (by) window.scrollBy(0, Math.max(-14, Math.min(14, by / 5)))
        // A day with more than fits scrolls by itself.
        const day = document.elementFromPoint(x, y)?.closest('.day')
        if (day && day.scrollHeight > day.clientHeight + 1) {
          const r = day.getBoundingClientRect()
          if (y > r.bottom - 40) day.scrollTop += 5
          else if (y < r.top + 60) day.scrollTop -= 5
        }
        look()
        frame = requestAnimationFrame(follow)
      }
      const start = () => {
        clearTimeout(timer)
        active.current = true
        if (touch) hold(source)
        setDragged(item)
        frame = requestAnimationFrame(follow)
      }
      const timer = touch ? setTimeout(start, HOLD) : undefined

      const move = (e: PointerEvent) => {
        if (e.pointerId !== down.pointerId) return
        x = e.clientX
        y = e.clientY
        if (active.current || Math.hypot(x - from.x, y - from.y) < (touch ? SLIP : 5)) return
        if (touch) finish()
        else start()
      }
      const up = (e: PointerEvent) => {
        if (e.pointerId !== down.pointerId) return
        const zone = active.current ? zoneAt(e.clientX, e.clientY) : null
        finish()
        if (zone) drop.current(item, zone)
      }
      const cancel = (e: PointerEvent) => {
        if (e.pointerId === down.pointerId) finish()
      }
      const key = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && active.current) finish()
      }
      // Holding a link opens a menu on phones.
      const menu = (e: Event) => {
        if (touch) e.preventDefault()
      }
      const finish = () => {
        stop.current = null
        clearTimeout(timer)
        cancelAnimationFrame(frame)
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
        window.removeEventListener('keydown', key)
        window.removeEventListener('contextmenu', menu)
        if (!active.current) return
        active.current = false
        endedDrag()
        if (touch) hold(document.elementFromPoint(x, y)?.closest('.day') ?? source)
        setDragged(null)
        setOver(null)
        // Letting go also counts as a click, which would open the meal.
        const click = (e: Event) => {
          e.preventDefault()
          e.stopPropagation()
        }
        window.addEventListener('click', click, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', click, { capture: true }), 60)
      }
      stop.current = finish
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
      window.addEventListener('keydown', key)
      window.addEventListener('contextmenu', menu)
    },
  }), [])

  return { dragged, over, grab, ghost }
}
