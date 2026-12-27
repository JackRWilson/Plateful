import { useEffect, useRef, type RefObject } from 'react'

/** The screen edges belong to the phone's own back gesture. */
const EDGE = 24
const DISTANCE = 56

/** When a meal was last let go. Dragging one sideways is no swipe. */
let dragEnd = -1
export const endedDrag = () => {
  dragEnd = performance.now()
}

/** Places where a sideways drag already means something: editing text, choosing, or scrolling a row. */
function usesSideways(target: EventTarget | null): boolean {
  for (let el = target as Element | null; el instanceof Element; el = el.parentElement) {
    if (el.matches('input, textarea, select')) return true
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

type Swipes = { left?: () => void; right?: () => void }

/** Watches the whole page for quick sideways swipes. Open pop-ups handle their own. */
export function useSwipe(swipes: Swipes): void {
  const latest = useRef(swipes)
  useEffect(() => {
    latest.current = swipes
  })
  useEffect(() => {
    let from: { x: number; y: number; at: number } | null = null
    const start = (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0]
      const free = e.touches.length === 1 && x > EDGE && x < innerWidth - EDGE && !document.querySelector('dialog[open]') && !usesSideways(e.target)
      from = free ? { x, y, at: e.timeStamp } : null
    }
    const end = (e: TouchEvent) => {
      if (!from) return
      const dx = e.changedTouches[0].clientX - from.x
      const dy = e.changedTouches[0].clientY - from.y
      const quick = e.timeStamp - from.at < 700 && dragEnd < from.at
      from = null
      if (!quick || Math.abs(dx) < DISTANCE || Math.abs(dx) < Math.abs(dy) * 2) return
      latest.current[dx < 0 ? 'left' : 'right']?.()
    }
    const cancel = () => {
      from = null
    }
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchend', end, { passive: true })
    document.addEventListener('touchcancel', cancel)
    return () => {
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', cancel)
    }
  }, [])
}

/** Lets a pop-up be dragged down or to the right to close it. It follows the finger, and springs back if let go early. */
export function useDragToClose(ref: RefObject<HTMLDialogElement | null>, onClose: () => void): void {
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  useEffect(() => {
    const dialog = ref.current!
    let from: { x: number; y: number; at: number; down: boolean; right: boolean } | null = null
    let axis: 'x' | 'y' | null = null
    let moved = 0
    let closing: ReturnType<typeof setTimeout> | undefined

    /** Dragging down inside a list scrolls it, until it is back at the top. */
    const atTop = (target: Element) => {
      for (let el: Element | null = target; el; el = el === dialog ? null : el.parentElement) if (el.scrollTop > 0) return false
      return true
    }
    const start = (e: TouchEvent) => {
      from = null
      axis = null
      moved = 0
      const target = e.target as Element
      // Text boxes need their own drags, for moving the cursor and scrolling.
      if (closing || e.touches.length > 1 || target === dialog || target.closest('input, textarea, select')) return
      const { clientX: x, clientY: y } = e.touches[0]
      from = { x, y, at: e.timeStamp, down: atTop(target), right: x > EDGE && !usesSideways(target) }
    }
    const move = (e: TouchEvent) => {
      if (!from) return
      const dx = e.touches[0].clientX - from.x
      const dy = e.touches[0].clientY - from.y
      if (!axis) {
        if (Math.hypot(dx, dy) < 8) return
        const way = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
        // Already scrolling, or heading up or left: leave it to the browser.
        if (!e.cancelable || (way === 'x' ? dx < 0 || !from.right : dy < 0 || !from.down)) {
          from = null
          return
        }
        axis = way
        dialog.style.transition = 'none'
      }
      e.preventDefault()
      moved = Math.max(0, axis === 'x' ? dx : dy)
      dialog.style.transform = `translate${axis.toUpperCase()}(${moved}px)`
    }
    const release = (e: TouchEvent) => {
      if (!from || !axis) return
      const speed = moved / Math.max(1, e.timeStamp - from.at)
      from = null
      dialog.style.transition = 'transform 0.18s ease-out'
      if (e.type === 'touchend' && (moved > 110 || (moved > 30 && speed > 0.5))) {
        dialog.style.transform = `translate${axis.toUpperCase()}(100${axis === 'x' ? 'vw' : 'vh'})`
        closing = setTimeout(() => latest.current(), 160)
      } else dialog.style.transform = ''
    }
    dialog.addEventListener('touchstart', start, { passive: true })
    // Not passive: the page must not scroll while the pop-up is being dragged.
    dialog.addEventListener('touchmove', move, { passive: false })
    dialog.addEventListener('touchend', release)
    dialog.addEventListener('touchcancel', release)
    return () => {
      clearTimeout(closing)
      dialog.removeEventListener('touchstart', start)
      dialog.removeEventListener('touchmove', move)
      dialog.removeEventListener('touchend', release)
      dialog.removeEventListener('touchcancel', release)
    }
  }, [ref])
}
