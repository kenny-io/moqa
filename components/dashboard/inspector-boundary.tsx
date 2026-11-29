'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ArrowLeft, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface InspectorBoundaryProps {
  /** Changing this (a different endpoint) clears a caught error. */
  resetKey: string;
  /** Offered below `lg`, where the failed inspector's own back button is gone. */
  onBack?: () => void;
  children: ReactNode;
}

interface InspectorBoundaryState {
  error: Error | null;
}

/**
 * Keeps the dashboard shell usable if the inspector throws while rendering:
 * the endpoint list, create and delete keep working, and the main pane says
 * what happened instead of the whole route going blank.
 */
export class InspectorBoundary extends Component<
  InspectorBoundaryProps,
  InspectorBoundaryState
> {
  state: InspectorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): InspectorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Inspector failed to render', error, info.componentStack);
  }

  componentDidUpdate(previous: InspectorBoundaryProps) {
    if (previous.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div
        role="alert"
        className="flex h-full items-center justify-center overflow-y-auto px-4 py-10 sm:px-6"
      >
        <div className="w-full max-w-sm">
          <h1 className="text-lg font-semibold text-foreground">
            This endpoint could not be displayed
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Something went wrong while rendering its requests. The endpoint
            itself is unaffected and keeps capturing traffic.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => this.setState({ error: null })}>
              <RotateCw aria-hidden="true" className="h-4 w-4" />
              Try again
            </Button>
            {this.props.onBack && (
              <Button variant="ghost" className="lg:hidden" onClick={this.props.onBack}>
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                All endpoints
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
