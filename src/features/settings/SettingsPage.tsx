import type { ReactNode } from 'react'
import { attempt } from '../../components/feedback'
import { SubHead } from '../../components/SubHead'
import { Segmented } from '../../components/Segmented'
import { refileWeeks } from '../../db/groceries'
import type { WeekStartDay } from '../../lib/dates'
import { updateSettings, useSettings } from '../../lib/settings'
import { host } from '../../sync/sync'
import { AccountSection } from './AccountSection'
import { BackupSection } from './BackupSection'

const isInstalled = () => matchMedia('(display-mode: standalone)').matches
/** iPhones, and iPads, which call themselves Macs. */
const isApple = () => /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="settings-section">
    <h2>{title}</h2>
    <div className="card stack">{children}</div>
  </section>
)

export function SettingsPage() {
  const settings = useSettings()

  const changeWeekStart = async (day: WeekStartDay) => {
    if (day !== settings.weekStartsOn && (await attempt(() => refileWeeks(day)))) updateSettings({ weekStartsOn: day })
  }

  return (
    <div className="page">
      <SubHead title="Settings" back="/plan" />

      <Section title="Preferences">
        {/* Inside the dashboard, the dashboard's theme applies. */}
        {!host && <div className="setting">
          <span>Theme</span>
          <Segmented
            label="Theme"
            value={settings.theme}
            options={[
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ]}
            onChange={(theme) => updateSettings({ theme })}
          />
        </div>}
        <div className="setting">
          <span>Week starts on</span>
          <Segmented<WeekStartDay>
            label="Week starts on"
            value={settings.weekStartsOn}
            options={[
              [1, 'Monday'],
              [0, 'Sunday'],
            ]}
            onChange={changeWeekStart}
          />
        </div>
      </Section>

      <AccountSection />
      <BackupSection />

      {!host && !isInstalled() && (
        <Section title="Install">
          <p className="muted">
            {isApple() ? 'Tap Share, then Add to Home Screen. Otherwise Safari may erase your recipes after a week unused.' : 'Choose Install from the browser menu.'}
          </p>
        </Section>
      )}

      <p className="version">Plateful v{__APP_VERSION__}</p>
    </div>
  )
}
