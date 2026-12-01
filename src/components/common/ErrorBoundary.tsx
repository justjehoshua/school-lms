import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Catches unexpected crashes so people see a calm message instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error(error, info.componentStack); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Something went wrong</h1>
        <p className="mt-2 max-w-md text-sm text-slate-500">The page hit an unexpected problem. Your saved work is safe. Reload the page, and if it keeps happening tell your school administrator.</p>
        <button onClick={() => window.location.assign('/')} className="mt-6 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Reload</button>
      </div>
    );
  }
}
