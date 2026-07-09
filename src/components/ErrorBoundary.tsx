import { Component, ReactNode, ErrorInfo } from 'react';

interface Props { children: ReactNode }
interface State { hasError: boolean; error: Error | null }

/**
 * Top-level error boundary. Catches render-time crashes (e.g. reading `.pages`
 * on a null value before hydration) and offers a "Reset saved data" button
 * that clears the app's localStorage namespace and reloads, so any future
 * crash is visible and self-recoverable instead of a blank white screen.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('App crashed:', error, info);
  }

  private resetSavedData = () => {
    try {
      // Clear the app's localStorage namespace. Known bases + any profile-
      // scoped variants written as `${base}::${profile}`.
      const BASES = [
        'papers-v1',
        'app_cover_settings',
        'devices',
        'paperSizes',
        'job-defaults',
        'imp_profiles',
        'imp_active_profile',
        'app_lang',
      ];
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (!k) continue;
        if (BASES.includes(k) || BASES.some(b => k.startsWith(`${b}::`))) {
          toRemove.push(k);
        }
      }
      toRemove.forEach(k => window.localStorage.removeItem(k));
    } catch {
      /* ignore */
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-background text-foreground">
        <div className="max-w-md w-full space-y-4 rounded-lg border p-6">
          <h1 className="text-xl font-semibold">Something went wrong</h1>
          <p className="text-sm text-muted-foreground font-mono break-words">
            {this.state.error?.message ?? 'Unknown error'}
          </p>
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => window.location.reload()}
              className="px-3 py-2 text-sm rounded-md border hover:bg-muted"
            >
              Reload
            </button>
            <button
              onClick={this.resetSavedData}
              className="px-3 py-2 text-sm rounded-md bg-primary text-primary-foreground hover:opacity-90"
            >
              Reset saved data & reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;