import { AlertTriangle } from 'lucide-react';
import { Component, type ReactNode, type ErrorInfo } from 'react';

import { Button } from './Button';

type ErrorBoundaryProps = {
  children: ReactNode;
  fallback?: ReactNode;
  level?: 'page' | 'widget';
};

type ErrorBoundaryState = {
  hasError: boolean;
  error: Error | null;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null, hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error, hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info); // eslint-disable-line no-console
  }

  handleRetry = () => {
    this.setState({ error: null, hasError: false });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      if (this.props.level === 'widget') {
        return (
          <div className="flex flex-col items-center justify-center p-4 text-center rounded-xl border border-border bg-bg-card">
            <AlertTriangle size={20} className="text-warning mb-2" />
            <p className="text-xs text-text-secondary mb-2">Something went wrong</p>
            <Button size="sm" variant="ghost" onClick={this.handleRetry}>
              Retry
            </Button>
          </div>
        );
      }

      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
          <AlertTriangle size={48} className="text-warning mb-4" />
          <h2 className="text-xl font-semibold text-text-primary mb-2">
            Something went wrong
          </h2>
          <p className="text-sm text-text-secondary mb-6 max-w-md">
            {this.state.error?.message || 'An unexpected error occurred.'}
          </p>
          <div className="flex gap-3">
            <Button variant="outline" onClick={this.handleRetry}>
              Try Again
            </Button>
            <Button onClick={() => window.location.reload()}>
              Reload Page
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
