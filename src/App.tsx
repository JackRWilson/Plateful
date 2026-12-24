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
import { PlanTools, TodayMeals } from './features/plan/PlanTools'
import { SettingsPage } from './features/settings/SettingsPage'
import { DataProvider } from './lib/data'
import { goBack, savedScroll, usePath } from './lib/router'
import { useSwipe } from './lib/swipe'
import { host } from './sync/sync'

const TABS = [
  { path: '/plan', label: 'Plan', Icon: CalendarDays },
  { path: '/meals', label: 'Meals', Icon: UtensilsCrossed },
  { path: '/shop', label: 'Shop', Icon: ShoppingBasket },
]

function Page({ path }: { path: string }) {
  const [section, id, action] = path.split('/').slice(1)
  // A day at the end of the address means the new meal goes on that day's plan.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(action) ? action : undefined
  useLayoutEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would take for a cleanup.
    window.scrollTo(0, id ? 0 : savedScroll(path))
  }, [path, id])

  if (section === 'shop') return <GroceriesPage />
  if (section === 'settings') return <SettingsPage />
  if (section === 'import') return id === 'photo' ? <ImportPhotoPage date={date} /> : <ImportLinkPage date={date} />
  if (section === 'meals') {
    if (!id) return <MealsPage />
    if (id === 'new') return <MealEditorPage key="new" date={date} />
    return action === 'edit' ? <MealEditorPage key={id} id={id} /> : <MealDetailPage key={id} id={id} />
  }
  return <PlanPage />
}

function useUpdatePrompt() {
  const { needRefresh, updateServiceWorker } = useRegisterSW()
  const [ready] = needRefresh
  useEffect(() => {
    if (ready) toast('Update ready', { label: 'Update', run: () => void updateServiceWorker(true) })
  }, [ready, updateServiceWorker])
}

/** Swiping right leaves settings, a recipe or an import page. The editor is left out, as a slip there could cost work. */
function SwipeBack({ path }: { path: string }) {
  useSwipe({ right: () => goBack(path === '/settings' ? '/plan' : '/meals') })
  return null
}

export function App() {
  const path = usePath()
  useUpdatePrompt()
  const editing = /^\/meals\/(new(\/[^/]+)?|[^/]+\/edit)$/.test(path)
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
            {host && !/^\/(shop|settings|import|meals)/.test(path) && <PlanTools />}
            {host && <TodayMeals />}
            <a className="icon-btn" href="#/settings" onClick={(e) => { if (host) { e.preventDefault(); host.openSettings() } }} aria-label="Settings" aria-current={path === '/settings' ? 'page' : undefined}>
              <Settings />
            </a>
          </div>
        </header>
      )}
      {!editing && /^\/(settings|import\/|meals\/.)/.test(path) && <SwipeBack path={path} />}
      <main>
        <Page path={path} />
      </main>
      <FeedbackHost />
    </DataProvider>
  )
}
