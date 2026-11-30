'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { BookOpen, KeyRound, LogOut } from 'lucide-react';
import { useMoqaStore } from '@/lib/store';
import { DEMO_USER } from '@/lib/demo/data';
import { toast } from 'sonner';

export function UserMenu() {
  const router = useRouter();
  const { mode, user, signOut } = useMoqaStore();
  const signingOut = useRef(false);

  // The demo dashboard is open without signing in, so it always has a face.
  // Live, there is no identity to show until the session resolves.
  const identity = user ?? (mode === 'demo' ? DEMO_USER : null);
  const initials = identity ? identity.email.slice(0, 2).toUpperCase() : '';

  const handleLogout = async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    const result = await signOut();

    if (result.error) {
      signingOut.current = false;
      toast.error('Could not sign out', { description: result.error });
      return;
    }

    if (mode === 'live') {
      // The session cookie is gone. Drop the router's cached, signed-in view
      // of every route, then leave with a full navigation so nothing rendered
      // for the old session survives the redirect.
      router.refresh();
      window.location.href = '/auth/sign-in';
      return;
    }

    signingOut.current = false;
    toast.success('Signed out');
    router.push('/auth/sign-in');
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Account menu"
          className="rounded-full"
        >
          <span className="mono flex h-7 w-7 items-center justify-center rounded-full bg-inset text-2xs font-semibold text-muted-foreground">
            {initials}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {identity && (
          <>
            <DropdownMenuLabel className="font-normal">
              <p className="truncate text-sm font-medium text-foreground">{identity.name}</p>
              <p className="mono truncate text-xs text-muted-foreground">{identity.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={() => router.push('/docs')}>
          <BookOpen className="mr-2 h-4 w-4" />
          Documentation
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push('/auth/update-password')}>
          <KeyRound className="mr-2 h-4 w-4" />
          Change password
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleLogout}>
          <LogOut className="mr-2 h-4 w-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
