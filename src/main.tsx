import '@fontsource-variable/figtree'
import '@fontsource-variable/gabarito'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { startAutoBackup } from './db/autoBackup'
import { initTheme } from './lib/settings'

initTheme()
startAutoBackup()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
