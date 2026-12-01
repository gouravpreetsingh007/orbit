import { Component } from 'react';

/** Shows what went wrong instead of a blank page if a section crashes. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error, info) { console.error('[Orbit] section crashed:', error, info?.componentStack); }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="glass mx-auto max-w-xl p-8 text-center">
        <div className="text-4xl">🛸</div>
        <h2 className="mt-3 font-display text-lg font-semibold">This section hit a problem</h2>
        <p className="muted mt-1 text-sm">The rest of Orbit still works. Try reloading; if it keeps happening, send this message to whoever maintains the app:</p>
        <pre className="mt-4 overflow-x-auto rounded-xl bg-slate-100 p-3 text-left text-xs text-rose-500 dark:bg-white/[0.05]">{String(this.state.error?.message || this.state.error)}</pre>
        <button onClick={() => window.location.reload()} className="btn-primary mt-5">Reload</button>
      </div>
    );
  }
}
