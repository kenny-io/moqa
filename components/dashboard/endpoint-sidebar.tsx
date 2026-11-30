'use client';

import { forwardRef } from 'react';
import { FlaskConical, Plus } from 'lucide-react';
import type { WebhookEndpoint } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { PanelHeader, PanelTitle } from '@/components/moqa/primitives';
import { WebhookList } from '@/components/webhook-list';
import { EndpointListSkeleton } from '@/components/dashboard/skeletons';
import { useMoqaStore } from '@/lib/store';
import { cn } from '@/lib/utils';

interface EndpointSidebarProps {
  endpoints: WebhookEndpoint[];
  selectedId: string | null;
  onSelect: (endpoint: WebhookEndpoint) => void;
  onCreate: React.MouseEventHandler<HTMLButtonElement>;
  /** The last endpoint was deleted, so no row is left to take focus. */
  onEmptied?: () => void;
  /** The session or the endpoint list is still loading. */
  loading?: boolean;
  /** The list failed to load: zero rows is then not "no endpoints". */
  unavailable?: boolean;
  className?: string;
}

/**
 * App chrome: sits on the surface, one step off the content panel beside it.
 * The ref points at the "New endpoint" button so the page can focus it.
 */
export const EndpointSidebar = forwardRef<HTMLButtonElement, EndpointSidebarProps>(
  function EndpointSidebar(
    {
      endpoints,
      selectedId,
      onSelect,
      onCreate,
      onEmptied,
      loading = false,
      unavailable = false,
      className,
    },
    createButtonRef
  ) {
    const { mode } = useMoqaStore();

    return (
      <aside
        aria-label="Endpoints"
        className={cn('min-h-0 flex-col bg-surface lg:border-r lg:border-border', className)}
      >
        <PanelHeader className="shrink-0 pr-3">
          <div className="flex items-baseline gap-2">
            <PanelTitle>Endpoints</PanelTitle>
            {!loading && !unavailable && (
              <span className="mono text-xs text-muted-foreground">{endpoints.length}</span>
            )}
          </div>
          <Button
            ref={createButtonRef}
            size="sm"
            onClick={onCreate}
            disabled={loading || unavailable}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            New endpoint
          </Button>
        </PanelHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {/* Always mounted: it owns the delete dialog, which must be able to
              finish closing after the last endpoint is gone. */}
          <WebhookList
            endpoints={endpoints}
            selectedId={selectedId}
            onSelect={onSelect}
            onEmptied={onEmptied}
          />
          {loading ? (
            <EndpointListSkeleton />
          ) : (
            endpoints.length === 0 &&
            !unavailable && (
              <p className="px-2 py-3 text-sm text-muted-foreground">No endpoints yet.</p>
            )
          )}
        </div>

        {/* Demo mode has no backend. Say so once, quietly. */}
        {mode === 'demo' && (
          <p className="flex shrink-0 items-center gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <FlaskConical aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>
              <span className="font-medium text-foreground">Demo data</span>
              {' · '}simulated traffic
            </span>
          </p>
        )}
      </aside>
    );
  }
);
