import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) friendly = parsed.error;
      } catch {
        // Keep raw message if not JSON
      }
      return (
        <div className="min-h-[100dvh] bg-[#EFE9DC] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#FFFDF9] border-2 border-[#CFC5B4] shadow-xl p-6 text-center">
            <h1 className="font-display text-xl font-bold text-[#141816]">
              Connection Interrupted
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-[#4C524E] break-words">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 min-h-[42px] px-5 py-2 rounded-xl bg-[#2F6B4F] text-white text-sm font-bold hover:bg-[#275A42] cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
