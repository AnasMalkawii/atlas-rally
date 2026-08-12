import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Card } from '@/components/ui';

interface Props {
  children: ReactNode;
  /** Shown instead of the default panel, e.g. to keep a map area sized. */
  fallback?: ReactNode;
  /** Identifies which part of the app failed, in the logged message. */
  label?: string;
}

interface State {
  error: Error | null;
}

/**
 * Stops one broken subtree from blanking the whole game.
 *
 * Used around the two risky areas in particular: MapLibre and MapillaryJS both
 * touch WebGL, and a driver-level failure there should cost the player a round,
 * not the match.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[Atlas Rally${this.props.label ? `: ${this.props.label}` : ''}]`, error, info);
  }

  private reset = () => this.setState({ error: null });

  override render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    return (
      <div className="flex min-h-[50vh] items-center justify-center p-6">
        <Card strong className="max-w-md text-center">
          <div className="mb-3 text-4xl">🧭</div>
          <h2 className="mb-2 text-xl font-bold text-white">We lost the signal</h2>
          <p className="mb-5 text-sm text-slate-400">
            Something broke while rendering this screen. Your place in the match is safe on the
            server - reloading should put you right back where you were.
          </p>
          <p className="mb-5 rounded-lg bg-abyss-950/60 p-3 text-left font-mono text-xs break-words text-slate-500">
            {this.state.error.message}
          </p>
          <div className="flex justify-center gap-3">
            <Button variant="secondary" onClick={this.reset}>
              Try again
            </Button>
            <Button onClick={() => window.location.reload()}>Reload</Button>
          </div>
        </Card>
      </div>
    );
  }
}
