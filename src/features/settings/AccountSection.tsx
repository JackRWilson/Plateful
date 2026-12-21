import { attempt } from '../../components/feedback'
import { host, signIn, signOut, useSyncState } from '../../sync/sync'

export function AccountSection() {
  const { status, email, error } = useSyncState()
  return (
    <section className="settings-section">
      <h2>Account</h2>
      <div className="card stack">
        {status === 'off' ? (
          <p className="muted">{host ? 'Sign in from the dashboard’s Settings' : 'Sign in'} to have the same meals, plan and shopping list on all your devices.</p>
        ) : (
          <p>
            Signed in as {email}.{' '}
            <span className={status === 'error' ? 'warn' : 'muted'} role="status">
              {status === 'busy' && 'Syncing…'}
              {status === 'ok' && 'Everything is saved.'}
              {status === 'offline' && 'You’re offline. Changes will sync later.'}
              {status === 'error' && `Sync isn’t working. Your changes are safe on this device. ${error}`}
            </span>
          </p>
        )}
        {!host && (status === 'off' ? (
          <button type="button" className="btn btn-primary btn-block" onClick={() => attempt(signIn)}>Sign in with Google</button>
        ) : (
          <button type="button" className="btn" onClick={() => attempt(signOut)}>Sign out</button>
        ))}
      </div>
    </section>
  )
}
