import type { ReactNode } from 'react'
import { attempt } from '../../components/feedback'
import { SubHead } from '../../components/SubHead'
import { Segmented } from '../../components/Segmented'
import { refileWeeks } from '../../db/groceries'
import type { WeekStartDay } from '../../lib/dates'
import { updateSettings, useSettings } from '../../lib/settings'
import { BackupSection } from './BackupSection'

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
        <div className="setting">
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
        </div>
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

      <BackupSection />

      <Section title="Install">
        <p className="muted">
          Plateful works offline and can live on your home screen. On iPhone, tap Share, then Add to Home Screen. On Android or a computer, choose Install
          from the browser menu. On iPhone this also protects your recipes: Safari can erase a website’s data after a week without a visit.
        </p>
      </Section>

      <p className="version">Plateful v{__APP_VERSION__}</p>
    </div>
  )
}
