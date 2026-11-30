import { Skeleton } from '@/components/ui/skeleton';

const ROWS = ['w-40', 'w-56', 'w-32', 'w-48', 'w-36'];

/**
 * Stands in for the request log while its first page loads. Same row grid as
 * `RequestList`, so nothing shifts when the real rows replace it.
 */
export function RequestListSkeleton() {
  return (
    <div role="status" aria-busy="true" className="py-1">
      <span className="sr-only">Loading requests</span>
      {ROWS.map((width) => (
        <div
          key={width}
          aria-hidden="true"
          className="grid grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 px-4 py-2"
        >
          <Skeleton className="row-span-2 h-5 w-11 self-start bg-border" />
          <Skeleton className={`h-3.5 max-w-full bg-border ${width}`} />
          <Skeleton className="h-3.5 w-14 bg-border" />
          <Skeleton className="col-span-2 col-start-2 h-3 w-24 bg-border" />
        </div>
      ))}
    </div>
  );
}
