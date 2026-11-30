import type { ResponseConfig, WebhookEndpoint, WebhookRequest } from '@/lib/types';

/**
 * Pure store logic shared by the demo and live providers. No React, no DOM, no
 * Supabase — everything here is exercised by `__tests__/logic.test.mjs`.
 */

/** How long a request counts as "just arrived" — the length of the highlight. */
export const LANDING_WINDOW_MS = 1600;

/** The live inspector loads at most this many requests per endpoint. */
export const REQUEST_PAGE_SIZE = 200;

type Row = Record<string, unknown>;

/* -------------------------------------------------------------------------- */
/* Reading rows                                                                */
/* -------------------------------------------------------------------------- */

const CONTENT_TYPES: ResponseConfig['content_type'][] = [
  'application/json',
  'text/plain',
  'application/xml',
];

export function defaultResponseConfig(): ResponseConfig {
  return {
    status_code: 200,
    headers: {},
    body: '{\n  "message": "OK"\n}',
    content_type: 'application/json',
    delay: 0,
  };
}

function isPlainObject(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** JSONB maps can hold anything; the UI renders string values only. */
function asStringMap(value: unknown): Record<string, string> {
  if (!isPlainObject(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry === null || entry === undefined) continue;
    out[key] = typeof entry === 'string' ? entry : JSON.stringify(entry);
  }
  return out;
}

function asInteger(value: unknown, fallback: number, min: number, max: number): number {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return fallback;
  const whole = Math.trunc(parsed);
  return whole < min || whole > max ? fallback : whole;
}

/**
 * Postgres timestamps reach the browser in more than one spelling: PostgREST
 * sends `2026-11-30T12:00:00.123456+00:00`, realtime may send
 * `2026-11-30 12:00:00.123456+00`. Both become one ISO string so rows sort and
 * compare the same way wherever they came from. Unreadable input yields `''`.
 */
export function normalizeTimestamp(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') return '';
  const spelled = value
    .trim()
    .replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T')
    // A bare hour offset (`+00`) is not valid ISO 8601 for `Date`.
    .replace(/(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+-]\d{2})$/, '$1:00');
  const time = Date.parse(spelled);
  return Number.isNaN(time) ? '' : new Date(time).toISOString();
}

export function normalizeResponseConfig(value: unknown): ResponseConfig {
  const fallback = defaultResponseConfig();
  if (!isPlainObject(value)) return fallback;
  const contentType = CONTENT_TYPES.find((type) => type === value.content_type);
  return {
    status_code: asInteger(value.status_code, fallback.status_code, 100, 599),
    headers: asStringMap(value.headers),
    body: asString(value.body),
    content_type: contentType ?? fallback.content_type,
    delay: asInteger(value.delay, 0, 0, Number.MAX_SAFE_INTEGER),
  };
}

/**
 * A `webhook_endpoints` row as the UI's `WebhookEndpoint`. Production allows
 * null in `created_at`, `is_private`, `auth_token` and `user_id`, and carries a
 * `temp_user_id` column the app never reads; it is dropped here.
 */
export function mapEndpointRow(row: unknown): WebhookEndpoint | null {
  if (!isPlainObject(row)) return null;
  const id = asString(row.id);
  if (id === '') return null;
  const token = asString(row.auth_token);
  return {
    id,
    url: asString(row.url, `/api/webhook/${id}`),
    created_at: normalizeTimestamp(row.created_at),
    name: asString(row.name, 'Untitled endpoint'),
    response_config: normalizeResponseConfig(row.response_config),
    is_private: row.is_private === true,
    ...(token !== '' ? { auth_token: token } : {}),
    user_id: asString(row.user_id),
  };
}

/** The Unix epoch: where a request with no readable timestamp sorts and reads. */
const UNKNOWN_TIME = new Date(0).toISOString();

/**
 * A `webhook_requests` row as the UI's `WebhookRequest`. `query_params`,
 * `body`, `endpoint_id` and `timestamp` are nullable in production.
 */
export function mapRequestRow(row: unknown): WebhookRequest | null {
  if (!isPlainObject(row)) return null;
  const id = asString(row.id);
  if (id === '') return null;
  return {
    id,
    endpoint_id: asString(row.endpoint_id),
    method: asString(row.method, 'GET').toUpperCase(),
    headers: asStringMap(row.headers),
    query_params: asStringMap(row.query_params),
    body: asString(row.body),
    source_ip: asString(row.source_ip, 'unknown'),
    // The log formats this with date-fns, which throws on an invalid date.
    timestamp: normalizeTimestamp(row.timestamp) || UNKNOWN_TIME,
  };
}

export function mapRows<T>(rows: unknown, map: (row: unknown) => T | null): T[] {
  if (!Array.isArray(rows)) return [];
  return rows.map(map).filter((item): item is T => item !== null);
}

/**
 * Folds `incoming` into `existing`: one entry per id (incoming wins), newest
 * first. Used for both a realtime arrival and a refetch, so a row delivered by
 * both paths is never listed twice.
 */
export function mergeRequests(
  existing: ReadonlyArray<WebhookRequest>,
  incoming: ReadonlyArray<WebhookRequest>
): WebhookRequest[] {
  const byId = new Map<string, WebhookRequest>();
  for (const request of existing) byId.set(request.id, request);
  for (const request of incoming) byId.set(request.id, request);
  return Array.from(byId.values()).sort((a, b) =>
    b.timestamp.localeCompare(a.timestamp)
  );
}

/* -------------------------------------------------------------------------- */
/* Writing rows                                                                */
/* -------------------------------------------------------------------------- */

// A type alias, not an interface, so it is assignable to an insert payload.
export type EndpointInsert = {
  id: string;
  name: string;
  url: string;
  is_private: boolean;
  auth_token?: string;
  user_id: string;
  response_config: ResponseConfig;
};

/**
 * The insert payload for a new endpoint. `auth_token` is present only for a
 * private endpoint, and `temp_user_id` is never written.
 */
export function buildEndpointInsert(input: {
  id: string;
  name: string;
  isPrivate: boolean;
  userId: string;
  token: string;
}): EndpointInsert {
  return {
    id: input.id,
    name: input.name.trim(),
    url: `/api/webhook/${input.id}`,
    is_private: input.isPrivate,
    ...(input.isPrivate ? { auth_token: input.token } : {}),
    user_id: input.userId,
    response_config: defaultResponseConfig(),
  };
}

/** `mq_sk_` plus 32 hex characters drawn from the bytes it is given. */
export function formatToken(bytes: ArrayLike<number>): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += (bytes[i] & 0xff).toString(16).padStart(2, '0');
  }
  return `mq_sk_${hex}`;
}

/* -------------------------------------------------------------------------- */
/* Dashboard test request                                                      */
/* -------------------------------------------------------------------------- */

export const TEST_REQUEST_EVENT = 'moqa.test';

export interface TestRequest {
  /** Same-origin path, so the browser sends it to this deployment. */
  url: string;
  init: {
    method: 'POST';
    headers: Record<string, string>;
    body: string;
  };
}

/**
 * The request "Send test request" fires in live mode: a real POST to the
 * endpoint's own URL whose body says plainly that the dashboard sent it.
 */
export function buildTestRequest(
  endpoint: Pick<WebhookEndpoint, 'id' | 'is_private' | 'auth_token'>,
  sentAt: string
): TestRequest {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Moqa-Test': 'dashboard',
  };
  if (endpoint.is_private && endpoint.auth_token) {
    headers.Authorization = `Bearer ${endpoint.auth_token}`;
  }
  return {
    url: `/api/webhook/${encodeURIComponent(endpoint.id)}`,
    init: {
      method: 'POST',
      headers,
      body: JSON.stringify({
        event: TEST_REQUEST_EVENT,
        source: 'moqa-dashboard',
        message: 'Test request sent from the Moqa dashboard',
        sent_at: sentAt,
      }),
    },
  };
}

/**
 * Reads the reply to a test request. An endpoint is scripted to answer with
 * any status, so the configured status — even a 500 — is a success. Anything
 * else means the request did not reach the endpoint's own response.
 */
export function testRequestError(
  status: number,
  configuredStatus: number
): string | null {
  if (status === configuredStatus) return null;
  if (status === 404) return 'This endpoint was not found. It may have been deleted.';
  if (status === 401) return 'The endpoint rejected its bearer token.';
  if (status === 503) return 'No datastore is attached, so the request was not recorded.';
  return `The endpoint replied ${status}, not the ${configuredStatus} it is set to return.`;
}

/* -------------------------------------------------------------------------- */
/* Identity                                                                    */
/* -------------------------------------------------------------------------- */

export interface StoreUser {
  id: string;
  email: string;
  name: string;
}

/** A display identity from a Supabase auth user. */
export function userFromAuth(input: {
  id: string;
  email?: string | null;
  user_metadata?: unknown;
}): StoreUser {
  const email = input.email ?? '';
  const meta = isPlainObject(input.user_metadata) ? input.user_metadata : {};
  const named = [meta.full_name, meta.name, meta.user_name, meta.preferred_username]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .find((value) => value !== '');
  return {
    id: input.id,
    email,
    name: named ?? (email.split('@')[0] || 'Account'),
  };
}

/* --- Auth outcomes ----------------------------------------------------------- */

export const ACCOUNT_EXISTS_MESSAGE =
  'This email already has an account. Sign in instead. If you joined with GitHub, use Continue with GitHub.';

/**
 * A sign-up for an address that already has a confirmed account.
 *
 * When a project confirms email addresses, Supabase answers this with a
 * success and a placeholder user rather than an error: no account is created
 * and no mail is sent. The placeholder is recognisable by its empty identity
 * list. Treating it as a real sign-up tells the visitor to wait for a link
 * that will never arrive.
 */
export function isRepeatedSignUp(data: {
  user?: { identities?: unknown[] | null } | null;
  session?: unknown;
}): boolean {
  if (data.session || !data.user) return false;
  return Array.isArray(data.user.identities) && data.user.identities.length === 0;
}

/**
 * Sign-in rejections the visitor can act on, in words that say how.
 *
 * "Invalid login credentials" is also what an account created through GitHub
 * gets, because it has no password to match.
 */
export function signInErrorMessage(
  error: { message?: string; code?: string },
  fallback: string
): string {
  const message = error.message ?? '';
  if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return 'That email and password do not match an account. If you joined with GitHub, use Continue with GitHub, or use Forgot password to set one.';
  }
  if (error.code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return 'Confirm your email first. Open the link we sent when you signed up.';
  }
  return message || fallback;
}

/**
 * A sign-up the auth service refused. Projects that do not confirm addresses
 * answer an existing account with an error rather than the placeholder that
 * `isRepeatedSignUp` recognises; both get the same words.
 */
export function signUpErrorMessage(
  error: { message?: string; code?: string },
  fallback: string
): string {
  const message = error.message ?? '';
  if (error.code === 'user_already_exists' || /already registered/i.test(message)) {
    return ACCOUNT_EXISTS_MESSAGE;
  }
  return message || fallback;
}

/**
 * Whether a refused password-reset request was a rate limit.
 *
 * The auth service only rate-limits requests that would send mail, which
 * means only addresses that have an account. Showing that refusal would tell
 * anyone typing an address whether it is registered, so the caller treats it
 * as accepted: a link was mailed moments ago, or will not be, and the
 * confirmation already tells the owner to wait and check spam.
 */
export function isResetRateLimit(error: {
  status?: number;
  code?: string;
  message?: string;
}): boolean {
  if (error.status === 429) return true;
  if (error.code && /rate_limit/.test(error.code)) return true;
  return /rate limit|for security purposes/i.test(error.message ?? '');
}

