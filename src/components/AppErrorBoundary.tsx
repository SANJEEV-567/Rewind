import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch() {
    // Intentionally omit task/review content or raw stack traces in browser UI
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--q1-bg)] text-[var(--q1-ink)] flex items-center justify-center">
              <AlertTriangle size={22} />
            </div>
            <h1 className="text-xl font-bold">Something went wrong (500)</h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              REWIND encountered an unexpected display error. Your synced tasks and habits are safe.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false });
                  window.location.assign('/today');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--brand-primary)] text-white text-sm font-semibold min-h-[44px]"
              >
                <RotateCcw size={15} />
                Reload Workspace
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
