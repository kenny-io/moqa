import { cn } from '@/lib/utils';

/**
 * A quiet, left-aligned empty state. It names what is missing and says what to
 * do next; it is plain text on the pane, not a card inside a card.
 */
export function EmptyState({
  title,
  children,
  className,
}: {
  title: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-1 flex-col justify-center p-6 sm:p-8', className)}>
      <div className="max-w-2xl">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {children && (
          <div className="mt-1.5 space-y-4 text-sm text-muted-foreground [&>p]:max-w-md">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
