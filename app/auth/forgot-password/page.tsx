'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, MailCheck } from 'lucide-react';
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
 * Operate mode. One field, and one answer whatever the address is: the panel
 * that replaces the form never says whether an account exists for it.
 *
 * Live, Supabase mails a link that comes back through `/auth/callback` and
 * lands on the set-password page. In demo mode nothing is sent, and the page
 * says so.
 */
export default function ForgotPasswordPage() {
  const { mode, requestPasswordReset } = useMoqaStore();
  const isDemo = mode === 'demo';
  const sentHeadingRef = useRef<HTMLHeadingElement>(null);

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** The address the request was made for, once it has been accepted. */
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Bot check: this form makes the backend send mail, so it is protected under
  // the same rule as sign-in and sign-up.
  const captchaRequired = !isDemo && turnstileConfigured;
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  // The form is replaced, so focus would otherwise fall back to the page.
  useEffect(() => {
    if (sentTo) sentHeadingRef.current?.focus();
  }, [sentTo]);

  const fail = (message: string) => {
    setError(message);
    setPending(false);
    toast.error(message);
    // A token is spent by the attempt that carried it.
    turnstile.current?.reset();
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    const result = await requestPasswordReset({
      email,
      captchaToken: captchaToken ?? undefined,
    });
    if (result.error) {
      fail(result.error);
    } else {
      setPending(false);
      setSentTo(email);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <Header showAuthButtons={false} />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:py-16">
        <div className="w-full max-w-[400px]">
          {sentTo ? (
            <ResetRequestedPanel
              email={sentTo}
              isDemo={isDemo}
              headingRef={sentHeadingRef}
            />
          ) : (
            <Panel className="p-6">
              <h1 className="text-xl font-semibold text-foreground">
                Reset your password
              </h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Enter the email on your account and we will send a link to set a
                new password. It also works if you signed up with GitHub and
                never had one.
              </p>
              {isDemo && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  This build runs on demo data, so no email is sent.
                </p>
              )}

              <form onSubmit={onSubmit} className="mt-5 space-y-4">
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
                    aria-describedby={error ? 'forgot-password-error' : undefined}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    required
                  />
                </div>

                {error && (
                  <p
                    id="forgot-password-error"
                    role="alert"
                    className="text-xs text-destructive"
                  >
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
                  disabled={pending || (captchaRequired && !captchaToken)}
                >
                  {pending && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {pending ? 'Sending link' : 'Send reset link'}
                </Button>
              </form>
            </Panel>
          )}

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Remembered it?{' '}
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

/**
 * Says the same thing for every address. Whether a link was really sent is
 * something only the owner of the inbox gets to find out.
 */
function ResetRequestedPanel({
  email,
  isDemo,
  headingRef,
}: {
  email: string;
  isDemo: boolean;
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
        If <span className="mono break-all text-foreground">{email}</span> has an
        account, a link to set a new password is on its way.
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Nothing after a few minutes? Check spam. Open the link in this browser:
        it only works in the one that asked for it, and it expires.
      </p>
      {isDemo && (
        <p className="mt-2 text-xs text-muted-foreground">
          This build runs on demo data, so no email was actually sent.
        </p>
      )}
      <Button asChild variant="outline" className="mt-5 w-full">
        <Link href="/auth/sign-in">Back to sign in</Link>
      </Button>
    </Panel>
  );
}
