import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Something went wrong in the kitchen.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('cooked. runtime boundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-6 space-y-4">
            <p className="text-xs font-mono-num text-[var(--text-secondary)]">Runtime Recovery</p>
            <h1 className="text-2xl font-display font-bold tracking-tight">
              The kitchen momentarily caught fire.
            </h1>
            <p className="text-sm text-[var(--text-secondary)] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-sm font-medium transition-opacity hover:opacity-90"
            >
              Reload cooked.
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
