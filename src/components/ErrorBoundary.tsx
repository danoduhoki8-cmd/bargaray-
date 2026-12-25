import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'ئاریشەیەک چێبوو.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#0C0E12] px-6 text-center text-[#F4F2EE]" dir="rtl">
          <div className="max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#15181E] p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-[#E5A93C]">
              <AlertTriangle size={24} />
            </div>
            <h1 className="font-display text-xl font-bold">ببورە، ئاریشەیەک چێبوو</h1>
            <p className="text-sm leading-relaxed text-[#9BA3B0]">
              تکایە پەڕێ دووبارە ڤەکە. زانیاریێن تە یێن پاراستی دێ وەک خو مینن.
            </p>
            {this.state.message && (
              <p
                className="max-h-24 overflow-auto rounded-lg border border-white/10 bg-[#0C0E12] px-3 py-2 font-mono text-[11px] text-[#9BA3B0] break-all"
                dir="ltr"
              >
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#E5A93C] px-6 py-2.5 text-sm font-semibold text-[#0C0E12] transition-colors hover:bg-[#F0BA52]"
            >
              <RefreshCw size={16} />
              دووبارە ڤەکرن
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
