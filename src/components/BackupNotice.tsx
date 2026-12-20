import { useLiveQuery } from 'dexie-react-hooks'
import { backupNeeded, canUseFolder, exportBackup, resumeFolder, snoozeReminder } from '../db/autoBackup'
import { navigate } from '../lib/router'
import { attempt, toast } from './feedback'

const MESSAGES = {
  paused: 'Backup is paused.',
  failed: 'Backup folder not found.',
  due: 'Your recipes aren’t backed up.',
}

/** Appears only when recipes aren't safely backed up and the user has to do something about it. */
export function BackupNotice() {
  const needed = useLiveQuery(() => backupNeeded())
  if (!needed) return null
  const save = () => attempt(async () => void ((await exportBackup()) && toast('Backup saved')))
  return (
    <div className="card note backup-notice" role="status">
      <p>{MESSAGES[needed]}</p>
      <div className="row-actions">
        {needed === 'paused' && (
          <button type="button" className="btn btn-primary btn-small" onClick={() => attempt(resumeFolder)}>
            Resume
          </button>
        )}
        {(needed === 'failed' || (needed === 'due' && canUseFolder())) && (
          <button type="button" className="btn btn-primary btn-small" onClick={() => navigate('/settings')}>
            {needed === 'failed' ? 'Choose a folder' : 'Set up backup'}
          </button>
        )}
        {needed === 'due' && !canUseFolder() && (
          <button type="button" className="btn btn-primary btn-small" onClick={save}>
            Back up
          </button>
        )}
        {needed === 'due' && (
          <button type="button" className="btn btn-text btn-small" onClick={() => attempt(snoozeReminder)}>
            Not now
          </button>
        )}
      </div>
    </div>
  )
}
