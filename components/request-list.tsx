'use client';

import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import type { WebhookRequest } from '@/lib/types';
import { MethodBadge } from '@/components/moqa/method-badge';
import { nextRowIndex, requestSummary, rowDateLabel } from '@/components/inspector/logic';
import { LANDING_WINDOW_MS } from '@/lib/store';
import { cn } from '@/lib/utils';

export function requestRowId(requestId: string) {
  return `request-row-${requestId}`;
}

interface RequestListProps {
  requests: WebhookRequest[];
  selectedId: string | null;
  /** Ids that landed moments ago (from the store) — these rows highlight. */
  freshIds: string[];
  onSelect: (requestId: string) => void;
  className?: string;
}

/**
 * The request log: dense, scannable, newest first. Each row is a button, the
 * selected one carries `aria-current`.
 *
 * The whole log is one Tab stop (a roving tabindex): Tab lands on the selected
 * row, or the first when none is; Up/Down/Home/End move between rows; Enter or
 * Space opens the focused one. A log grows with every arrival, and a Tab stop
 * per row would put the rest of the page ever further away.
 */
export function RequestList({
  requests,
  selectedId,
  freshIds,
  onSelect,
  className,
}: RequestListProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const tabStopId = requests.some((r) => r.id === selectedId)
    ? selectedId
    : (requests[0]?.id ?? null);
  // Read once per render: arrivals re-render the log, which keeps it current.
  const now = Date.now();

  const handleKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const rows = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('[data-request-row]') ?? []
    );
    const current = rows.findIndex((row) => row === document.activeElement);
    if (current === -1) return;
    const next = nextRowIndex(event.key, current, rows.length);
    if (next === null) return;
    // Handled even at either end, so the keys never scroll the page instead.
    event.preventDefault();
    rows[next].focus();
  };

  return (
    <ul
      ref={listRef}
      role="list"
      aria-label="Captured requests"
      onKeyDown={handleKeyDown}
      className={cn('py-1', className)}
    >
      {requests.map((request) => (
        <RequestRow
          key={request.id}
          request={request}
          selected={request.id === selectedId}
          tabStop={request.id === tabStopId}
          fresh={freshIds.includes(request.id)}
          now={now}
          onSelect={onSelect}
        />
      ))}
    </ul>
  );
}

function RequestRow({
  request,
  selected,
  tabStop,
  fresh,
  now,
  onSelect,
}: {
  request: WebhookRequest;
  selected: boolean;
  /** The one row in the log that Tab lands on. */
  tabStop: boolean;
  fresh: boolean;
  now: number;
  onSelect: (requestId: string) => void;
}) {
  // Decided once, when the row mounts: the highlight belongs to the moment a
  // request lands. The store only calls an id fresh for that moment, so a row
  // that is re-mounted later (coming back from the detail view, switching
  // endpoints) does not replay it. Arrival is judged by the store's clock, not
  // by the request's timestamp: live, that is stamped by a server whose clock
  // need not agree with this browser's.
  const [landing, setLanding] = useState(fresh);

  // Timed rather than tied to `animationend`: while the log is hidden (the
  // detail view on a small screen) the animation never runs, and the highlight
  // must not fire late when the log comes back.
  useEffect(() => {
    if (!landing) return;
    const timer = setTimeout(() => setLanding(false), LANDING_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [landing]);

  const received = new Date(request.timestamp);
  const dateLabel = rowDateLabel(received.getTime(), now);

  return (
    <li>
      <button
        type="button"
        id={requestRowId(request.id)}
        data-request-row=""
        tabIndex={tabStop ? 0 : -1}
        aria-current={selected ? 'true' : undefined}
        onClick={() => onSelect(request.id)}
        className={cn(
          'group relative grid w-full grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 px-4 py-2 text-left',
          'transition-colors duration-150 ease-instrument focus-visible:-outline-offset-2',
          // Selection is signalled by a 2px accent rail, not a coloured border.
          'before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:rounded-full before:bg-accent before:opacity-0 before:transition-opacity before:duration-150',
          selected ? 'bg-inset before:opacity-100' : 'hover:bg-inset/70'
        )}
      >
        {landing && (
          <span
            aria-hidden="true"
            className="animate-request-land pointer-events-none absolute inset-0"
          />
        )}
        <span className="relative row-span-2 self-start pt-px">
          <MethodBadge method={request.method} />
        </span>
        <span
          className={cn(
            'mono relative truncate text-xs',
            selected ? 'text-foreground' : 'text-foreground/90'
          )}
        >
          {requestSummary(request)}
        </span>
        <time
          dateTime={request.timestamp}
          title={format(received, 'd MMM yyyy, HH:mm:ss')}
          suppressHydrationWarning
          className="mono relative text-xs text-muted-foreground"
        >
          {format(received, 'HH:mm:ss')}
        </time>
        <span className="mono relative col-start-2 truncate text-2xs text-muted-foreground">
          {request.source_ip}
        </span>
        {/* Only rows from another day carry a date; today's show the time alone.
            Always rendered so server and client markup agree across timezones. */}
        <span
          suppressHydrationWarning
          className="mono relative text-right text-2xs text-muted-foreground"
        >
          {dateLabel ?? ''}
        </span>
      </button>
    </li>
  );
}
