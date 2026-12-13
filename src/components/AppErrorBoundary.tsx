import React from 'react';
import { RotateCcw } from 'lucide-react';
import { Logo } from './Logo';

interface State {
  hasError: boolean;
}

interface AppErrorBoundaryProps {
  children: React.ReactNode;
  variant?: 'fullscreen' | 'inline';
  onRetry?: () => void;
}

export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, State> {
  constructor(props: AppErrorBoundaryProps) {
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
      const inline = this.props.variant === 'inline';
      return (
        <div
          className={
            inline
              ? 'py-8 px-4 flex items-center justify-center'
              : 'min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex items-center justify-center p-4'
          }
        >
          <div className="max-w-md w-full bento-panel p-6 sm:p-8 text-center space-y-4">
            <div className="flex justify-center">
              <Logo variant="mark" size="lg" decorative />
            </div>
            <h1 className="text-xl font-bold">Error (500)</h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Your synced tasks and habits are safe.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false });
                  if (this.props.onRetry) {
                    this.props.onRetry();
                  } else if (!inline) {
                    window.location.assign('/today');
                  }
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[44px]"
              >
                <RotateCcw size={15} aria-hidden="true" />
                Try again
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
