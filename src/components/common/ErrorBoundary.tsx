import React, { Component, ErrorInfo, ReactNode } from "react";
import { ShieldAlert, RefreshCw, ChevronLeft } from "lucide-react";

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    // Update state so the next render will show the fallback UI.
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Unhandled error caught by ErrorBoundary:", error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-center">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-xl space-y-6">
            <div className="w-16 h-16 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-center mx-auto text-red-500 shadow-sm animate-pulse">
              <ShieldAlert size={32} className="stroke-[2]" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-black text-slate-950 font-display tracking-tight">
                Something went wrong
              </h1>
              <p className="text-xs text-slate-500 font-bold uppercase tracking-wider leading-none">
                But your local report data is safe
              </p>
              <p className="text-xs text-slate-400 font-medium leading-relaxed max-w-sm mx-auto pt-2">
                FixMyStreet utilizes localized offline-first architecture. Any pending drafts in your queue are stored securely in local IndexedDB.
              </p>
            </div>

            <div className="pt-2">
              <button
                onClick={this.handleReset}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs py-3.5 px-6 rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
              >
                <RefreshCw size={14} className="stroke-[2.5]" />
                Refresh Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
