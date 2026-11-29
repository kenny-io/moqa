import { format, isSameDay, isSameYear } from 'date-fns';
import type { ResponseConfig, WebhookRequest } from '@/lib/types';

/**
 * Pure logic for the inspector surfaces. No React, no DOM — everything here is
 * exercised by `__tests__/logic.test.mjs`.
 */

/* -------------------------------------------------------------------------- */
/* Requests                                                                    */
/* -------------------------------------------------------------------------- */

export type BodyLanguage = 'json' | 'xml' | 'plaintext';

/** HTTP header names are case-insensitive; captured headers may use any case. */
export function headerValue(
  headers: Record<string, string>,
  name: string
): string | undefined {
  const wanted = name.toLowerCase();
  const key = Object.keys(headers).find((k) => k.toLowerCase() === wanted);
  return key === undefined ? undefined : headers[key];
}

/** `application/json; charset=utf-8` -> `application/json` */
export function mediaType(contentType: string | undefined): string {
  return (contentType ?? '').split(';')[0].trim().toLowerCase();
}

function parsesAsJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** The declared content type wins; an undeclared body is sniffed. */
export function detectBodyLanguage(
  body: string,
  contentType: string | undefined
): BodyLanguage {
  const type = mediaType(contentType);
  if (type.includes('json')) return 'json';
  if (type.includes('xml') || type.includes('html')) return 'xml';
  if (type) return 'plaintext';

  const trimmed = body.trim();
  if (!trimmed) return 'plaintext';
  if (/^[\[{"]/.test(trimmed) && parsesAsJson(trimmed)) return 'json';
  if (trimmed.startsWith('<')) return 'xml';
  return 'plaintext';
}

/** Pretty-prints JSON; anything else (including broken JSON) is left as sent. */
export function prettyBody(body: string, language: BodyLanguage): string {
  if (language !== 'json') return body;
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1000 * 1000) return `${(bytes / 1000).toFixed(1)} kB`;
  return `${(bytes / (1000 * 1000)).toFixed(1)} MB`;
}

export function queryString(params: Record<string, string>): string {
  const entries = Object.entries(params);
  if (entries.length === 0) return '';
  return `?${entries
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')}`;
}

/** One line for the log: the query if there is one, else what the body is. */
export function requestSummary(
  request: Pick<WebhookRequest, 'headers' | 'query_params' | 'body'>
): string {
  const query = queryString(request.query_params);
  if (query) return query;
  const type = mediaType(headerValue(request.headers, 'content-type'));
  if (type) return type;
  return request.body ? 'no content type' : 'no body';
}

/**
 * Selection rule for the request log.
 * - A selection that still exists is never replaced, so arrivals cannot steal it.
 * - With nothing selected (or the selected request gone), the newest wins.
 * `requests` is newest-first.
 */
export function resolveSelection(
  currentId: string | null,
  requests: ReadonlyArray<Pick<WebhookRequest, 'id'>>
): string | null {
  if (currentId !== null && requests.some((r) => r.id === currentId)) {
    return currentId;
  }
  return requests.length > 0 ? requests[0].id : null;
}

/**
 * The date shown beside a log row's time, or null for a request from today.
 * The log lists times only, so without it yesterday's 18:20 would sit under
 * today's 02:31 with nothing to tell them apart. Local calendar days.
 */
export function rowDateLabel(timestamp: number, now: number): string | null {
  if (Number.isNaN(timestamp) || isSameDay(timestamp, now)) return null;
  return format(timestamp, isSameYear(timestamp, now) ? 'd MMM' : 'd MMM yyyy');
}

/**
 * Where an arrow key moves focus in the request log, which is one Tab stop.
 * Returns null for keys the log does not handle. Movement stops at the ends
 * rather than wrapping: the log is a timeline, not a menu.
 */
export function nextRowIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowDown':
      return Math.min(current + 1, count - 1);
    case 'ArrowUp':
      return Math.max(current - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Calling an endpoint                                                         */
/* -------------------------------------------------------------------------- */

export function maskToken(token: string): string {
  const visible = token.startsWith('mq_sk_') ? 'mq_sk_' : '';
  return `${visible}${'•'.repeat(12)}`;
}

export function buildCurl({
  url,
  token,
  multiline = true,
}: {
  url: string;
  token?: string;
  multiline?: boolean;
}): string {
  const parts = [
    `curl -X POST '${url}'`,
    `-H 'Content-Type: application/json'`,
    ...(token ? [`-H 'Authorization: Bearer ${token}'`] : []),
    `-d '{"event":"ping"}'`,
  ];
  return parts.join(multiline ? ' \\\n  ' : ' ');
}

/* -------------------------------------------------------------------------- */
/* Response config form                                                        */
/* -------------------------------------------------------------------------- */

export type ContentType = ResponseConfig['content_type'];

export const CONTENT_TYPES: ContentType[] = [
  'application/json',
  'text/plain',
  'application/xml',
];

/**
 * The edit buffer. Numbers stay as the raw strings the user typed, so an empty
 * or half-typed field is never coerced behind their back.
 */
export interface ResponseDraft {
  status: string;
  contentType: ContentType;
  body: string;
  delay: string;
}

export type DraftField = 'status' | 'body' | 'delay';
export type DraftErrors = Record<DraftField, string | null>;

export function draftFromConfig(config: ResponseConfig): ResponseDraft {
  return {
    status: String(config.status_code),
    contentType: config.content_type,
    body: config.body,
    delay: String(config.delay),
  };
}

const WHOLE_NUMBER = /^\d+$/;

/**
 * What the webhook route can actually send. It builds its reply with
 * `new Response(body, { status })`, which throws outside 200-599 — the route
 * would answer 500 instead of the scripted status.
 */
export const STATUS_MIN = 200;
export const STATUS_MAX = 599;

/**
 * Statuses that must not carry a body. The route always passes the configured
 * body to `Response`, and even an empty string counts as one, so these throw
 * too. They are refused outright rather than "only with an empty body".
 */
export const BODILESS_STATUSES: ReadonlyArray<number> = [204, 205, 304];

export function parseStatus(raw: string): number | null {
  const value = raw.trim();
  if (!WHOLE_NUMBER.test(value)) return null;
  const status = Number(value);
  return status >= STATUS_MIN && status <= STATUS_MAX ? status : null;
}

export function validateStatus(raw: string): string | null {
  if (raw.trim() === '') {
    return `Enter a status code from ${STATUS_MIN} to ${STATUS_MAX}.`;
  }
  const status = parseStatus(raw);
  if (status === null) {
    return `Status code must be a whole number from ${STATUS_MIN} to ${STATUS_MAX}.`;
  }
  if (BODILESS_STATUSES.includes(status)) {
    return `An endpoint cannot reply ${status}: that status forbids a body. Use 200 with an empty body instead.`;
  }
  return null;
}

export function parseDelay(raw: string): number | null {
  const value = raw.trim();
  if (!WHOLE_NUMBER.test(value)) return null;
  const delay = Number(value);
  return delay <= 60 ? delay : null;
}

export function validateDelay(raw: string): string | null {
  if (raw.trim() === '') return 'Enter a delay from 0 to 60 seconds.';
  if (parseDelay(raw) === null) {
    return 'Delay must be a whole number of seconds from 0 to 60.';
  }
  return null;
}

/** Only a JSON response is parsed. An empty body is a legitimate response. */
export function validateBody(body: string, contentType: ContentType): string | null {
  if (contentType !== 'application/json') return null;
  if (body.trim() === '') return null;
  try {
    JSON.parse(body);
    return null;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'could not be parsed';
    return `This is not valid JSON. ${reason}`;
  }
}

export function validateDraft(draft: ResponseDraft): DraftErrors {
  return {
    status: validateStatus(draft.status),
    body: validateBody(draft.body, draft.contentType),
    delay: validateDelay(draft.delay),
  };
}

export function hasErrors(errors: DraftErrors): boolean {
  return Boolean(errors.status || errors.body || errors.delay);
}

export function isDraftDirty(draft: ResponseDraft, saved: ResponseConfig): boolean {
  return (
    draft.status.trim() !== String(saved.status_code) ||
    draft.delay.trim() !== String(saved.delay) ||
    draft.contentType !== saved.content_type ||
    draft.body !== saved.body
  );
}

/** Returns null while the draft is invalid. Response headers are carried over. */
export function draftToConfig(
  draft: ResponseDraft,
  saved: ResponseConfig
): ResponseConfig | null {
  if (hasErrors(validateDraft(draft))) return null;
  const status = parseStatus(draft.status);
  const delay = parseDelay(draft.delay);
  if (status === null || delay === null) return null;
  return {
    ...saved,
    status_code: status,
    content_type: draft.contentType,
    body: draft.body,
    delay,
  };
}

/** Pretty-printed JSON, or null when the text does not parse. */
export function formatJson(body: string): string | null {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return null;
  }
}

const REASON_PHRASES: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  301: 'Moved Permanently',
  302: 'Found',
  304: 'Not Modified',
  307: 'Temporary Redirect',
  308: 'Permanent Redirect',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

export function statusText(status: number): string {
  if (REASON_PHRASES[status]) return REASON_PHRASES[status];
  if (status >= 500) return 'Server error';
  if (status >= 400) return 'Client error';
  if (status >= 300) return 'Redirect';
  if (status >= 200) return 'Success';
  return 'Informational';
}

export function delayText(seconds: number): string {
  if (seconds === 0) return 'with no delay';
  return `after ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
}

/* -------------------------------------------------------------------------- */
/* Theme tokens -> Monaco                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Converts a CSS custom-property HSL triplet (`222 22% 10%`) to the hex Monaco
 * needs, so the editor is themed from the design tokens instead of a second,
 * hand-kept palette. Returns null for anything it cannot read.
 */
export function hslTripletToHex(triplet: string, alpha?: number): string | null {
  const match = triplet
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)(?:deg)?[\s,]+(\d+(?:\.\d+)?)%[\s,]+(\d+(?:\.\d+)?)%$/);
  if (!match) return null;

  const h = (((Number(match[1]) % 360) + 360) % 360) / 360;
  const s = Math.min(100, Number(match[2])) / 100;
  const l = Math.min(100, Number(match[3])) / 100;

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const hex = (value: number) =>
    Math.round(Math.min(1, Math.max(0, value)) * 255)
      .toString(16)
      .padStart(2, '0');

  const rgb =
    s === 0
      ? [l, l, l]
      : [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)];

  return `#${rgb.map(hex).join('')}${alpha === undefined ? '' : hex(alpha)}`;
}
