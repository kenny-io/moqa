import { Skeleton } from '@/components/ui/skeleton';
import { RequestListSkeleton } from '@/components/inspector/request-list-skeleton';

const ROWS = ['w-32', 'w-40', 'w-28'];

/** The endpoint list while the session and the endpoints are still loading. */
export function EndpointListSkeleton() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-0.5">
      <span className="sr-only">Loading endpoints</span>
      {ROWS.map((width) => (
        <div
          key={width}
          aria-hidden="true"
          className="flex items-center gap-3 rounded-lg px-3 py-2.5"
        >
          <div className="min-w-0 flex-1">
            <Skeleton className={`h-4 max-w-full bg-border ${width}`} />
            <Skeleton className="mt-2 h-3 w-48 max-w-full bg-border" />
          </div>
          <Skeleton className="h-3 w-9 shrink-0 bg-border" />
        </div>
      ))}
    </div>
  );
}

/**
 * The main pane while loading: the inspector's own structure (title, URL
 * field, tab bar, log) in outline, so the dashboard loads into its layout
 * rather than into a spinner.
 */
export function InspectorSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div aria-hidden="true" className="shrink-0 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex h-8 items-center justify-between gap-3">
          <Skeleton className="h-5 w-44 max-w-full bg-border" />
          <Skeleton className="h-8 w-36 shrink-0 bg-border" />
        </div>
        <Skeleton className="mt-3 h-9 w-full max-w-3xl bg-border" />
      </div>
      <div
        aria-hidden="true"
        className="flex min-h-[48px] shrink-0 items-center gap-4 border-b border-border px-4 sm:px-5"
      >
        <Skeleton className="h-4 w-20 bg-border" />
        <Skeleton className="h-4 w-20 bg-border" />
      </div>
      <div className="min-h-0 w-full flex-1 overflow-hidden xl:w-[340px] xl:border-r xl:border-border">
        <RequestListSkeleton />
      </div>
    </div>
  );
}
