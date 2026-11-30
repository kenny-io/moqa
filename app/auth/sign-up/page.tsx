'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Github, Loader2, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { Panel } from '@/components/moqa/primitives';
import { useMoqaStore } from '@/lib/store';
import {
  Turnstile,
  turnstileConfigured,
  type TurnstileHandle,
} from '@/components/auth/turnstile';

/**
 * Operate mode. Same single panel as sign-in, plus a confirmation field that
 * is actually checked — a mismatch stops the submit and says so inline.
 *
 * Live, Supabase creates the account. If the project confirms email addresses
 * first there is no session yet, and the panel says to check the inbox
 * instead of navigating to a dashboard the visitor cannot open.
 */
export default function SignUpPage() {
  const router = useRouter();
  const { mode, signUp, signInWithGitHub } = useMoqaStore();
  const isDemo = mode === 'demo';
  const confirmRef = useRef<HTMLInputElement>(null);
  const sentHeadingRef = useRef<HTMLHeadingElement>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  /** The confirmation field's own check. */
  const [error, setError] = useState<string | null>(null);
  /** A rejection from the backend. */
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState<'email' | 'github' | null>(null);

  // Bot check for the email form: this is the form that sends mail to an
  // address nobody has verified yet, so it is the one worth protecting most.
  const captchaRequired = !isDemo && turnstileConfigured;
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  /** The address a confirmation link was sent to, once one has been. */
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Coming back from GitHub with the browser's Back button restores this page
  // as it was left: mid-redirect, with every control disabled.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(null);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  // The form is replaced, so focus would otherwise fall back to the page.
  useEffect(() => {
    if (sentTo) sentHeadingRef.current?.focus();
  }, [sentTo]);

  const fail = (message: string) => {
    setFormError(message);
    setPending(null);
    toast.error(message);
    // A token is spent by the attempt that carried it.
    turnstile.current?.reset();
  };

  const enter = (message: string) => {
    toast.success(message);
    // Demo answers instantly: a beat so the pending state is seen before the
    // route changes. Live has already waited on the network.
    setTimeout(() => router.push('/dashboard'), isDemo ? 320 : 0);
  };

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
    setPending('email');
    const result = await signUp({
      email,
      password,
      captchaToken: captchaToken ?? undefined,
    });
    if (result.error) {
      fail(result.error);
    } else if (result.needsEmailConfirmation) {
      setPending(null);
      setSentTo(email);
    } else {
      enter('Account created');
    }
  };

  const onGithub = async () => {
    if (pending) return;
    setFormError(null);
    setPending('github');
    const result = await signInWithGitHub();
    if (result.error) fail(result.error);
    else if (isDemo) enter('GitHub sign-up is demo mode — signed you in locally');
    // Live: the browser is on its way to GitHub; stay pending until it leaves.
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <Header showAuthButtons={false} />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-[400px]">
          {sentTo ? (
            <CheckEmailPanel email={sentTo} headingRef={sentHeadingRef} />
          ) : (
            <Panel className="p-6">
              <h1 className="text-xl font-semibold text-foreground">
                Create a Moqa account
              </h1>
              {isDemo && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  This build runs on demo data, so any email and password will get
                  you in. Nothing is sent anywhere.
                </p>
              )}

              <Button
                type="button"
                variant="outline"
                className="mt-5 w-full"
                onClick={onGithub}
                disabled={pending !== null}
              >
                {pending === 'github' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Github className="h-4 w-4" aria-hidden="true" />
                )}
                Continue with GitHub
              </Button>

              <div className="relative my-5">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 flex items-center"
                >
                  <span className="w-full border-t border-border" />
                </span>
                <span className="relative flex justify-center">
                  <span className="bg-panel px-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                    or with email
                  </span>
                </span>
              </div>

              <form onSubmit={onSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="placeholder:text-muted-foreground"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className="placeholder:text-muted-foreground"
                    minLength={8}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirm">Confirm password</Label>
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
                    <p
                      id="confirm-error"
                      role="alert"
                      className="text-xs text-destructive"
                    >
                      {error}
                    </p>
                  )}
                </div>

                {formError && (
                  <p role="alert" className="text-xs text-destructive">
                    {formError}
                  </p>
                )}


                {captchaRequired && (
                  <Turnstile
                    ref={turnstile}
                    onToken={setCaptchaToken}
                    onUnavailable={() =>
                      setFormError(
                        'The bot check could not load. Check your connection or disable content blockers for this page, then reload.'
                      )
                    }
                  />
                )}

                <Button
                  type="submit"
                  className="w-full"
                  disabled={pending !== null || (captchaRequired && !captchaToken)}
                >
                  {pending === 'email' && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {pending === 'email' ? 'Creating account' : 'Create account'}
                </Button>
              </form>
            </Panel>
          )}

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link
              href="/auth/sign-in"
              className="font-medium text-foreground underline decoration-border-strong transition-colors duration-150 ease-instrument hover:decoration-foreground"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}

function CheckEmailPanel({
  email,
  headingRef,
}: {
  email: string;
  headingRef: React.RefObject<HTMLHeadingElement>;
}) {
  return (
    <Panel className="p-6">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="flex items-center gap-2 text-xl font-semibold text-foreground"
      >
        <MailCheck className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        Check your email
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We sent a confirmation link to{' '}
        <span className="mono break-all text-foreground">{email}</span>. Open it to
        finish creating your account.
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Nothing after a few minutes? Check spam. If this address already has an
        account, sign in instead.
      </p>
      <Button asChild variant="outline" className="mt-5 w-full">
        <Link href="/auth/sign-in">Go to sign in</Link>
      </Button>
    </Panel>
  );
}
