import { useSyncExternalStore } from 'react'

// Hash routes need no server rewrites, so deep links and refresh work on GitHub Pages.
const path = () => location.hash.slice(1) || '/plan'

let current = path()
let visited = 0
let guard: (() => Promise<boolean>) | null = null
const listeners = new Set<() => void>()
const scrolls = new Map<string, number>()

window.addEventListener('hashchange', async () => {
  const next = path()
  if (next === current) return
  if (guard) {
    // Put the address back while we ask whether to discard unsaved work.
    history.pushState(null, '', `#${current}`)
    if (!(await guard())) return
    guard = null
    navigate(next, { replace: true })
    return
  }
  scrolls.set(current, window.scrollY)
  current = next
  visited++
  listeners.forEach((l) => l())
})

export function navigate(to: string, { replace = false } = {}): void {
  if (replace) location.replace(`#${to}`)
  else location.hash = to
}

/** Goes back within the app, or to `fallback` when the page was opened directly. */
export function goBack(fallback: string): void {
  if (visited > 0) history.back()
  else navigate(fallback, { replace: true })
}

/** Asks before leaving the current page. Pass null to allow leaving freely. */
export function setLeaveGuard(fn: (() => Promise<boolean>) | null): void {
  guard = fn
}

export const savedScroll = (p: string) => scrolls.get(p) ?? 0

export const usePath = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
