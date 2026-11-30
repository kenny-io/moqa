'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { UserMenu } from '@/components/user-menu';
import { ThemeToggle, Wordmark } from '@/components/moqa/primitives';
import { cn } from '@/lib/utils';

interface HeaderProps {
  showAuthButtons?: boolean;
  showUserMenu?: boolean;
  /** Dashboard chrome sits flush on the surface rather than over content. */
  variant?: 'marketing' | 'app';
  children?: React.ReactNode;
}

const NAV = [
  { href: '/', label: 'Product' },
  { href: '/docs', label: 'Docs' },
];

export function Header({
  showAuthButtons = true,
  showUserMenu = false,
  variant = 'marketing',
  children,
}: HeaderProps) {
  const pathname = usePathname();

  return (
    <header
      className={cn(
        'z-40 border-b border-border',
        // The blur is functional: content scrolls under the sticky marketing header.
        variant === 'marketing'
          ? 'sticky top-0 bg-surface/85 backdrop-blur-md'
          : 'shrink-0 bg-surface'
      )}
    >
      <div
        className={cn(
          'mx-auto flex h-14 items-center gap-4 px-4 sm:px-6',
          variant === 'marketing' ? 'max-w-6xl' : 'max-w-none'
        )}
      >
        <Link
          href="/"
          className="rounded-md transition-opacity duration-150 ease-instrument hover:opacity-75"
          aria-label="Moqa home"
        >
          <Wordmark />
        </Link>

        {variant === 'marketing' && (
          <nav className="ml-1 flex items-center gap-1 sm:ml-4">
            {NAV.map((item) => {
              const active = pathname === item.href;
              // On a phone the logo already goes home, so only Docs is shown.
              const phoneHidden = item.href === '/';
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-sm transition-colors duration-150 ease-instrument',
                    phoneHidden && 'hidden sm:inline-block',
                    active
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex-1" />

        {children}

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          {showUserMenu && <UserMenu />}
          {showAuthButtons && (
            <>
              <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
                <Link href="/auth/sign-in">Sign in</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/dashboard">Open dashboard</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
