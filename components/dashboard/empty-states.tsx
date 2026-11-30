'use client';

import { ArrowLeft, Plus, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMoqaStore } from '@/lib/store';

const LIVE_STEPS = [
  'Create an endpoint and copy its URL.',
  'Paste the URL into Stripe, GitHub, or a curl command.',
  'Read each request here the moment it lands.',
];

/** The demo build records nothing from outside, so it must not suggest it. */
const DEMO_STEPS = [
  'Create an endpoint.',
  'Use Send test request to simulate a call to it.',
  'Read each request here the moment it lands.',
];

/** Zero endpoints: say what an endpoint is, then offer the one useful action. */
export function NoEndpoints({
  onCreate,
}: {
  onCreate: React.MouseEventHandler<HTMLButtonElement>;
}) {
  const { mode } = useMoqaStore();
  const STEPS = mode === 'demo' ? DEMO_STEPS : LIVE_STEPS;
  return (
    <div className="flex h-full items-center justify-center overflow-y-auto px-4 py-10 sm:px-6">
      <div className="w-full max-w-md">
        <h1 className="text-xl font-semibold text-foreground">
          Create your first endpoint
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          An endpoint is a unique URL you can point any service at. Moqa records
          every request that hits it and replies with the status and body you
          script.
        </p>

        <ol className="mt-6 border-t border-border">
          {STEPS.map((step, index) => (
            <li
              key={step}
              className="flex items-baseline gap-3 border-b border-border py-3 text-sm text-foreground"
            >
              <span aria-hidden="true" className="mono text-xs text-muted-foreground">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <Button className="mt-6" onClick={onCreate}>
          <Plus aria-hidden="true" className="h-4 w-4" />
          New endpoint
        </Button>
      </div>
    </div>
  );
}

/** Endpoints exist but none is open. Only reachable beside the list. */
export function NoEndpointSelected() {
  return (
    <div className="flex h-full items-center justify-center overflow-y-auto px-6 py-10">
      <div className="max-w-sm">
        <h1 className="text-lg font-semibold text-foreground">No endpoint selected</h1>
        <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
          <ArrowLeft aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          Pick an endpoint from the list to see the requests it has captured and
          edit how it responds.
        </p>
      </div>
    </div>
  );
}

/** The endpoint list could not be loaded. Says so, and offers the one fix. */
export function EndpointsUnavailable({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex h-full items-center justify-center overflow-y-auto px-4 py-10 sm:px-6"
    >
      <div className="w-full max-w-sm">
        <h1 className="text-lg font-semibold text-foreground">{message}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          They are unaffected and keep capturing traffic. Check your connection
          and try again.
        </p>
        <Button variant="outline" className="mt-5" onClick={onRetry}>
          <RotateCw aria-hidden="true" className="h-4 w-4" />
          Try again
        </Button>
      </div>
    </div>
  );
}
