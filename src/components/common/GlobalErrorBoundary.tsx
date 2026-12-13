/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { ErrorInfo, ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  compact?: boolean;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

const CHUNK_RETRY_STORAGE_KEY = 'riding_chunk_retry_ts';

function isChunkLoadFailure(error: Error): boolean {
  const msg = `${error?.name || ''} ${error?.message || ''}`.toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('loading chunk') ||
    msg.includes('chunkloaderror') ||
    msg.includes('error loading dynamically imported module')
  );
}

export class GlobalErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[RIDING.ao Runtime Exception]:', error, errorInfo);

    if (typeof window !== 'undefined' && isChunkLoadFailure(error)) {
      try {
        const lastRetry = Number(window.sessionStorage.getItem(CHUNK_RETRY_STORAGE_KEY) || '0');
        const now = Date.now();
        if (!lastRetry || now - lastRetry > 10000) {
          window.sessionStorage.setItem(CHUNK_RETRY_STORAGE_KEY, String(now));
          window.location.reload();
          return;
        }
      } catch {
        // Ignore sessionStorage restrictions
      }
    }
  }

  private handleReload = () => {
    if (this.props.onReset) {
      this.props.onReset();
    }
    this.setState({ hasError: false, error: null });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleGoHome = () => {
    if (this.props.onReset) {
      this.props.onReset();
    }
    this.setState({ hasError: false, error: null });
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.compact) {
        return null;
      }

      const { fallbackTitle = 'Não foi possível carregar esta vista' } = this.props;

      return (
        <div className="min-h-screen w-full bg-neutral-950 text-neutral-100 flex items-center justify-center px-6 font-sans">
          <div className="w-full max-w-sm text-center space-y-6">
            <div className="mx-auto w-10 h-10 rounded-xl bg-[#005A2B] flex items-center justify-center">
              <span className="text-base font-black italic tracking-tighter text-[#FFC107] font-mono select-none">
                R
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="text-lg font-semibold text-white tracking-tight text-balance">
                {fallbackTitle}
              </h1>
              <p className="text-sm text-neutral-400">
                Recarregue a página para continuar.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full h-11 px-5 rounded-xl bg-[#005A2B] hover:bg-[#047038] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-[#FFC107]" />
                <span>Recarregar</span>
              </button>

              <button
                type="button"
                onClick={this.handleGoHome}
                className="text-xs text-neutral-400 hover:text-white transition-colors"
              >
                Voltar ao início
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
