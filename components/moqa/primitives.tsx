'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Check, Copy, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/* -------------------------------------------------------------------------- */
/* Live indicator — half of the one authored motion moment                    */
/* -------------------------------------------------------------------------- */

export function LiveDot({ live, className }: { live: boolean; className?: string }) {
  return (
    <span className={cn('relative inline-flex h-2 w-2 shrink-0', className)}>
      {live && (
        <span className="animate-live-ring absolute inset-0 rounded-full bg-accent" />
      )}
      <span
        className={cn(
          'relative inline-flex h-2 w-2 rounded-full',
          live ? 'animate-live-breathe bg-accent' : 'bg-border-strong'
        )}
      />
    </span>
  );
}

export function LiveLabel({ live }: { live: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
      <LiveDot live={live} />
      {live ? 'Listening' : 'Paused'}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Copy                                                                        */
/* -------------------------------------------------------------------------- */

export function useCopy() {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = useCallback(async (value: string, message = 'Copied') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(message);
    } catch {
      toast.error('Could not reach the clipboard');
    }
  }, []);

  return { copied, copy };
}

export function CopyButton({
  value,
  message,
  label,
  ariaLabel,
  className,
}: {
  value: string;
  message?: string;
  label?: string;
  /** Names the icon-only button when several copy buttons share a view. */
  ariaLabel?: string;
  className?: string;
}) {
  const { copied, copy } = useCopy();
  return (
    <Button
      type="button"
      variant="ghost"
      size={label ? 'sm' : 'icon-sm'}
      className={className}
      aria-label={ariaLabel ?? label ?? 'Copy to clipboard'}
      onClick={(e) => {
        e.stopPropagation();
        void copy(value, message);
      }}
    >
      {copied ? <Check className="text-post-fg" /> : <Copy />}
      {label}
    </Button>
  );
}

/**
 * A monospace value with a copy affordance. Used for endpoint URLs and tokens —
 * the thing a developer is actually here to take away.
 */
export function CopyField({
  value,
  display,
  secret = false,
  copyLabel,
  className,
}: {
  value: string;
  display?: string;
  secret?: boolean;
  /** Accessible name for the copy button, e.g. "Copy endpoint URL". */
  copyLabel?: string;
  className?: string;
}) {
  const [revealed, setRevealed] = useState(!secret);
  const shown = revealed ? (display ?? value) : '•'.repeat(28);

  return (
    <div
      className={cn(
        'flex items-center gap-1 rounded-lg border border-border bg-inset pl-3 pr-1',
        className
      )}
    >
      <span className="mono flex-1 truncate py-2 text-xs text-muted-foreground">
        {shown}
      </span>
      {secret && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={revealed ? 'Hide token' : 'Reveal token'}
          onClick={() => setRevealed((v) => !v)}
        >
          {revealed ? <EyeOff /> : <Eye />}
        </Button>
      )}
      <CopyButton value={value} message="Copied to clipboard" ariaLabel={copyLabel} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Theme                                                                       */
/* -------------------------------------------------------------------------- */

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // The server cannot know the stored theme, so everything theme-dependent
  // (icon and label alike) waits for mount to keep hydration consistent.
  const isDark = mounted && resolvedTheme === 'dark';

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      {/* Render a stable icon until mounted so SSR and client agree. */}
      {isDark ? <Sun /> : <Moon />}
    </Button>
  );
}

/* -------------------------------------------------------------------------- */
/* Brand                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The mark reads as a signal passing through a gate: two rails and a pulse.
 * Drawn geometry, not an imitation illustration.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('h-5 w-5', className)}
    >
      <rect
        x="1.25"
        y="4.25"
        width="21.5"
        height="15.5"
        rx="4.25"
        stroke="currentColor"
        strokeWidth="1.5"
        opacity="0.28"
      />
      <path
        d="M5 12h3.2l2-3.6 2.4 7.2 2-3.6H19"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <Logo className="h-5 w-5 text-accent" />
      <span className="text-base font-semibold tracking-tight text-foreground">
        Moqa
      </span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Section scaffolding                                                         */
/* -------------------------------------------------------------------------- */

/** A panel declares structure with a border and no shadow. */
export function Panel({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-panel border border-border bg-panel', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function PanelHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex min-h-[52px] items-center justify-between gap-3 border-b border-border px-4',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function PanelTitle({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <h2
      className={cn(
        'text-xs font-semibold uppercase tracking-wider text-subtle-foreground',
        className
      )}
    >
      {children}
    </h2>
  );
}
