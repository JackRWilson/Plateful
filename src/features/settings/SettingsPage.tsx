import { Download, Upload } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { attempt, confirm, toast } from '../../components/feedback'
import { SubHead } from '../../components/PageHead'
import { Sheet } from '../../components/Sheet'
import { createBackup, parseBackup, restoreBackup, type ParsedBackup } from '../../db/backup'
import { refileWeeks } from '../../db/groceries'
import { deleteSampleMeals } from '../../db/meals'
import { useData } from '../../lib/data'
import { toISO, type WeekStartDay } from '../../lib/dates'
import { updateSettings, useSettings } from '../../lib/settings'

interface SegmentedProps<T> {
  label: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}

function Segmented<T extends string | number>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div className="setting">
      <span>{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="settings-section">
    <h2>{title}</h2>
    <div className="card stack">{children}</div>
  </section>
)

export function SettingsPage() {
  const settings = useSettings()
  const { meals } = useData()
  const [backup, setBackup] = useState<ParsedBackup | null>(null)

  const changeWeekStart = async (day: WeekStartDay) => {
    if (day !== settings.weekStartsOn && (await attempt(() => refileWeeks(day)))) updateSettings({ weekStartsOn: day })
  }

  const exportData = () =>
    attempt(async () => {
      const url = URL.createObjectURL(await createBackup())
      const a = document.createElement('a')
      a.href = url
      a.download = `plateful-backup-${toISO(new Date())}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    })

  const openBackup = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    if (!file) return
    try {
      setBackup(parseBackup(await file.text()))
    } catch (e) {
      toast((e as Error).message)
    }
    input.value = ''
  }

  const restore = async (mode: 'merge' | 'replace') => {
    const chosen = backup!
    setBackup(null)
    if (mode === 'replace') {
      const ok = await confirm({
        title: 'Replace everything?',
        body: <p>The meals, plans and groceries on this device will be deleted and replaced with the backup. This can’t be undone.</p>,
        confirmLabel: 'Replace',
        danger: true,
      })
      if (!ok) return
    }
    if (await attempt(() => restoreBackup(chosen, mode))) toast('Backup imported')
  }

  const clearSamples = async () => {
    const ok = await confirm({
      title: 'Remove example meals?',
      body: <p>They’ll also come off your plan and grocery list. Examples you’ve edited are kept.</p>,
      confirmLabel: 'Remove',
      danger: true,
    })
    if (ok && (await attempt(deleteSampleMeals))) toast('Example meals removed')
  }

  return (
    <div className="page">
      <SubHead title="Settings" back="/plan" />

      <Section title="Preferences">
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
        <Segmented<WeekStartDay>
          label="Week starts on"
          value={settings.weekStartsOn}
          options={[
            [1, 'Monday'],
            [0, 'Sunday'],
          ]}
          onChange={changeWeekStart}
        />
      </Section>

      <Section title="Your data">
        <p className="muted">
          Everything is stored on this device only. Clearing your browser’s data erases it, so export a backup now and then. Use the same file to move to
          another device.
        </p>
        <div className="row-actions">
          <button type="button" className="btn" onClick={exportData}>
            <Download /> Export backup
          </button>
          <label className="btn">
            <Upload /> Import backup
            <input type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => openBackup(e.target)} />
          </label>
        </div>
        {meals.some((m) => m.sample) && (
          <div className="row-actions">
            <button type="button" className="btn btn-quiet-danger" onClick={clearSamples}>
              Remove example meals
            </button>
          </div>
        )}
      </Section>

      <Section title="Install">
        <p className="muted">
          Plateful works offline and can live on your home screen. On iPhone, tap Share, then Add to Home Screen. On Android or a computer, choose Install
          from the browser menu.
        </p>
      </Section>

      {backup && (
        <Sheet title="Import backup" onClose={() => setBackup(null)}>
          <div className="sheet-body stack">
            <p>
              This backup has {backup.meals.length} saved meal{backup.meals.length === 1 ? '' : 's'}
              {backup.exportedAt && ` and was made on ${new Date(backup.exportedAt).toLocaleDateString()}`}.
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => restore('merge')}>
              Add to what’s here
            </button>
            <button type="button" className="btn btn-block" onClick={() => restore('replace')}>
              Replace everything
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
