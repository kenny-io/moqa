'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { Panel } from '@/components/moqa/primitives';
import { useMoqaStore } from '@/lib/store';
import { DEMO_USER } from '@/lib/demo/data';
import { INVALID_LINK_PARAM, UPDATE_PASSWORD_PATH } from '@/lib/auth-redirect';

const QUIET_LINK =
  'font-medium text-foreground underline decoration-border-strong transition-colors duration-150 ease-instrument hover:decoration-foreground';

/**
 * Operate mode. Reached two ways: from a recovery link, which arrives through
 * `/auth/callback` already signed in, and from the account menu. Either way
 * the password being set belongs to whoever holds the session, so the form is
 * shown only when there is one.
 *
 * Without a session there is nothing to set a password on. That is what an
 * expired, reused or wrong-browser link looks like from here, and the page
 * says so instead of showing a form that could only fail.
 *
 * A dead link can also arrive in a browser where someone is signed in. The
 * callback marks that arrival in the URL, and the page says the link failed
 * before offering the signed-in account's own form: a form shown silently
 * there would set a password on a different account than the link was for.
 */
export default function UpdatePasswordPage() {
  const router = useRouter();
  const { mode, status, user } = useMoqaStore();
  const isDemo = mode === 'demo';

  // Read after mount: the server render has no URL to read, and the pending
  // state covers the gap.
  const [linkFailed, setLinkFailed] = useState<boolean | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setLinkFailed(params.get(INVALID_LINK_PARAM) === 'invalid');
  }, []);

  // The demo dashboard is open without signing in, so it always has a face.
  const account = user ?? (isDemo ? DEMO_USER : null);

  let view: 'pending' | 'invalid' | 'form';
  if (status === 'loading' || linkFailed === null) view = 'pending';
  else if (linkFailed && !isDemo) view = 'invalid';
  else if (account) view = 'form';
  else view = 'invalid';

  // Set when the form replaces the invalid-link panel on request: the button
  // that was pressed is gone, so focus is handed to the form's heading.
  const [focusForm, setFocusForm] = useState(false);
  const showOwnForm = () => {
    setFocusForm(true);
    setLinkFailed(false);
    router.replace(UPDATE_PASSWORD_PATH);
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <Header showAuthButtons={false} />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-[400px]">
          {view === 'pending' && (
            <Panel className="p-6">
              <p
                role="status"
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                Checking your session
              </p>
            </Panel>
          )}

          {view === 'invalid' && (
            <>
              <Panel className="p-6">
                <h1 className="text-xl font-semibold text-foreground">
                  This link cannot be used
                </h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  A password link expires, works once, and only opens in the
                  browser that asked for it.
                  {!user && ' Request a new one from this browser and open it here.'}
                </p>
                {user ? (
                  <>
                    <p className="mt-3 text-sm text-muted-foreground">
                      You are still signed in as{' '}
                      <span className="mono break-all text-foreground">{user.email}</span>.
                      You can set a password for this account now. If the link
                      was for a different account, sign out first and request a
                      new one.
                    </p>
                    <Button type="button" className="mt-5 w-full" onClick={showOwnForm}>
                      Set a password for this account
                    </Button>
                  </>
                ) : (
                  <Button asChild className="mt-5 w-full">
                    <Link href="/auth/forgot-password">Request a new link</Link>
                  </Button>
                )}
              </Panel>

              <p className="mt-5 text-center text-sm text-muted-foreground">
                {user ? (
                  <>
                    Not now?{' '}
                    <Link href="/dashboard" className={QUIET_LINK}>
                      Back to the dashboard
                    </Link>
                  </>
                ) : (
                  <>
                    Know your password?{' '}
                    <Link href="/auth/sign-in" className={QUIET_LINK}>
                      Sign in
                    </Link>
                  </>
                )}
              </p>
            </>
          )}

          {view === 'form' && account && (
            <>
              <UpdatePasswordForm
                email={account.email}
                isDemo={isDemo}
                focusHeading={focusForm}
              />

              <p className="mt-5 text-center text-sm text-muted-foreground">
                Not now?{' '}
                <Link href="/dashboard" className={QUIET_LINK}>
                  Back to the dashboard
                </Link>
              </p>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

function UpdatePasswordForm({
  email,
  isDemo,
  focusHeading,
}: {
  email: string;
  isDemo: boolean;
  focusHeading: boolean;
}) {
  const router = useRouter();
  const { updatePassword } = useMoqaStore();
  const confirmRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusHeading) headingRef.current?.focus();
  }, [focusHeading]);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  /** The confirmation field's own check. */
  const [error, setError] = useState<string | null>(null);
  /** A rejection from the backend. */
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;

    if (password !== confirm) {
      setError('Those passwords do not match.');
      confirmRef.current?.focus();
      return;
    }

    setError(null);
    setFormError(null);
    setPending(true);
    const result = await updatePassword({ password });
    if (result.error) {
      setFormError(result.error);
      setPending(false);
      toast.error(result.error);
      return;
    }

    toast.success(isDemo ? 'Demo mode: nothing was changed' : 'Password updated');
    // Demo answers instantly: a beat so the pending state is seen before the
    // route changes. Live has already waited on the network.
    setTimeout(() => router.push('/dashboard'), isDemo ? 320 : 0);
  };

  return (
    <Panel className="p-6">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-xl font-semibold text-foreground"
      >
        Set a new password
      </h1>
      <p className="mono mt-1.5 break-all text-xs text-muted-foreground">{email}</p>
      {isDemo && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          This build runs on demo data, so nothing is sent or changed.
        </p>
      )}

      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        {/* Not shown: tells a password manager which account this is for. */}
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={email}
          readOnly
          hidden
        />

        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            className="placeholder:text-muted-foreground"
            minLength={8}
            value={password}
            aria-describedby={formError ? 'update-password-error' : undefined}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError(null);
              if (formError) setFormError(null);
            }}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirm new password</Label>
          <Input
            id="confirm"
            name="confirm"
            ref={confirmRef}
            type="password"
            autoComplete="new-password"
            placeholder="Type it again"
            className="placeholder:text-muted-foreground"
            value={confirm}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'confirm-error' : undefined}
            onChange={(e) => {
              setConfirm(e.target.value);
              if (error) setError(null);
            }}
            required
          />
          {error && (
            <p id="confirm-error" role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </div>

        {formError && (
          <p
            id="update-password-error"
            role="alert"
            className="text-xs text-destructive"
          >
            {formError}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {pending ? 'Saving password' : 'Set password'}
        </Button>
      </form>
    </Panel>
  );
}
