import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useDragToClose } from '../lib/swipe'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
}

/** A modal sheet. Native <dialog> supplies the focus trap, Escape and Android's back gesture. It can also be swiped away. */
export function Sheet({ title, onClose, children, className = '' }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    return () => dialog.close()
  }, [])
  useDragToClose(ref, onClose)

  return (
    <dialog
      ref={ref}
      className={`sheet ${className}`}
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== ref.current) return
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-inner">
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
