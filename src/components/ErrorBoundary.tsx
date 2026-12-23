import React from "react";

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F7F9] text-[#111827] px-6">
          <div className="max-w-lg w-full bg-white border border-[#E5E7EB] rounded-lg p-6">
            <h1 className="text-[18px] font-bold text-[#111827]">Something went wrong</h1>
            <p className="text-[14px] text-[#4B5563] mt-2 leading-relaxed">
              The app encountered an unexpected error while loading. Reload the page to try again.
            </p>
            <pre className="mt-4 p-3 bg-[#F9FAFB] border border-[#E5E7EB] rounded-md text-[12px] font-mono text-[#991B1B] overflow-x-auto whitespace-pre-wrap">
              {this.state.error.message}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] rounded-md hover:bg-[#1D4ED8] transition-colors"
            >
              Reload page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
