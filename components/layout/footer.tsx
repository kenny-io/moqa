import Link from 'next/link';
import { Wordmark } from '@/components/moqa/primitives';

const LINKS = [
  { href: 'https://github.com/kenny-io/moqa', label: 'GitHub' },
  { href: 'https://kenny.engineer', label: 'Website' },
  { href: 'https://twitter.com/kenny_io', label: 'Twitter' },
];

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1.5">
          <Wordmark />
          <p className="text-xs text-muted-foreground">
            Throwaway endpoints for developers who need to see the payload.
          </p>
        </div>
        <nav className="flex flex-wrap gap-5">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-xs text-muted-foreground transition-colors duration-150 ease-instrument hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
