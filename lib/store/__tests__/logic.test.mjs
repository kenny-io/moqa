// Run: node --test lib/store/__tests__/logic.test.mjs
// (Node >= 22.18 strips the TypeScript types; no test dependency is needed.)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ACCOUNT_EXISTS_MESSAGE,
  buildEndpointInsert,
  buildTestRequest,
  defaultResponseConfig,
  formatToken,
  isRepeatedSignUp,
  isResetRateLimit,
  mapEndpointRow,
  mapRequestRow,
  mapRows,
  mergeRequests,
  normalizeResponseConfig,
  normalizeTimestamp,
  signInErrorMessage,
  signUpErrorMessage,
  testRequestError,
  userFromAuth,
} from '../logic.ts';

const ID = '7b6f6f0e-51a5-4a53-9b0d-3b1f0c6f2a11';

/* --- Timestamps -------------------------------------------------------------- */

test('timestamps: PostgREST and realtime spellings become the same instant', () => {
  const iso = '2026-11-30T12:00:00.123Z';
  assert.equal(normalizeTimestamp('2026-11-30T12:00:00.123456+00:00'), iso);
  assert.equal(normalizeTimestamp('2026-11-30 12:00:00.123456+00'), iso);
  assert.equal(normalizeTimestamp('2026-11-30T12:00:00.123+00'), iso);
  assert.equal(normalizeTimestamp('2026-11-30T12:00:00.123Z'), iso);
  // An offset is honoured, not dropped.
  assert.equal(normalizeTimestamp('2026-11-30 14:00:00.123+02'), iso);
  assert.equal(normalizeTimestamp('2026-11-30T06:30:00.123-05:30'), iso);
});

test('timestamps: null and junk read as empty, never as "Invalid Date"', () => {
  for (const bad of [null, undefined, '', '   ', 'yesterday', 42, {}]) {
    assert.equal(normalizeTimestamp(bad), '', String(bad));
  }
});

/* --- Endpoint rows ------------------------------------------------------------ */

test('endpoint row: a complete production row maps field for field', () => {
  const endpoint = mapEndpointRow({
    id: ID,
    url: `/api/webhook/${ID}`,
    created_at: '2026-11-29T08:15:00+00:00',
    name: 'Stripe payments',
    response_config: {
      status_code: 503,
      headers: { 'Retry-After': '30' },
      body: 'down',
      content_type: 'text/plain',
      delay: 2,
    },
    is_private: true,
    auth_token: 'mq_sk_abc',
    user_id: 'user-1',
    temp_user_id: 'legacy-value',
  });
  assert.deepEqual(endpoint, {
    id: ID,
    url: `/api/webhook/${ID}`,
    created_at: '2026-11-29T08:15:00.000Z',
    name: 'Stripe payments',
    response_config: {
      status_code: 503,
      headers: { 'Retry-After': '30' },
      body: 'down',
      content_type: 'text/plain',
      delay: 2,
    },
    is_private: true,
    auth_token: 'mq_sk_abc',
    user_id: 'user-1',
  });
  // The unused production column never reaches the UI.
  assert.equal('temp_user_id' in endpoint, false);
});

test('endpoint row: every nullable production column has a safe default', () => {
  const endpoint = mapEndpointRow({
    id: ID,
    url: `/api/webhook/${ID}`,
    name: 'Bare',
    response_config: defaultResponseConfig(),
    created_at: null,
    is_private: null,
    auth_token: null,
    user_id: null,
    temp_user_id: null,
  });
  assert.equal(endpoint.created_at, '');
  assert.equal(endpoint.is_private, false);
  assert.equal('auth_token' in endpoint, false);
  assert.equal(endpoint.user_id, '');
});

test('endpoint row: a malformed response_config cannot break the response form', () => {
  assert.deepEqual(normalizeResponseConfig(null), defaultResponseConfig());
  assert.deepEqual(normalizeResponseConfig('{"status_code":200}'), defaultResponseConfig());
  assert.deepEqual(
    normalizeResponseConfig({
      status_code: '404',
      headers: null,
      body: null,
      content_type: 'text/html',
      delay: -3,
    }),
    { status_code: 404, headers: {}, body: '', content_type: 'application/json', delay: 0 }
  );
  // Out-of-range or non-numeric statuses fall back rather than reaching a badge.
  assert.equal(normalizeResponseConfig({ status_code: 9000 }).status_code, 200);
  assert.equal(normalizeResponseConfig({ status_code: 'teapot' }).status_code, 200);
});

test('endpoint row: a row without an id is dropped, not rendered', () => {
  assert.equal(mapEndpointRow({ name: 'orphan' }), null);
  assert.equal(mapEndpointRow(null), null);
  assert.deepEqual(mapRows([{ name: 'orphan' }, { id: ID, name: 'kept' }], mapEndpointRow).map((e) => e.name), ['kept']);
  assert.deepEqual(mapRows(null, mapEndpointRow), []);
});

/* --- Request rows ------------------------------------------------------------- */

test('request row: nullable columns default so the inspector can render them', () => {
  const request = mapRequestRow({
    id: 'r1',
    endpoint_id: null,
    method: 'post',
    headers: { 'content-type': 'application/json' },
    query_params: null,
    body: null,
    source_ip: 'unknown',
    timestamp: null,
  });
  assert.deepEqual(request, {
    id: 'r1',
    endpoint_id: '',
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    query_params: {},
    body: '',
    source_ip: 'unknown',
    // Formatting an invalid date throws in the log; a missing one is the epoch.
    timestamp: '1970-01-01T00:00:00.000Z',
  });
  assert.equal(Number.isNaN(Date.parse(request.timestamp)), false);
});

test('request row: non-string JSONB values are shown, not dropped or crashed on', () => {
  const request = mapRequestRow({
    id: 'r2',
    method: 'GET',
    headers: { 'x-count': 3, 'x-list': ['a', 'b'], 'x-null': null },
    query_params: { page: 2 },
    source_ip: '1.2.3.4',
    timestamp: '2026-11-30 12:00:00+00',
  });
  assert.deepEqual(request.headers, { 'x-count': '3', 'x-list': '["a","b"]' });
  assert.deepEqual(request.query_params, { page: '2' });
  assert.equal(request.timestamp, '2026-11-30T12:00:00.000Z');
});

const req = (id, timestamp) => ({
  id,
  endpoint_id: ID,
  method: 'POST',
  headers: {},
  query_params: {},
  body: '',
  source_ip: 'unknown',
  timestamp,
});

test('merge: an arrival goes on top and a row seen twice is listed once', () => {
  const existing = [req('b', '2026-11-30T12:00:02.000Z'), req('a', '2026-11-30T12:00:01.000Z')];
  const arrival = req('c', '2026-11-30T12:00:03.000Z');

  const afterArrival = mergeRequests(existing, [arrival]);
  assert.deepEqual(afterArrival.map((r) => r.id), ['c', 'b', 'a']);

  // The same row then comes back in a refetch (realtime and fetch overlap).
  const afterRefetch = mergeRequests(afterArrival, [arrival, ...existing]);
  assert.deepEqual(afterRefetch.map((r) => r.id), ['c', 'b', 'a']);
});

test('merge: a refetch after a reconnect fills the gap in timestamp order', () => {
  const held = [req('d', '2026-11-30T12:00:04.000Z'), req('a', '2026-11-30T12:00:01.000Z')];
  const fetched = [
    req('d', '2026-11-30T12:00:04.000Z'),
    req('c', '2026-11-30T12:00:03.000Z'),
    req('b', '2026-11-30T12:00:02.000Z'),
  ];
  assert.deepEqual(mergeRequests(held, fetched).map((r) => r.id), ['d', 'c', 'b', 'a']);
  // Inputs are left alone.
  assert.deepEqual(held.map((r) => r.id), ['d', 'a']);
});

/* --- Creating an endpoint ------------------------------------------------------ */

test('insert payload: a public endpoint carries no auth_token key at all', () => {
  const payload = buildEndpointInsert({
    id: ID,
    name: '  Stripe payments  ',
    isPrivate: false,
    userId: 'user-1',
    token: 'mq_sk_unused',
  });
  assert.deepEqual(payload, {
    id: ID,
    name: 'Stripe payments',
    url: `/api/webhook/${ID}`,
    is_private: false,
    user_id: 'user-1',
    response_config: defaultResponseConfig(),
  });
  assert.equal('auth_token' in payload, false);
});

test('insert payload: a private endpoint carries its token, and never temp_user_id', () => {
  const payload = buildEndpointInsert({
    id: ID,
    name: 'GitHub',
    isPrivate: true,
    userId: 'user-1',
    token: 'mq_sk_secret',
  });
  assert.equal(payload.is_private, true);
  assert.equal(payload.auth_token, 'mq_sk_secret');
  assert.equal(payload.user_id, 'user-1');
  assert.equal('temp_user_id' in payload, false);
});

test('insert payload: the default response is one the route can send', () => {
  const config = defaultResponseConfig();
  assert.doesNotThrow(() => JSON.parse(config.body));
  assert.doesNotThrow(() => new Response(config.body, { status: config.status_code }));
  // Each call is a fresh object: one endpoint's config is never another's.
  assert.notEqual(defaultResponseConfig(), defaultResponseConfig());
  assert.notEqual(defaultResponseConfig().headers, defaultResponseConfig().headers);
});

test('token: 16 random bytes become mq_sk_ plus 32 hex characters', () => {
  assert.equal(
    formatToken(new Uint8Array([0, 1, 15, 16, 255, 171, 205, 239, 0, 0, 0, 0, 0, 0, 0, 9])),
    'mq_sk_00010f10ffabcdef0000000000000009'
  );
  assert.match(formatToken(crypto.getRandomValues(new Uint8Array(16))), /^mq_sk_[0-9a-f]{32}$/);
});

/* --- Dashboard test request ---------------------------------------------------- */

test('test request: a POST to the endpoint that says the dashboard sent it', () => {
  const sentAt = '2026-11-30T12:00:00.000Z';
  const { url, init } = buildTestRequest({ id: ID, is_private: false }, sentAt);
  assert.equal(url, `/api/webhook/${ID}`);
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['Content-Type'], 'application/json');
  assert.equal('Authorization' in init.headers, false);

  const body = JSON.parse(init.body);
  assert.equal(body.event, 'moqa.test');
  assert.equal(body.source, 'moqa-dashboard');
  assert.equal(body.sent_at, sentAt);
  assert.match(body.message, /dashboard/i);
});

test('test request: a private endpoint is sent its bearer token, a public one never', () => {
  const privateRequest = buildTestRequest(
    { id: ID, is_private: true, auth_token: 'mq_sk_secret' },
    '2026-11-30T12:00:00.000Z'
  );
  assert.equal(privateRequest.init.headers.Authorization, 'Bearer mq_sk_secret');

  // A token left on a row that is no longer private must not be sent.
  const publicRequest = buildTestRequest(
    { id: ID, is_private: false, auth_token: 'mq_sk_stale' },
    '2026-11-30T12:00:00.000Z'
  );
  assert.equal('Authorization' in publicRequest.init.headers, false);
});

test('test request: the configured status is success even when it is an error code', () => {
  assert.equal(testRequestError(200, 200), null);
  assert.equal(testRequestError(503, 503), null);
  assert.equal(testRequestError(404, 404), null);
  assert.equal(testRequestError(401, 401), null);
});

test('test request: any other status is reported with what went wrong', () => {
  assert.match(testRequestError(404, 200), /not found/);
  assert.match(testRequestError(401, 200), /token/);
  assert.match(testRequestError(503, 200), /not recorded/);
  assert.match(testRequestError(502, 200), /replied 502, not the 200/);
});

/* --- Identity ------------------------------------------------------------------ */

test('user: the display name prefers profile metadata, then the email local part', () => {
  assert.deepEqual(
    userFromAuth({ id: 'u1', email: 'ada@example.com', user_metadata: { full_name: 'Ada Lovelace' } }),
    { id: 'u1', email: 'ada@example.com', name: 'Ada Lovelace' }
  );
  assert.equal(
    userFromAuth({ id: 'u1', email: 'ada@example.com', user_metadata: { user_name: 'ada-l' } }).name,
    'ada-l'
  );
  assert.equal(userFromAuth({ id: 'u1', email: 'ada@example.com', user_metadata: {} }).name, 'ada');
  assert.equal(userFromAuth({ id: 'u1', email: 'ada@example.com', user_metadata: { full_name: '  ' } }).name, 'ada');
  assert.deepEqual(userFromAuth({ id: 'u1', email: null }), { id: 'u1', email: '', name: 'Account' });
});

/* --- Auth outcomes ----------------------------------------------------------- */

test('sign-up: the placeholder for an existing account is not a new account', () => {
  // What Supabase returns for a confirmed address when email confirmation is on.
  assert.equal(isRepeatedSignUp({ user: { identities: [] }, session: null }), true);
  // A real new account waiting for its confirmation link.
  assert.equal(
    isRepeatedSignUp({ user: { identities: [{ provider: 'email' }] }, session: null }),
    false
  );
  // Signed straight in (confirmation off).
  assert.equal(isRepeatedSignUp({ user: { identities: [] }, session: {} }), false);
  // Older or partial payloads carry no identity list: do not guess.
  assert.equal(isRepeatedSignUp({ user: {}, session: null }), false);
  assert.equal(isRepeatedSignUp({ user: { identities: null }, session: null }), false);
  assert.equal(isRepeatedSignUp({ user: null, session: null }), false);
  assert.match(ACCOUNT_EXISTS_MESSAGE, /already has an account/);
});

test('sign-in: rejections say what to do next', () => {
  const fallback = 'Something went wrong. Try again.';
  // supabase-js 2.39 gives the message only; newer versions add a code.
  for (const error of [
    { message: 'Invalid login credentials' },
    { message: 'anything', code: 'invalid_credentials' },
  ]) {
    assert.match(signInErrorMessage(error, fallback), /do not match an account/);
    assert.match(signInErrorMessage(error, fallback), /Continue with GitHub/);
    assert.match(signInErrorMessage(error, fallback), /Forgot password/);
  }
  assert.match(
    signInErrorMessage({ message: 'Email not confirmed' }, fallback),
    /Confirm your email first/
  );
  // Anything else passes through; an empty message falls back.
  assert.equal(
    signInErrorMessage({ message: 'Email rate limit exceeded' }, fallback),
    'Email rate limit exceeded'
  );
  assert.equal(signInErrorMessage({}, fallback), fallback);
});

test('sign-up: an existing account reads the same whichever way the service says it', () => {
  const fallback = 'Something went wrong. Try again.';
  assert.equal(signUpErrorMessage({ message: 'User already registered' }, fallback), ACCOUNT_EXISTS_MESSAGE);
  assert.equal(signUpErrorMessage({ message: 'x', code: 'user_already_exists' }, fallback), ACCOUNT_EXISTS_MESSAGE);
  assert.equal(
    signUpErrorMessage({ message: 'Password should be at least 6 characters.' }, fallback),
    'Password should be at least 6 characters.'
  );
  assert.equal(signUpErrorMessage({}, fallback), fallback);
});

test('password reset: a rate limit is not reported, because only real accounts get one', () => {
  // The per-address cooldown and the project-wide mail limit, as the service words them.
  assert.equal(
    isResetRateLimit({ status: 429, message: 'For security purposes, you can only request this after 42 seconds.' }),
    true
  );
  assert.equal(isResetRateLimit({ code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' }), true);
  assert.equal(isResetRateLimit({ message: 'Email rate limit exceeded' }), true);
  // Refusals that say nothing about the address are still shown.
  assert.equal(isResetRateLimit({ status: 400, message: 'captcha verification process failed' }), false);
  assert.equal(isResetRateLimit({ message: 'Failed to fetch' }), false);
  assert.equal(isResetRateLimit({}), false);
});

