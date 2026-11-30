import { CopyButton } from '@/components/moqa/primitives';
import { cn } from '@/lib/utils';

/**
 * A copyable command or payload block.
 *
 * Structure is a 1px border with no shadow, per DESIGN.md — it sits directly on
 * the page surface, never inside another card. The copy value is the raw code,
 * so the `$` prompt sigil is decoration and never lands in the clipboard.
 */
export function CodeBlock({
  code,
  label,
  prompt = false,
  className,
}: {
  code: string;
  label?: string;
  prompt?: boolean;
  className?: string;
}) {
  const lines = code.split('\n');

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border border-border bg-inset',
        className
      )}
    >
      {label ? (
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
          <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </span>
          <CopyButton value={code} message="Copied to clipboard" />
        </div>
      ) : (
        <div className="absolute right-1.5 top-1.5 z-10">
          <CopyButton value={code} message="Copied to clipboard" />
        </div>
      )}

      {/* The gutter lives on the wrapper, not the scroller: padding inside an
          overflow-x container sits at the end of the content, not at the edge,
          so a long line would otherwise slide under the copy button. */}
      <div className={label ? undefined : 'pr-10'}>
        <pre className="mono overflow-x-auto px-3 py-3 text-xs leading-relaxed text-foreground">
          <code>
            {prompt
              ? lines.map((line, i) => (
                  <span key={i} className="block">
                    {i === 0 && (
                      <span className="select-none text-subtle-foreground">
                        ${' '}
                      </span>
                    )}
                    {line}
                  </span>
                ))
              : code}
          </code>
        </pre>
      </div>
    </div>
  );
}
