'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MethodBadge, StatusBadge } from '@/components/moqa/method-badge';
import { Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CopyButton, LiveDot } from '@/components/moqa/primitives';
import { cn } from '@/lib/utils';
import { DISPLAY_ORIGIN } from './demo-artifacts';

/**
 * The hero: a playable model of the product.
 *
 * It reads left to right as cause and effect — a call goes out, the request
 * lands in the log, the payload is readable, and the reply Moqa was configured
 * to send comes back. This is the product's one authored motion moment, so it
 * is the only thing on the page that moves.
 *
 * The console is always dark: it is the instrument, the page is the bench. It
 * gets the dark token set by sitting inside a `.dark` scope.
 *
 * Payloads are illustrative, modelled on each sender's webhook format.
 */

const ENDPOINT_URL = `${DISPLAY_ORIGIN}/api/webhook/a1f3c2d4-5e6b-4a7c-8d9e-0f1a2b3c4d5e`;

interface Sender {
  id: string;
  label: string;
  method: string;
  /** What the log row says this request was. */
  event: string;
  ip: string;
  query?: string;
  headers: [string, string][];
  body: Record<string, unknown> | null;
}

const SENDERS: Sender[] = [
  {
    id: 'stripe',
    label: 'Stripe',
    method: 'POST',
    event: 'payment_intent.succeeded',
    ip: '54.187.174.169',
    headers: [
      ['Content-Type', 'application/json'],
      ['Stripe-Signature', 't=1764513120,v1=5f2b8c1d9a4e7036'],
    ],
    body: {
      id: 'evt_1QdK2mF8pLq3Nw',
      type: 'payment_intent.succeeded',
      livemode: false,
      data: {
        object: {
          id: 'pi_3QdK2mF8pLq3Nw0a1XyZ',
          amount: 4800,
          currency: 'usd',
          status: 'succeeded',
        },
      },
    },
  },
  {
    id: 'github',
    label: 'GitHub',
    method: 'POST',
    event: 'push',
    ip: '140.82.115.198',
    headers: [
      ['Content-Type', 'application/json'],
      ['X-GitHub-Event', 'push'],
    ],
    body: {
      ref: 'refs/heads/main',
      after: '7e1d4c9f2a8b3056',
      repository: { full_name: 'kenny-io/moqa' },
      pusher: { name: 'kenny-io' },
      head_commit: {
        message: 'fix: show auth token for private endpoints',
      },
    },
  },
  {
    id: 'shopify',
    label: 'Shopify',
    method: 'POST',
    event: 'orders/updated',
    ip: '23.227.38.65',
    headers: [
      ['Content-Type', 'application/json'],
      ['X-Shopify-Topic', 'orders/updated'],
    ],
    body: {
      id: 5821994401,
      financial_status: 'paid',
      total_price: '129.00',
      currency: 'USD',
      line_items: [{ title: 'Field notebook', quantity: 2 }],
    },
  },
  {
    id: 'curl',
    label: 'curl',
    method: 'GET',
    event: 'health check',
    ip: '203.0.113.24',
    query: '?ping=true',
    headers: [['User-Agent', 'curl/8.7.1']],
    body: null,
  },
];

const senderById = (id: string) => SENDERS.find((s) => s.id === id) ?? SENDERS[0];

/** What the seeded endpoint is configured to answer. */
const REPLY = { status: 200, reason: 'OK', body: '{ "received": true }' };

interface Row {
  id: number;
  senderId: string;
  /** Seconds after the console's fixed base time. */
  offset: number;
}

/**
 * A fixed base clock keeps the server render and the first client render
 * identical; live arrivals add real elapsed seconds on top of it.
 */
const BASE_SECONDS = 14 * 3600 + 32 * 60;

function clock(offset: number) {
  const t = BASE_SECONDS + offset;
  return [Math.floor(t / 3600) % 24, Math.floor((t % 3600) / 60), t % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

const INITIAL_ROWS: Row[] = [
  { id: 3, senderId: 'stripe', offset: -9 },
  { id: 2, senderId: 'shopify', offset: -47 },
  { id: 1, senderId: 'github', offset: -112 },
];

const FLIGHT_MS = 620;
const AUTOPLAY_MS = 4200;
const MAX_ROWS = 6;

function commandLines(sender: Sender) {
  const lines = [
    `curl${sender.method === 'GET' ? '' : ` -X ${sender.method}`} "$MOQA_URL${sender.query ?? ''}"`,
    ...sender.headers
      .filter(([name]) => name !== 'Content-Type' && name !== 'User-Agent')
      .map(([name, value]) => `-H '${name}: ${value}'`),
  ];
  if (sender.body) lines.push(`-d '${JSON.stringify(sender.body)}'`);
  return lines;
}

/**
 * What the copy button hands over: the same command, untruncated, still
 * addressed to `$MOQA_URL`. The endpoint in the address bar is a sample, so
 * the copied command must not point at it — the visitor supplies their own.
 */
function fullCommand(sender: Sender) {
  const parts = [
    `curl${sender.method === 'GET' ? '' : ` -X ${sender.method}`} "$MOQA_URL${sender.query ?? ''}"`,
    ...sender.headers
      .filter(([name]) => name !== 'User-Agent')
      .map(([name, value]) => `  -H '${name}: ${value}'`),
  ];
  if (sender.body) parts.push(`  -d '${JSON.stringify(sender.body)}'`);
  return parts.join(' \\\n');
}

/* -------------------------------------------------------------------------- */
/* JSON, coloured by token type                                               */
/* -------------------------------------------------------------------------- */

const JSON_TOKEN =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;

function JsonLine({ line }: { line: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  JSON_TOKEN.lastIndex = 0;

  while ((match = JSON_TOKEN.exec(line))) {
    if (match.index > last) out.push(line.slice(last, match.index));
    const [, str, colon, literal, num] = match;
    if (str && colon) {
      out.push(
        <span key={match.index} className="text-foreground">
          {str}
        </span>,
        colon
      );
    } else if (str) {
      out.push(
        <span key={match.index} className="text-post-fg">
          {str}
        </span>
      );
    } else if (literal) {
      out.push(
        <span key={match.index} className="text-patch-fg">
          {literal}
        </span>
      );
    } else if (num) {
      out.push(
        <span key={match.index} className="text-put-fg">
          {num}
        </span>
      );
    }
    last = match.index + match[0].length;
  }
  if (last < line.length) out.push(line.slice(last));

  return <span className="block whitespace-pre">{out}</span>;
}

/* -------------------------------------------------------------------------- */

function ZoneLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-2xs font-semibold uppercase tracking-wider text-subtle-foreground">
      {children}
    </h3>
  );
}

export function LiveConsole({ className }: { className?: string }) {
  const [rows, setRows] = useState<Row[]>(INITIAL_ROWS);
  const [selectedId, setSelectedId] = useState<number>(INITIAL_ROWS[0].id);
  const [flight, setFlight] = useState<{ senderId: string; key: number } | null>(null);
  const [freshId, setFreshId] = useState<number | null>(null);
  const [autoplay, setAutoplay] = useState(true);
  const [announcement, setAnnouncement] = useState('');

  const root = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const inView = useRef(true);
  const reducedMotion = useRef(false);
  const mountedAt = useRef(0);
  const nextId = useRef(100);
  const cursor = useRef(1);
  const timers = useRef<number[]>([]);
  const queued = useRef<string | null>(null);

  useEffect(() => {
    mountedAt.current = performance.now();
    reducedMotion.current = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const observer = new IntersectionObserver(
      ([entry]) => {
        inView.current = entry.isIntersecting;
      },
      { threshold: 0.25 }
    );
    if (root.current) observer.observe(root.current);

    const pending = timers.current;
    return () => {
      observer.disconnect();
      pending.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const fire = useCallback((senderId: string, byUser: boolean) => {
    if (inFlight.current) {
      // A visitor's click that lands mid-flight waits its turn.
      if (byUser) queued.current = senderId;
      return;
    }
    const key = nextId.current++;

    const land = () => {
      const offset = Math.max(
        1,
        Math.round((performance.now() - mountedAt.current) / 1000)
      );
      setRows((prev) => [{ id: key, senderId, offset }, ...prev].slice(0, MAX_ROWS));
      setSelectedId(key);
      setFreshId(key);
      setFlight(null);
      inFlight.current = false;
      if (byUser) {
        const sender = senderById(senderId);
        setAnnouncement(
          `${sender.method} from ${sender.label} received. Moqa replied ${REPLY.status}.`
        );
      }
      if (queued.current) {
        const next = queued.current;
        queued.current = null;
        timers.current.push(window.setTimeout(() => fireRef.current(next, true), 140));
      }
    };

    if (reducedMotion.current) {
      land();
      return;
    }

    inFlight.current = true;
    setFlight({ senderId, key });
    timers.current.push(window.setTimeout(land, FLIGHT_MS));
  }, []);

  const fireRef = useRef(fire);
  fireRef.current = fire;

  // Plays itself until the visitor takes over, and never while off screen.
  useEffect(() => {
    if (!autoplay) return;
    const interval = window.setInterval(() => {
      if (reducedMotion.current || document.hidden || !inView.current) return;
      const sender = SENDERS[cursor.current % SENDERS.length];
      cursor.current += 1;
      fire(sender.id, false);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(interval);
  }, [autoplay, fire]);

  const selectedRow = rows.find((r) => r.id === selectedId) ?? rows[0];
  const shownSender = senderById(flight ? flight.senderId : selectedRow.senderId);
  const readSender = senderById(selectedRow.senderId);
  const bodyLines = readSender.body
    ? JSON.stringify(readSender.body, null, 2).split('\n')
    : null;
  const cmd = commandLines(shownSender);

  return (
    <div
      ref={root}
      onFocusCapture={(event) => {
        // Rows must not shift under a keyboard user. The play/pause control is
        // the one thing that may be focused without stopping the demo.
        if (!(event.target as HTMLElement).closest('[data-demo-toggle]')) {
          setAutoplay(false);
        }
      }}
      className={cn(
        // Elevation declared once: a shadow on a light page, a border on a dark one.
        'dark overflow-hidden rounded-panel border border-transparent shadow-overlay dark:border-border dark:shadow-none',
        className
      )}
    >
      <div className="bg-panel text-foreground">
        {/* Address bar */}
        <div className="flex h-11 items-center gap-3 border-b border-border px-4">
          <span className="inline-flex shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground">
            <LiveDot live />
            <span className="hidden sm:inline">Listening</span>
          </span>
          <span className="mono min-w-0 flex-1 truncate text-xs text-muted-foreground">
            {ENDPOINT_URL}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            data-demo-toggle
            className="h-9 w-9 sm:h-7 sm:w-7"
            aria-label={autoplay ? 'Pause the demo' : 'Play the demo'}
            onClick={() => setAutoplay((playing) => !playing)}
          >
            {autoplay ? <Pause /> : <Play />}
          </Button>
        </div>

        {/* The wire: a request in flight crosses the console left to right. */}
        <div className="relative h-px overflow-hidden bg-border" aria-hidden="true">
          {flight && (
            <span
              key={flight.key}
              className="animate-wire-sweep absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-accent to-transparent"
            />
          )}
        </div>

        <div className="grid lg:h-[26.5rem] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.85fr)_minmax(0,1.1fr)] lg:divide-x lg:divide-border">
          {/* 1 — Send */}
          <section className="flex min-w-0 flex-col border-b border-border p-4 lg:border-b-0">
            <ZoneLabel>Send from</ZoneLabel>
            <div className="mt-3 grid grid-cols-4 gap-1 rounded-lg border border-border bg-surface p-1">
              {SENDERS.map((sender) => {
                const active = shownSender.id === sender.id;
                return (
                  <button
                    key={sender.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setAutoplay(false);
                      fire(sender.id, true);
                    }}
                    className={cn(
                      'h-9 rounded-md text-xs font-medium transition-colors duration-150 ease-instrument sm:h-7',
                      active
                        ? 'bg-border text-foreground'
                        : 'text-muted-foreground hover:bg-border/50 hover:text-foreground'
                    )}
                  >
                    {sender.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between">
              <ZoneLabel>The call</ZoneLabel>
              <CopyButton
                value={fullCommand(shownSender)}
                message="Command copied"
                ariaLabel="Copy the curl command"
                className="h-9 w-9 sm:h-7 sm:w-7"
              />
            </div>
            <div className="mono mt-1 min-h-[4.25rem] space-y-1 text-xs leading-relaxed text-foreground">
              {cmd.map((line, i) => (
                <div key={`${shownSender.id}-${i}`} className="flex min-w-0">
                  <span className="w-4 shrink-0 select-none text-subtle-foreground">
                    {i === 0 ? '$' : ''}
                  </span>
                  <span className="truncate">{line}</span>
                  {i < cmd.length - 1 && (
                    <span className="shrink-0 pl-1.5 text-subtle-foreground">\</span>
                  )}
                </div>
              ))}
            </div>

            <div className="mt-5 lg:mt-auto">
              <ZoneLabel>The reply</ZoneLabel>
              <div className="mono mt-2 min-h-[4.5rem] rounded-lg border border-border bg-surface px-3 py-2.5 text-xs leading-relaxed">
                {flight ? (
                  <span className="inline-flex items-center gap-2 text-muted-foreground">
                    <span className="animate-live-breathe h-3.5 w-1.5 bg-accent" />
                    in flight
                  </span>
                ) : (
                  <>
                    <span className="block text-foreground">
                      HTTP/1.1 <span className="text-ok-fg">{REPLY.status}</span>{' '}
                      {REPLY.reason}
                    </span>
                    <span className="block text-muted-foreground">
                      content-type: application/json
                    </span>
                    <span className="block text-foreground">{REPLY.body}</span>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* 2 — It lands */}
          <section className="flex min-w-0 flex-col border-b border-border lg:border-b-0">
            <div className="flex items-center justify-between px-4 pb-2 pt-4">
              <ZoneLabel>Request log</ZoneLabel>
            </div>
            <ul className="h-[10.5rem] overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1">
              {rows.map((row) => {
                const sender = senderById(row.senderId);
                const selected = row.id === selectedRow.id;
                return (
                  <li key={row.id} className="relative">
                    {row.id === freshId && (
                      <span
                        aria-hidden="true"
                        className="animate-request-land pointer-events-none absolute inset-0"
                      />
                    )}
                    <button
                      type="button"
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => {
                        setAutoplay(false);
                        setSelectedId(row.id);
                      }}
                      className={cn(
                        'relative flex h-14 w-full items-center gap-3 px-4 text-left transition-colors duration-150 ease-instrument focus-visible:[outline-offset:-2px]',
                        selected ? 'bg-border/60' : 'hover:bg-border/30'
                      )}
                    >
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent"
                        />
                      )}
                      <MethodBadge method={sender.method} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-foreground">
                          {sender.event}
                        </span>
                        <span className="mono block truncate text-2xs text-muted-foreground">
                          {sender.ip}
                        </span>
                      </span>
                      <time className="mono shrink-0 text-2xs text-muted-foreground">
                        {clock(row.offset)}
                      </time>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* 3 — Read it */}
          <section className="flex min-w-0 flex-col">
            <div className="flex h-12 items-center gap-3 overflow-hidden px-4">
              <MethodBadge method={readSender.method} />
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                replied <StatusBadge status={REPLY.status} />
              </span>
              <span className="mono truncate text-2xs text-muted-foreground">
                {readSender.ip}
              </span>
              <time className="mono ml-auto shrink-0 text-2xs text-muted-foreground">
                {clock(selectedRow.offset)}
              </time>
            </div>

            <dl className="mono min-h-[3.25rem] border-y border-border px-4 py-2 text-2xs leading-relaxed">
              {readSender.headers.map(([name, value]) => (
                <div key={name} className="flex gap-3">
                  <dt className="w-32 shrink-0 truncate text-muted-foreground">
                    {name.toLowerCase()}
                  </dt>
                  <dd className="min-w-0 truncate text-foreground">{value}</dd>
                </div>
              ))}
              {readSender.query && (
                <div className="flex gap-3">
                  <dt className="w-32 shrink-0 text-muted-foreground">query</dt>
                  <dd className="min-w-0 truncate text-foreground">
                    {readSender.query.slice(1)}
                  </dd>
                </div>
              )}
            </dl>

            <div className="h-64 overflow-auto px-4 py-3 lg:h-auto lg:min-h-0 lg:flex-1">
              {bodyLines ? (
                <pre className="mono text-xs leading-relaxed text-muted-foreground">
                  <code>
                    {bodyLines.map((line, i) => (
                      <JsonLine key={i} line={line} />
                    ))}
                  </code>
                </pre>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  This request had no body. A health check often sends only a
                  query string, and Moqa captures that separately.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
