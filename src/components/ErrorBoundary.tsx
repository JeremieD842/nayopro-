import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { getSiteTranslations } from '../lib/translations/index.ts';
import type { AppLanguage } from '../types.ts';

function getStoredErrorLang(): AppLanguage {
  try {
    const ls = typeof window !== 'undefined' ? window.localStorage?.getItem('nayopro_user_lang_choice') : null;
    if (ls === 'ln' || ls === 'en' || ls === 'fr') return ls;
    if (typeof document !== 'undefined' && document.documentElement?.lang) {
      const dl = document.documentElement.lang;
      if (dl === 'ln' || dl === 'en' || dl === 'fr') return dl;
    }
  } catch {
    // ignore
  }
  return 'fr';
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const tr = getSiteTranslations(getStoredErrorLang());
    return {
      hasError: true,
      message: error?.message || tr.error_unexpected,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const tr = getSiteTranslations(getStoredErrorLang());
    let friendlyMessage = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string; path?: string };
      if (parsed?.error) {
        friendlyMessage = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
      }
    } catch {
      // plain text message
    }

    return (
      <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border-2 border-red-200 p-6 shadow-xl space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="font-display font-bold text-lg text-[#071A3E]">
            {tr.error_connection_title}
          </h2>
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 break-words">
            {friendlyMessage}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold hover:bg-[#0A2A5E]"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{tr.error_reload}</span>
          </button>
        </div>
      </div>
    );
  }
}
