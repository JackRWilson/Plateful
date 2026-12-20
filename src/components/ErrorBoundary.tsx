import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="page empty">
        <h2>Plateful couldn’t load</h2>
        <p>Your saved data hasn’t been changed. If this keeps happening, check that your browser allows this site to store data. Some private windows don’t.</p>
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    )
  }
}
