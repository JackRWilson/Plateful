import { ArrowLeft, Settings } from 'lucide-react'
import type { ReactNode } from 'react'
import { goBack } from '../lib/router'

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {children}
      <a className="icon-btn" href="#/settings" aria-label="Settings">
        <Settings />
      </a>
    </header>
  )
}

export function SubHead({ title, back, children }: { title: string; back: string; children?: ReactNode }) {
  return (
    <header className="sub-head">
      <button type="button" className="icon-btn" aria-label="Back" onClick={() => goBack(back)}>
        <ArrowLeft />
      </button>
      <h1>{title}</h1>
      {children}
    </header>
  )
}
