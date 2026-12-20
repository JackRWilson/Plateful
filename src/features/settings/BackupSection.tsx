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
          title: 'Backup found',
          body: <p>It has {countMeals(missing.meals.length)} you don’t have here.</p>,
          confirmLabel: 'Add',
          cancelLabel: 'Skip',
        }),
      )
      if (done) toast('Backup is on')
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
        body: <p>What’s here now moves to Earlier versions.</p>,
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
              {folder.problem === 'paused' && 'Backup is paused.'}
              {folder.problem === 'failed' && 'Backup folder not found.'}
              {!folder.problem && (
                <>
                  Backing up to <strong>{folder.handle.name}</strong>.
                </>
              )}
              {folder.savedAt && <span className="muted"> Saved {when(folder.savedAt)}.</span>}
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
            <p className="muted">Best in a synced folder, like OneDrive or Google Drive.</p>
            <button type="button" className="btn btn-primary btn-block" onClick={pickFolder}>
              <FolderSync /> Turn on automatic backup
            </button>
          </>
        ) : (
          <p className="muted">You’ll get a weekly reminder to back up.</p>
        )}

        <div className="row-actions">
          <button type="button" className="btn" onClick={() => attempt(async () => void ((await exportBackup()) && toast('Backup saved')))}>
            <Download /> Back up
          </button>
          <label className="btn">
            <Upload /> Restore
            <input type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => openBackup(e.target)} />
          </label>
        </div>

        {versions.length > 0 && (
          <details>
            <summary>Earlier versions</summary>
            <p className="muted">Kept on this device only.</p>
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
              {countMeals(backup.meals.length)}
              {backup.exportedAt && `, ${when(backup.exportedAt)}`}
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => restore('merge')}>
              Add to my meals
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
