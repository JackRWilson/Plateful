import { useLiveQuery } from 'dexie-react-hooks'
import { Download, FolderSync, Upload } from 'lucide-react'
import { useState } from 'react'
import { attempt, confirm, toast } from '../../components/feedback'
import { Sheet } from '../../components/Sheet'
import { backUpNow, backups, canUseFolder, chooseFolder, exportBackup, forgetFolder, openVersion, resumeFolder } from '../../db/autoBackup'
import { parseBackup, restoreBackup, type ParsedBackup } from '../../db/backup'

const when = (at: number | string) => new Date(at).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const countMeals = (n: number) => `${n} meal${n === 1 ? '' : 's'}`

export function BackupSection() {
  const [backup, setBackup] = useState<ParsedBackup | null>(null)
  const folder = useLiveQuery(async () => {
    const state = await backups.state.get('folder')
    return state?.key === 'folder' ? state : null
  })
  const versions = useLiveQuery(() => backups.versions.orderBy('at').reverse().toArray()) ?? []

  const pickFolder = () =>
    attempt(async () => {
      const done = await chooseFolder((missing) =>
        confirm({
          title: 'Bring in your backup?',
          body: <p>That folder has a backup with {countMeals(missing.meals.length)} not on this device. Add them here?</p>,
          confirmLabel: 'Add them',
          cancelLabel: 'No thanks',
        }),
      )
      if (done) toast('Automatic backup is on')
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
        body: <p>The meals, plans and shopping list on this device will be replaced with the backup. What’s here now is kept under Earlier versions.</p>,
        confirmLabel: 'Replace',
        danger: true,
      })
      if (!ok) return
    }
    const ok = await attempt(async () => {
      await backUpNow()
      await restoreBackup(chosen, mode)
    })
    if (ok) toast('Backup restored')
  }

  return (
    <section className="settings-section">
      <h2>Backup</h2>
      <div className="card stack">
        {folder ? (
          <>
            <p>
              {folder.problem === 'paused' && 'Automatic backup is paused. Your browser needs you to allow access to the folder again.'}
              {folder.problem === 'failed' && 'The last automatic backup didn’t work. The folder may have been moved or deleted.'}
              {!folder.problem && (
                <>
                  Automatic backup is on. Changes are saved to the folder <strong>{folder.handle.name}</strong>.
                </>
              )}
              {folder.savedAt && <span className="muted"> Last saved {when(folder.savedAt)}.</span>}
            </p>
            <div className="row-actions">
              {folder.problem === 'paused' && (
                <button type="button" className="btn btn-primary" onClick={() => attempt(resumeFolder)}>
                  Resume
                </button>
              )}
              <button type="button" className="btn" onClick={pickFolder}>
                Change folder
              </button>
              <button type="button" className="btn btn-text" onClick={() => attempt(forgetFolder)}>
                Turn off
              </button>
            </div>
          </>
        ) : canUseFolder() ? (
          <>
            <p>
              Choose a folder once, and Plateful keeps a backup there after every change. Pick one that syncs, such as OneDrive or Google Drive, and your
              recipes are safe even if this device isn’t.
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={pickFolder}>
              <FolderSync /> Turn on automatic backup
            </button>
          </>
        ) : (
          <p>This browser doesn’t let apps save files on their own, so Plateful will remind you each week when there’s something new to back up.</p>
        )}

        <div className="row-actions">
          <button type="button" className="btn" onClick={() => attempt(async () => void ((await exportBackup()) && toast('Backup saved')))}>
            <Download /> Save a backup
          </button>
          <label className="btn">
            <Upload /> Restore a backup
            <input type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => openBackup(e.target)} />
          </label>
        </div>

        {versions.length > 0 && (
          <details>
            <summary>Earlier versions</summary>
            <p className="muted">Plateful keeps these on this device by itself, so you can undo a mistake. They’re lost if your browser’s data is cleared.</p>
            <ul className="versions">
              {versions.map((v) => (
                <li key={v.id}>
                  <button type="button" onClick={() => attempt(async () => setBackup(await openVersion(v.id)))}>
                    {when(v.at)}
                    <span className="muted">{countMeals(v.data.meals.length)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {backup && (
        <Sheet title="Restore a backup" onClose={() => setBackup(null)}>
          <div className="sheet-body stack">
            <p>
              This backup has {countMeals(backup.meals.length)}
              {backup.exportedAt && ` and was made ${when(backup.exportedAt)}`}.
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
    </section>
  )
}
