import type { WebhookEndpoint, WebhookRequest } from '@/lib/types';
import { DEMO_ENDPOINTS, DEMO_REQUESTS } from '@/lib/demo/data';

/**
 * Pure helpers shared by the marketing surfaces.
 *
 * Everything here is deterministic: the marketing pages are server-rendered and
 * then hydrated, so no `Date.now()`, no locale formatting and no
 * `window.location` may influence what is rendered.
 */

/** The deployed origin, matching `lib/utils.ts` and `lib/auth-config.ts`. */
export const DISPLAY_ORIGIN = 'https://usemoqa.xyz';

export const endpointUrl = (id: string) => `${DISPLAY_ORIGIN}/api/webhook/${id}`;

/**
 * The verbs the route handler exports. Marketing never shows a verb the product
 * would reject, so keep this in step with `app/api/webhook/[id]/route.ts`.
 */
export const ROUTED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** Newest first, and only verbs the real route answers. */
export const FEED_REQUESTS: WebhookRequest[] = DEMO_REQUESTS.filter((r) =>
  ROUTED_METHODS.includes(r.method.toUpperCase())
).sort((a, b) => b.timestamp.localeCompare(a.timestamp));

export function endpointFor(request: WebhookRequest): WebhookEndpoint | undefined {
  return DEMO_ENDPOINTS.find((e) => e.id === request.endpoint_id);
}

/** `2026-11-30T14:31:18.000Z` → `14:31:18`. Sliced, never locale-formatted. */
export const clockOf = (iso: string) => iso.slice(11, 19);

export function prettyBody(body: string): string | null {
  if (!body) return null;
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

const HEADER_LABEL: Record<string, string> = {
  'content-type': 'Content-Type',
  authorization: 'Authorization',
  'stripe-signature': 'Stripe-Signature',
  'x-github-event': 'X-GitHub-Event',
  'x-shopify-topic': 'X-Shopify-Topic',
};

/** Headers worth putting in a curl line — the ones that identify the sender. */
const CURL_HEADERS = Object.keys(HEADER_LABEL);

function oneLine(body: string) {
  try {
    return JSON.stringify(JSON.parse(body));
  } catch {
    return body.replace(/\n\s*/g, '');
  }
}

/**
 * The exact call that produced a captured request. Derived from the request
 * itself — method, query string, headers and body — so the command and the
 * payload beside it can never disagree.
 */
export function buildCurl(request: WebhookRequest): string {
  const query = new URLSearchParams(request.query_params).toString();
  const base = endpointUrl(request.endpoint_id);
  const target = query ? `${base}?${query}` : base;
  const method = request.method.toUpperCase();

  const parts = [`curl${method === 'GET' ? '' : ` -X ${method}`} '${target}'`];

  CURL_HEADERS.forEach((name) => {
    const value = request.headers[name];
    if (value) parts.push(`  -H '${HEADER_LABEL[name]}: ${value}'`);
  });

  if (request.body) parts.push(`  -d '${oneLine(request.body)}'`);

  return parts.join(' \\\n');
}
