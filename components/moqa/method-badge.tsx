import { cn } from '@/lib/utils';

/**
 * HTTP method chip. The colour is data encoding — each pair clears 4.5:1 in
 * both themes. Pill radius is allowed here: the chip is under 28px tall.
 */

const METHOD_STYLES: Record<string, string> = {
  GET: 'bg-get text-get-fg',
  POST: 'bg-post text-post-fg',
  PUT: 'bg-put text-put-fg',
  PATCH: 'bg-patch text-patch-fg',
  DELETE: 'bg-delete text-delete-fg',
};

export function MethodBadge({
  method,
  className,
}: {
  method: string;
  className?: string;
}) {
  const key = method.toUpperCase();
  return (
    <span
      className={cn(
        'mono inline-flex h-5 shrink-0 items-center rounded-full px-2 text-2xs font-semibold uppercase tracking-wider',
        METHOD_STYLES[key] ?? 'bg-inset text-muted-foreground',
        className
      )}
    >
      {key}
    </span>
  );
}

/** Response status chip, grouped by 2xx / 3xx / 4xx / 5xx. */
export function StatusBadge({
  status,
  className,
}: {
  status: number;
  className?: string;
}) {
  const family =
    status >= 500
      ? 'bg-danger text-danger-fg'
      : status >= 400
        ? 'bg-warn text-warn-fg'
        : status >= 300
          ? 'bg-redirect text-redirect-fg'
          : 'bg-ok text-ok-fg';

  return (
    <span
      className={cn(
        'mono inline-flex h-5 shrink-0 items-center rounded-full px-2 text-2xs font-semibold tracking-wider',
        family,
        className
      )}
    >
      {status}
    </span>
  );
}
