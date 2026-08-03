/**
 * ErrorBoundary — isolates render crashes so a single broken section
 * cannot blank the entire hub page.
 *
 * Usage:
 *   <ErrorBoundary>
 *     <SomeComplexComponent />
 *   </ErrorBoundary>
 *
 * Optional props:
 *   fallback — custom fallback node (defaults to the "temporarily unavailable" strip)
 *   label    — section name shown in the default fallback and in console.error
 */

import React, { Component, ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  /** Human-readable section name for the default fallback message and console output */
  label?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const label = this.props.label ?? "hub section";
    console.error(`[ErrorBoundary] "${label}" crashed — rendering fallback.`, error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      const label = this.props.label ?? "This section";

      return (
        <div
          role="alert"
          data-testid="error-boundary-fallback"
          className="flex items-center justify-center py-10 px-6 text-center"
        >
          <p className="text-sm text-muted-foreground">
            {label} is temporarily unavailable.
          </p>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
