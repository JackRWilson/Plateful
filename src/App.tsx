import { CalendarDays, Settings, ShoppingBasket, UtensilsCrossed } from 'lucide-react'
import { useEffect, useLayoutEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { FeedbackHost, toast } from './components/feedback'
import { GroceriesPage } from './features/groceries/GroceriesPage'
import { ImportLinkPage } from './features/meals/ImportLinkPage'
import { ImportPhotoPage } from './features/meals/ImportPhotoPage'
import { MealDetailPage } from './features/meals/MealDetailPage'
import { MealEditorPage } from './features/meals/MealEditorPage'
import { MealsPage } from './features/meals/MealsPage'
import { PlanPage } from './features/plan/PlanPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { DataProvider } from './lib/data'
import { savedScroll, usePath } from './lib/router'

const TABS = [
  { path: '/plan', label: 'Plan', Icon: CalendarDays },
  { path: '/meals', label: 'Meals', Icon: UtensilsCrossed },
  { path: '/shop', label: 'Shop', Icon: ShoppingBasket },
]

function Page({ path }: { path: string }) {
  const [section, id, action] = path.split('/').slice(1)
  useLayoutEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would take for a cleanup.
    window.scrollTo(0, id ? 0 : savedScroll(path))
  }, [path, id])

  if (section === 'shop') return <GroceriesPage />
  if (section === 'settings') return <SettingsPage />
  if (section === 'import') return id === 'photo' ? <ImportPhotoPage /> : <ImportLinkPage />
  if (section === 'meals') {
    if (!id) return <MealsPage />
    if (id === 'new') return <MealEditorPage key="new" />
    return action === 'edit' ? <MealEditorPage key={id} id={id} /> : <MealDetailPage key={id} id={id} />
  }
  return <PlanPage />
}

function useUpdatePrompt() {
  const { needRefresh, updateServiceWorker } = useRegisterSW()
  const [ready] = needRefresh
  useEffect(() => {
    if (ready) toast('A new version of Plateful is ready.', { label: 'Update', run: () => void updateServiceWorker(true) })
  }, [ready, updateServiceWorker])
}

export function App() {
  const path = usePath()
  useUpdatePrompt()
  const editing = /^\/meals\/(new|[^/]+\/edit)$/.test(path)
  return (
    <DataProvider>
      {!editing && (
        <header className="top-bar">
          <div className="top-bar-inner">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Plateful" width={36} height={36} />
            <nav className="tabs" aria-label="Main">
              {TABS.map(({ path: to, label, Icon }) => (
                <a key={to} href={`#${to}`} aria-current={path.startsWith(to) ? 'page' : undefined}>
                  <Icon aria-hidden="true" />
                  {label}
                </a>
              ))}
            </nav>
            <a className="icon-btn" href="#/settings" aria-label="Settings" aria-current={path === '/settings' ? 'page' : undefined}>
              <Settings />
            </a>
          </div>
        </header>
      )}
      <main>
        <Page path={path} />
      </main>
      <FeedbackHost />
    </DataProvider>
  )
}
