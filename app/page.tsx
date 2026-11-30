import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { MethodBadge } from '@/components/moqa/method-badge';
import { LiveConsole } from '@/components/marketing/live-console';
import { ReplyBuilder } from '@/components/marketing/reply-builder';
import { ROUTED_METHODS } from '@/components/marketing/demo-artifacts';

/**
 * Persuade mode. The visitor's success is believing Moqa will show them their
 * own payload in seconds — so the page does not describe the product, it lets
 * them operate it: fire a request, watch it land, read it, change the reply.
 *
 * Four beats, each a different shape: a playable console, a reply builder, a
 * spec sheet, and a closing band. No card grid, no eyebrows, no gradient text.
 */

const SPECS: { term: string; detail: React.ReactNode }[] = [
  {
    term: 'Methods',
    detail: (
      <span className="flex flex-wrap gap-1.5">
        {ROUTED_METHODS.map((method) => (
          <MethodBadge key={method} method={method} />
        ))}
      </span>
    ),
  },
  {
    term: 'Captured',
    detail:
      'Headers, query string, body, source IP and arrival time, for every request.',
  },
  {
    term: 'Live',
    detail:
      'Requests appear in the log as they arrive. There is nothing to refresh.',
  },
  {
    term: 'Reply',
    detail:
      'Status code, body, content type (JSON, plain text or XML) and a response delay, per endpoint.',
  },
  {
    term: 'Private endpoints',
    detail:
      'A bearer token per endpoint. A call without it gets a 401 and is never captured.',
  },
  {
    term: 'Setup',
    detail: 'None. An endpoint is a URL; nothing to install and nothing to tunnel.',
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <Header />

      <main className="flex-1">
        {/* ------------------------------------------------------------ Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-20 pt-14 sm:px-6 sm:pb-28 sm:pt-20">
          <div className="mx-auto max-w-4xl text-center">
            <h1 className="text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.03em] text-foreground sm:text-6xl lg:text-7xl">
              See exactly what hit your endpoint.
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
              Moqa gives you a throwaway URL, shows you every request the moment
              it lands, and replies exactly how you tell it to.
            </p>
            <div className="mx-auto mt-8 flex max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
              <Button size="lg" asChild>
                <Link href="/dashboard">
                  Open the dashboard
                  <ArrowRight />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/docs">Read the docs</Link>
              </Button>
            </div>
          </div>

          <LiveConsole className="mt-12 sm:mt-16" />
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Pick a sender to fire a request. Payloads here are illustrative,
            modelled on each provider&rsquo;s webhook format.
          </p>
        </section>

        {/* ----------------------------------------------------------- Reply */}
        <section className="border-y border-border bg-panel">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
            <ReplyBuilder />
          </div>
        </section>

        {/* ------------------------------------------------------ Spec sheet */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
            <div>
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl">
                The spec sheet.
              </h2>
              <p className="mt-4 max-w-sm text-base text-muted-foreground">
                Everything Moqa does, on one page. It is small on purpose.
              </p>
            </div>

            <dl className="border-t border-border">
              {SPECS.map((spec) => (
                <div
                  key={spec.term}
                  className="grid gap-1.5 border-b border-border py-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6"
                >
                  <dt className="text-sm font-medium text-foreground">{spec.term}</dt>
                  <dd className="text-sm text-muted-foreground">{spec.detail}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* --------------------------------------------------------- Closing */}
        <section className="dark">
          <div className="bg-surface">
            <div className="mx-auto max-w-6xl px-4 py-24 text-center sm:px-6 sm:py-32">
              <h2 className="mx-auto max-w-3xl text-4xl font-semibold leading-[1.05] tracking-[-0.03em] text-foreground sm:text-6xl">
                Point something at it.
              </h2>
              <p className="mx-auto mt-5 max-w-md text-base text-muted-foreground">
                Create an endpoint, paste the URL into your provider&rsquo;s
                webhook settings, and read the first payload a few seconds
                later.
              </p>
              <div className="mx-auto mt-8 flex max-w-xs flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
                <Button size="lg" asChild>
                  <Link href="/dashboard">
                    Open the dashboard
                    <ArrowRight />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/auth/sign-up">Create an account</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
