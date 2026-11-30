'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Github, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { Panel } from '@/components/moqa/primitives';
import { useMoqaStore } from '@/lib/store';
import { INVALID_LINK_PARAM } from '@/lib/auth-redirect';
import {
  Turnstile,
  turnstileConfigured,
  type TurnstileHandle,
} from '@/components/auth/turnstile';

/**
 * Operate mode: get in without friction. One panel, a border and no shadow,
 * and no decoration that is not a control.
 *
 * The store decides what signing in means. Live, Supabase checks the
 * credentials and a rejection is shown inline. In demo mode there is nothing
 * to check them against, and the page says so plainly.
 */
export default function SignInPage() {
  const router = useRouter();
  const { mode, signIn, signInWithGitHub } = useMoqaStore();
  const isDemo = mode === 'demo';

  // The callback sends a visitor here, marked, when an emailed link (a
  // confirmation or a password link) could not be used. Read after mount: the
  // server render has no URL to read.
  const [linkFailed, setLinkFailed] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setLinkFailed(params.get(INVALID_LINK_PARAM) === 'invalid');
  }, []);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'email' | 'github' | null>(null);

  // Bot check for the email form. Only meaningful against the real backend,
  // and only once a site key is configured.
  const captchaRequired = !isDemo && turnstileConfigured;
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  // Coming back from GitHub with the browser's Back button restores this page
  // as it was left: mid-redirect, with every control disabled.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(null);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const fail = (message: string) => {
    setError(message);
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
    setError(null);
    setPending('email');
    const result = await signIn({
      email,
      password,
      captchaToken: captchaToken ?? undefined,
    });
    if (result.error) fail(result.error);
    else enter('Signed in');
  };

  const onGithub = async () => {
    if (pending) return;
    setError(null);
    setPending('github');
    const result = await signInWithGitHub();
    if (result.error) fail(result.error);
    else if (isDemo) enter('GitHub sign-in is demo mode — signed you in locally');
    // Live: the browser is on its way to GitHub; stay pending until it leaves.
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <Header showAuthButtons={false} />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-[400px]">
          <Panel className="p-6">
            <h1 className="text-xl font-semibold text-foreground">
              Sign in to Moqa
            </h1>
            {isDemo && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                This build runs on demo data, so any email and password will get
                you in.
              </p>
            )}
            {linkFailed && !isDemo && (
              <p role="status" className="mt-1.5 text-xs text-muted-foreground">
                That link could not be used. Links expire, work once, and only
                open in the browser that asked for them. If you were confirming
                an account, try signing in; for a password link, use Forgot
                password to get a new one.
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
                    if (error) setError(null);
                  }}
                  required
                />
              </div>

              {/* The link sits on the label row but follows the input in the
                  document, so Tab goes email, password, then the link. */}
              <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5">
                {/* Wrapped so the label keeps the line box it has in the
                    Email field and the two fields stay the same height. */}
                <div className="col-start-1 row-start-1">
                  <Label htmlFor="password">Password</Label>
                </div>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Your password"
                  className="col-span-2 row-start-2 placeholder:text-muted-foreground"
                  value={password}
                  aria-describedby={error ? 'sign-in-error' : undefined}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  required
                />
                <Link
                  href="/auth/forgot-password"
                  className="col-start-2 row-start-1 -my-1.5 py-1.5 text-xs font-medium leading-none text-foreground underline decoration-border-strong transition-colors duration-150 ease-instrument hover:decoration-foreground"
                >
                  Forgot password?
                </Link>
              </div>

              {error && (
                <p id="sign-in-error" role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}


              {captchaRequired && (
                <Turnstile
                  ref={turnstile}
                  onToken={setCaptchaToken}
                  onUnavailable={() =>
                    setError(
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
                {pending === 'email' ? 'Signing in' : 'Sign in'}
              </Button>
            </form>
          </Panel>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            No account yet?{' '}
            <Link
              href="/auth/sign-up"
              className="font-medium text-foreground underline decoration-border-strong transition-colors duration-150 ease-instrument hover:decoration-foreground"
            >
              Create one
            </Link>
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
