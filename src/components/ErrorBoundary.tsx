import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Bhasha Deep Uncaught Error Boundary Catch:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen bg-[#070F14] text-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans">
          <div className="max-w-lg w-full bg-[#0D1B22] border border-amber-500/30 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-100 tracking-tight">
                  अनुवाद प्रणाली में अस्थायी बाधा (System Interruption)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  भाषा दीप सुरक्षा प्रणाली ने एक अप्रत्याशित रनटाइम त्रुटि को पकड़ लिया है।
                </p>
              </div>
            </div>

            {this.state.error && (
              <div className="bg-[#050A0E] border border-red-500/30 rounded-xl p-3.5 text-xs font-mono text-red-300 overflow-x-auto max-h-32 custom-scrollbar">
                {this.state.error.toString()}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                onClick={this.handleReset}
                className="w-full sm:flex-1 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>पुनः प्रयास करें (Retry)</span>
              </button>
              <button
                onClick={this.handleReload}
                className="w-full sm:flex-1 py-2.5 px-4 bg-[#142630] hover:bg-[#1C323F] border border-amber-500/30 text-slate-200 font-semibold rounded-xl transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>पृष्ठ रिफ्रेश करें</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
