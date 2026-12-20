import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { Sheet } from './Sheet'

function createStore<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    set(next: T) {
      value = next
      listeners.forEach((l) => l())
    },
    get: () => value,
    use: () =>
      useSyncExternalStore(
        (l) => {
          listeners.add(l)
          return () => listeners.delete(l)
        },
        () => value,
      ),
  }
}

interface Toast {
  message: string
  action?: { label: string; run: () => void }
}
const toastStore = createStore<Toast | null>(null)
export const toast = (message: string, action?: Toast['action']) => toastStore.set({ message, action })

interface Confirm {
  title: string
  body: ReactNode
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}
const confirmStore = createStore<Confirm | null>(null)
export const confirm = (options: Omit<Confirm, 'resolve'>) =>
  new Promise<boolean>((resolve) => {
    confirmStore.get()?.resolve(false)
    confirmStore.set({ ...options, resolve })
  })

/** Runs a save and tells the user if it failed. Resolves to whether it worked. */
export async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action()
    return true
  } catch (error) {
    console.error(error)
    const full = error instanceof Error && /quota/i.test(`${error.name} ${error.message}`)
    toast(full ? 'Not saved: this device is out of storage space.' : 'That didn’t save. Please try again.')
    return false
  }
}

export function FeedbackHost() {
  const current = toastStore.use()
  const ask = confirmStore.use()

  useEffect(() => {
    if (!current) return
    const timer = setTimeout(() => toastStore.set(null), current.action ? 6000 : 3500)
    return () => clearTimeout(timer)
  }, [current])

  const answer = (ok: boolean) => {
    ask?.resolve(ok)
    confirmStore.set(null)
  }

  return (
    <>
      <div className="toast-region" role="status">
        {current && (
          <div className="toast">
            <span>{current.message}</span>
            {current.action && (
              <button
                type="button"
                onClick={() => {
                  current.action!.run()
                  toastStore.set(null)
                }}
              >
                {current.action.label}
              </button>
            )}
          </div>
        )}
      </div>
      {ask && (
        <Sheet title={ask.title} onClose={() => answer(false)}>
          <div className="sheet-body">{ask.body}</div>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => answer(false)}>
              {ask.cancelLabel ?? 'Cancel'}
            </button>
            <button type="button" className={ask.danger ? 'btn btn-danger' : 'btn btn-primary'} onClick={() => answer(true)}>
              {ask.confirmLabel}
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
