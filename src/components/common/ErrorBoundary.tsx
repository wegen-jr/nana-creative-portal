"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
  onRetry?: () => void;
  title?: string;
  description?: string;
  homeHref?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (process.env.NODE_ENV !== "production") {
      console.error("Portal module boundary caught error:", error, info);
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      prevProps.resetKey !== undefined &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false });
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false });
    if (this.props.onRetry) {
      this.props.onRetry();
    }
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] w-full flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-md rounded-3xl bg-bg-surface border border-border-subtle p-7 sm:p-9 shadow-xl text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0B3B24] text-[#8CC63F] flex items-center justify-center shadow-md border border-[#8CC63F]/30">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold uppercase tracking-wider">
                Temporary Display Issue
              </span>
              <h2 className="text-xl font-extrabold text-text-primary tracking-tight">
                {this.props.title || "We hit a snag loading this view"}
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                {this.props.description ||
                  "The rest of your workspace is unaffected. Please retry loading this section or return to the overview."}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleRetry}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0B3B24] hover:bg-[#8CC63F] text-white hover:text-[#0B3B24] font-bold text-xs tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
              </button>

              <Link
                href={this.props.homeHref || "/admin"}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-border-subtle bg-bg-app hover:bg-border-subtle/50 text-text-primary font-bold text-xs transition-colors flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4 text-[#8CC63F]" />
                <span>Go to Overview</span>
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
