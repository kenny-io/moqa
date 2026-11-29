'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Lock, Trash2 } from 'lucide-react';
import type { WebhookEndpoint } from '@/lib/types';
import { useMoqaStore } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { useCopy } from '@/components/moqa/primitives';
import { DeleteWebhookDialog } from '@/components/delete-webhook-dialog';
import { describeAge, requestCountLabel } from '@/components/dashboard/logic';
import { cn } from '@/lib/utils';

/** DOM id of a row's primary button, so the page can return focus to it. */
export function endpointRowId(id: string) {
  return `endpoint-row-${id}`;
}

/** Re-renders on an interval so relative ages do not go stale. */
function useAgeTick(ms = 30_000) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
}

/** Row actions grow to a comfortable tap size where there is no hover. */
const TOUCH_TARGET = '[@media(hover:none)]:h-9 [@media(hover:none)]:w-9';

interface WebhookListProps {
  endpoints: WebhookEndpoint[];
  selectedId: string | null;
  onSelect: (endpoint: WebhookEndpoint) => void;
  /** Called after an endpoint has been removed from the store. */
  onDeleted?: (endpoint: WebhookEndpoint) => void;
  /** Called when the last endpoint was deleted and no row is left to focus. */
  onEmptied?: () => void;
}

export function WebhookList({
  endpoints,
  selectedId,
  onSelect,
  onDeleted,
  onEmptied,
}: WebhookListProps) {
  const { requestCountFor } = useMoqaStore();
  const listRef = useRef<HTMLUListElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<WebhookEndpoint | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTrigger, setDeleteTrigger] = useState<HTMLElement | null>(null);
  useAgeTick();

  /** After a delete the trigger is gone, so focus lands on a surviving row. */
  const focusAfterDelete = () => {
    const list = listRef.current;
    const next =
      list?.querySelector<HTMLElement>('[data-row-primary][aria-current="true"]') ??
      list?.querySelector<HTMLElement>('[data-row-primary]');
    if (next) next.focus();
    else onEmptied?.();
  };

  return (
    <>
      {endpoints.length > 0 && (
        <ul ref={listRef} className="flex flex-col gap-0.5">
          {endpoints.map((endpoint) => (
            <EndpointRow
              key={endpoint.id}
              endpoint={endpoint}
              selected={endpoint.id === selectedId}
              requestCount={requestCountFor(endpoint.id)}
              onSelect={onSelect}
              onRequestDelete={(target, trigger) => {
                setDeleteTarget(target);
                setDeleteTrigger(trigger);
                setDeleteOpen(true);
              }}
            />
          ))}
        </ul>
      )}

      {deleteTarget && (
        <DeleteWebhookDialog
          key={deleteTarget.id}
          webhook={deleteTarget}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          onDeleted={onDeleted}
          trigger={deleteTrigger}
          onFocusAfterDelete={focusAfterDelete}
        />
      )}
    </>
  );
}

function EndpointRow({
  endpoint,
  selected,
  requestCount,
  onSelect,
  onRequestDelete,
}: {
  endpoint: WebhookEndpoint;
  selected: boolean;
  /** `null` while the total is not known; nothing is shown for it then. */
  requestCount: number | null;
  onSelect: (endpoint: WebhookEndpoint) => void;
  onRequestDelete: (endpoint: WebhookEndpoint, trigger: HTMLElement) => void;
}) {
  const { copied, copy } = useCopy();
  // Read the clock per render; `useAgeTick` in the list keeps it moving.
  const age = describeAge(endpoint.created_at, Date.now());
  const path = `/api/webhook/${endpoint.id}`;
  const requestsLabel = requestCount === null ? null : requestCountLabel(requestCount);

  return (
    <li
      className={cn(
        'group relative rounded-lg border transition-colors duration-150 ease-instrument',
        selected
          ? 'border-border bg-panel'
          : 'border-transparent hover:bg-border/50'
      )}
    >
      {/* Selection signal: a 2px accent rail, drawn rather than bordered. */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute bottom-2.5 left-0 top-2.5 w-0.5 rounded-full bg-accent transition-opacity duration-150 ease-instrument',
          selected ? 'opacity-100' : 'opacity-0'
        )}
      />

      <button
        type="button"
        id={endpointRowId(endpoint.id)}
        data-row-primary=""
        aria-current={selected ? 'true' : undefined}
        onClick={() => onSelect(endpoint)}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left [@media(hover:none)]:pr-[5.5rem]"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                'truncate text-sm font-medium',
                selected ? 'text-foreground' : 'text-foreground/90'
              )}
            >
              {endpoint.name}
            </span>
            {endpoint.is_private && (
              <span className="shrink-0" title="Private endpoint">
                <Lock aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                <span className="sr-only">, private endpoint</span>
              </span>
            )}
          </span>
          <span
            aria-hidden="true"
            className="mono mt-0.5 block truncate text-xs text-muted-foreground"
          >
            {path}
          </span>
        </span>

        <span className="sr-only">
          {requestsLabel ? `, ${requestsLabel}` : ''}
          {age ? `, created ${age.long}` : ''}
        </span>

        {/* Meta column. Yields to the row actions on hover and keyboard focus. */}
        <span
          aria-hidden="true"
          className="mono flex shrink-0 flex-col items-end text-xs text-muted-foreground transition-opacity duration-150 ease-instrument [@media(hover:hover)]:group-hover:opacity-0 [@media(hover:hover)]:group-[&:has(:focus-visible)]:opacity-0"
        >
          {requestsLabel !== null && (
            <span title={requestsLabel}>{requestCount} req</span>
          )}
          {age && (
            <time
              dateTime={endpoint.created_at}
              title={`Created ${age.long}`}
              className="mt-0.5"
              suppressHydrationWarning
            >
              {age.short}
            </time>
          )}
        </span>
      </button>

      {/* Siblings of the row button, never nested inside it. Always visible on
          touch; revealed by hover or keyboard focus where hover exists. */}
      <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5 transition-opacity duration-150 ease-instrument group-[&:has(:focus-visible)]:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Copy URL for ${endpoint.name}`}
          title="Copy URL"
          className={TOUCH_TARGET}
          onClick={() =>
            void copy(`${window.location.origin}${path}`, 'Endpoint URL copied')
          }
        >
          {copied ? (
            <Check aria-hidden="true" className="h-4 w-4 text-post-fg" />
          ) : (
            <Copy aria-hidden="true" className="h-4 w-4" />
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${endpoint.name}`}
          title="Delete endpoint"
          className={cn('hover:text-destructive', TOUCH_TARGET)}
          onClick={(event) => onRequestDelete(endpoint, event.currentTarget)}
        >
          <Trash2 aria-hidden="true" className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}
