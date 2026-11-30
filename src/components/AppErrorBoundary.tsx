import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportError } from '@/lib/monitoring';

type State = { failed: boolean };

/** Reloads once when a new deployment removed the code chunk this tab was still using. */
function isStaleChunkError(error: unknown) {
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i.test(String((error as Error)?.message ?? error));
}

/** Last-resort screen when a page crashes: reports the error and offers a reload. */
export default class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (isStaleChunkError(error) && !sessionStorage.getItem('kelyani:chunk-reload')) {
      sessionStorage.setItem('kelyani:chunk-reload', '1');
      window.location.reload();
      return;
    }
    reportError(error, { componentStack: info.componentStack });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[#F4EBDD] p-6 text-[#2B1A12]">
        <div className="w-full max-w-sm rounded-3xl bg-[#FBF7F0] p-6 text-center shadow-[0_18px_40px_rgba(74,44,29,0.12)]">
          <h1 className="text-lg font-semibold">Un problème est survenu</h1>
          <p className="mt-2 text-sm text-[#7A6556]">L’erreur a été signalée à notre équipe. Rechargez la page pour continuer.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 min-h-[48px] w-full rounded-2xl bg-[#4A2C1D] text-sm font-semibold text-[#FBF7F0]"
          >
            Recharger
          </button>
        </div>
      </main>
    );
  }
}

/**
 * Error boundary for one page of the workspace: the header and the bottom bar stay usable
 * and the page can be retried without reloading the whole app.
 */
export class PageErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(error, { componentStack: info.componentStack, scope: 'page' });
  }

  componentDidUpdate(previous: { resetKey: string }) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto mt-10 w-full max-w-sm rounded-3xl bg-[#FBF7F0] p-6 text-center text-[#2B1A12] shadow-[0_18px_40px_rgba(74,44,29,0.12)]">
        <h2 className="text-base font-semibold">Cette page n’a pas pu s’afficher</h2>
        <p className="mt-2 text-sm text-[#7A6556]">L’erreur a été signalée à notre équipe. Vos données ne sont pas perdues.</p>
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          className="mt-5 min-h-[48px] w-full rounded-2xl bg-[#4A2C1D] text-sm font-semibold text-[#FBF7F0]"
        >
          Réessayer
        </button>
      </div>
    );
  }
}
