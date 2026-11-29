'use client';

import { useId, useRef, useState } from 'react';
import { StatusBadge } from '@/components/moqa/method-badge';
import { cn } from '@/lib/utils';

/**
 * The second argument for Moqa, made playable: you do not only watch requests,
 * you decide what the sender gets back. The controls mirror the four fields the
 * dashboard's Response tab really edits — nothing here is a feature the product
 * lacks.
 */

const STATUSES = [
  {
    code: 200,
    reason: 'OK',
    body: '{\n  "received": true\n}',
    use: 'The happy path. Confirm the sender marks the delivery as done.',
  },
  {
    code: 404,
    reason: 'Not Found',
    body: '{\n  "error": "not_found"\n}',
    use: 'Find out whether the sender gives up or keeps trying when the target is gone.',
  },
  {
    code: 429,
    reason: 'Too Many Requests',
    body: '{\n  "error": "rate_limited"\n}',
    use: 'See how the sender backs off when it is told to slow down.',
  },
  {
    code: 503,
    reason: 'Service Unavailable',
    body: '{\n  "error": "upstream_unavailable"\n}',
    use: 'Force a failure, then watch the retries arrive in the log one by one.',
  },
];

const DELAYS = [
  { seconds: 0, label: 'None', note: 'Answers immediately.' },
  { seconds: 2, label: '2 s', note: 'Holds the connection for 2 seconds first.' },
  {
    seconds: 5,
    label: '5 s',
    note: 'Holds for 5 seconds, enough to see how the sender treats a slow endpoint.',
  },
];

/**
 * A radio group built from buttons rather than native radios: React 18 leaves
 * controlled `<input type="radio">` groups unchecked after hydration, so the
 * selected option was not the Tab target. One Tab stop, arrows move and select.
 */
function Segmented<T extends string | number>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const labelId = useId();
  const group = useRef<HTMLDivElement>(null);

  const move = (from: number, delta: number) => {
    const next = (from + delta + options.length) % options.length;
    onChange(options[next].value);
    group.current
      ?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
      [next]?.focus();
  };

  return (
    <div>
      <p id={labelId} className="text-xs font-medium text-muted-foreground">
        {legend}
      </p>
      <div
        ref={group}
        role="radiogroup"
        aria-labelledby={labelId}
        className="mt-2 inline-flex gap-1 rounded-lg border border-border bg-inset p-1"
      >
        {options.map((option, index) => {
          const checked = option.value === value;
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                  event.preventDefault();
                  move(index, 1);
                } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  move(index, -1);
                }
              }}
              className={cn(
                'mono inline-flex h-9 min-w-[3.25rem] items-center justify-center rounded-md px-3 text-xs font-medium transition-colors duration-150 ease-instrument sm:h-8',
                checked
                  ? 'bg-panel text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ReplyBuilder() {
  const [code, setCode] = useState(503);
  const [delay, setDelay] = useState(2);

  const status = STATUSES.find((s) => s.code === code) ?? STATUSES[0];
  const hold = DELAYS.find((d) => d.seconds === delay) ?? DELAYS[0];

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
      <div>
        <h2 className="text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl">
          A request bin shows you the request. Moqa writes the reply.
        </h2>
        <p className="mt-4 max-w-md text-base text-muted-foreground">
          Choose the status, the body and how long to wait. It is the fastest way
          to learn what a provider does when your endpoint is slow, broken or
          gone, before production teaches you.
        </p>

        <div className="mt-8 flex flex-wrap gap-x-8 gap-y-5">
          <Segmented
            legend="Status"
            value={code}
            onChange={setCode}
            options={STATUSES.map((s) => ({ value: s.code, label: String(s.code) }))}
          />
          <Segmented
            legend="Delay"
            value={delay}
            onChange={setDelay}
            options={DELAYS.map((d) => ({ value: d.seconds, label: d.label }))}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-panel border border-border bg-panel">
        <div className="flex min-h-[44px] items-center justify-between gap-3 border-b border-border px-4">
          <h3 className="text-2xs font-semibold uppercase tracking-wider text-subtle-foreground">
            What the sender receives
          </h3>
          <span className="mono inline-flex items-center gap-2 text-2xs text-muted-foreground">
            {delay > 0 && <span>after {delay} s</span>}
            <StatusBadge status={status.code} />
          </span>
        </div>

        <pre className="mono overflow-x-auto px-5 py-6 text-sm leading-relaxed text-foreground">
          <code>
            <span className="block">
              HTTP/1.1 {status.code} {status.reason}
            </span>
            <span className="block text-muted-foreground">
              Content-Type: application/json
            </span>
            <span className="block">&nbsp;</span>
            {status.body}
          </code>
        </pre>

        <p
          className="border-t border-border bg-inset px-4 py-3 text-sm text-muted-foreground"
          aria-live="polite"
        >
          <span className="text-foreground">{status.use}</span> {hold.note}
        </p>
      </div>
    </div>
  );
}
