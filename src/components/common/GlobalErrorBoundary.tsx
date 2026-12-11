/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * RIDING.ao - Global Error Boundary & Exception Recovery
 * 
 * Intercepta qualquer falha inesperada na árvore de componentes React,
 * previne tela branca, exibe diagnóstico amigável e fornece mecanismos
 * de auto-recuperação (recarregar estado, limpar cache, retornar à tela segura).
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';
import {
  AlertTriangle,
  RotateCcw,
  Home,
  Trash2,
  Copy,
  Check,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Activity,
  Sparkles
} from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  errorId: string;
  timestamp: string;
  showTechnicalDetails: boolean;
  copied: boolean;
}

export class GlobalErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      errorId: '',
      timestamp: '',
      showTechnicalDetails: false,
      copied: false,
    };
  }

  public static getDerivedStateFromError(error: Error): Partial<State> {
    const errorId = `err_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    return {
      hasError: true,
      error,
      errorId,
      timestamp: new Date().toISOString(),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[RIDING Global Error Boundary] Uncaught runtime exception:', error, errorInfo);
    this.setState({ errorInfo });

    // Envia telemetria de erro para auditoria se disponível
    try {
      if (typeof window !== 'undefined' && (window as any).__RIDING_TELEMETRY__) {
        (window as any).__RIDING_TELEMETRY__.logError({
          message: error.message,
          stack: error.stack,
          componentStack: errorInfo.componentStack,
          timestamp: new Date().toISOString(),
        });
      }
    } catch {
      // Ignora falha de telemetria
    }
  }

  private handleRetry = () => {
    if (this.props.onReset) {
      this.props.onReset();
    }
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      errorId: '',
      timestamp: '',
      showTechnicalDetails: false,
      copied: false,
    });
  };

  private handleClearCacheAndReload = () => {
    try {
      sessionStorage.clear();
      localStorage.removeItem('riding_cached_state');
      localStorage.removeItem('riding_last_session');
    } catch {
      // ignore storage errors
    }
    window.location.href = '/';
  };

  private handleNavigateHome = () => {
    window.location.href = '/passenger';
  };

  private handleCopyDiagnostics = () => {
    const report = {
      errorId: this.state.errorId,
      timestamp: this.state.timestamp,
      message: this.state.error?.message,
      stack: this.state.error?.stack,
      componentStack: this.state.errorInfo?.componentStack,
      userAgent: navigator.userAgent,
      url: window.location.href,
    };

    navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    this.setState({ copied: true });
    setTimeout(() => this.setState({ copied: false }), 2500);
  };

  public render() {
    if (this.state.hasError) {
      const { fallbackTitle = 'Ocorreu um Erro Inesperado no Aplicativo' } = this.props;
      const { error, errorInfo, errorId, timestamp, showTechnicalDetails, copied } = this.state;

      return (
        <div className="min-h-screen w-full bg-neutral-950 text-neutral-100 flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
          <div className="max-w-xl w-full bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
            {/* Top Badge & Icon */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="p-3 rounded-2xl bg-amber-500/20 text-[#FFC107] border border-amber-500/30">
                  <AlertTriangle className="w-6 h-6" />
                </span>
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#FFC107] font-bold tracking-wider">
                    TRATAMENTO GLOBAL DE EXCEÇÃO
                  </span>
                  <h1 className="text-lg sm:text-xl font-bold text-white leading-tight">
                    {fallbackTitle}
                  </h1>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] font-mono font-bold">
                {errorId || 'ERR-CAPTURED'}
              </span>
            </div>

            {/* User Friendly Explanation */}
            <div className="p-4 rounded-2xl bg-neutral-950/80 border border-neutral-800 space-y-2">
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                O sistema de proteção global da <strong>RIDING.ao</strong> isolou a falha com sucesso para impedir o encerramento do aplicativo e proteger seus dados.
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-400 font-mono pt-1">
                <span>Timestamp: <strong className="text-white">{timestamp || new Date().toISOString()}</strong></span>
              </div>
            </div>

            {/* Primary Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                onClick={this.handleRetry}
                className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#005A2B] hover:bg-[#007036] text-white text-xs font-bold shadow-lg shadow-emerald-950/40 transition-all active:scale-95"
              >
                <RotateCcw className="w-4 h-4 text-[#FFC107]" />
                <span>Tentar Novamente</span>
              </button>

              <button
                onClick={this.handleNavigateHome}
                className="flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold border border-neutral-700 transition-all active:scale-95"
              >
                <Home className="w-4 h-4 text-emerald-400" />
                <span>Ir para Portal do Passageiro</span>
              </button>
            </div>

            {/* Secondary Actions: Clear cache & Copy Diagnostic */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800 text-xs">
              <button
                onClick={this.handleClearCacheAndReload}
                className="flex items-center gap-1.5 text-neutral-400 hover:text-red-400 transition-colors py-1 px-2 rounded-lg hover:bg-neutral-800/50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpar Cache & Reiniciar</span>
              </button>

              <button
                onClick={this.handleCopyDiagnostics}
                className="flex items-center gap-1.5 text-neutral-400 hover:text-[#FFC107] transition-colors py-1 px-2 rounded-lg hover:bg-neutral-800/50 font-mono text-[11px]"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Diagnóstico Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Diagnóstico</span>
                  </>
                )}
              </button>
            </div>

            {/* Collapsible Technical Details for Admins & Developers */}
            <div className="space-y-2 pt-1">
              <button
                onClick={() => this.setState({ showTechnicalDetails: !showTechnicalDetails })}
                className="flex items-center justify-between w-full p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80 text-xs font-mono text-neutral-400 hover:text-neutral-200 transition-all"
              >
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                  <span>Detalhes Técnicos do Erro</span>
                </div>
                {showTechnicalDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {showTechnicalDetails && (
                <div className="p-4 rounded-2xl bg-black/90 border border-neutral-800 font-mono text-[11px] text-red-300 space-y-2 overflow-x-auto max-h-[220px]">
                  <p className="font-bold text-red-400">Mensagem: {error?.message || 'Erro Desconhecido'}</p>
                  {error?.stack && (
                    <div className="text-[10px] text-neutral-400 whitespace-pre-wrap leading-relaxed">
                      {error.stack}
                    </div>
                  )}
                  {errorInfo?.componentStack && (
                    <div className="text-[10px] text-amber-400/80 whitespace-pre-wrap leading-relaxed pt-2 border-t border-neutral-800">
                      Component Stack:
                      {errorInfo.componentStack}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
