import '@fontsource-variable/figtree'
import '@fontsource-variable/gabarito'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { seedIfNew } from './db/seed'
import { initTheme } from './lib/settings'

initTheme()

// A failed seed must not block the app; the library simply starts empty.
seedIfNew()
  .catch(console.error)
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    )
  })
