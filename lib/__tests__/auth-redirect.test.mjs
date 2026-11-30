// Run: node --test lib/__tests__/auth-redirect.test.mjs
// (Node >= 22.18 strips the TypeScript types; no test dependency is needed.)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEFAULT_NEXT_PATH,
  UPDATE_PASSWORD_PATH,
  isRecoverySession,
  resolveNextPath,
  withoutCallbackParams,
} from '../auth-redirect.ts';

const ORIGIN = 'https://app.example';

test('next: missing or empty goes to the dashboard', () => {
  assert.equal(DEFAULT_NEXT_PATH, '/dashboard');
  for (const absent of [null, undefined, '']) {
    assert.equal(resolveNextPath(absent), '/dashboard');
  }
});

test('next: the set-password page is allowed, exactly as written', () => {
  assert.equal(UPDATE_PASSWORD_PATH, '/auth/update-password');
  assert.equal(resolveNextPath('/auth/update-password'), '/auth/update-password');
});

test('next: another origin is never a destination', () => {
  for (const foreign of [
    'https://evil.example',
    'https://evil.example/auth/update-password',
    'http://evil.example/auth/update-password',
    '//evil.example',
    '//evil.example/auth/update-password',
    '/\\evil.example',
    '\\\\evil.example',
    'javascript:alert(1)',
    'data:text/html,x',
    `${ORIGIN}/auth/update-password`,
    'evil.example/auth/update-password',
  ]) {
    assert.equal(resolveNextPath(foreign), '/dashboard', foreign);
  }
});

test('next: a near miss on the allowed path is not the allowed path', () => {
  for (const near of [
    '/auth/update-password/',
    '/auth/update-password/../x',
    '/auth/update-password/../../dashboard',
    '/auth/update-password?x=1',
    '/auth/update-password#x',
    '/auth/update-password ',
    ' /auth/update-password',
    '/auth/update-password\n',
    '/auth/update-password\u0000',
    '/auth//update-password',
    '/auth/./update-password',
    'auth/update-password',
    '/auth/update-password@evil.example',
    '%2Fauth%2Fupdate-password',
    '/auth/update%2Dpassword',
  ]) {
    assert.equal(resolveNextPath(near), '/dashboard', JSON.stringify(near));
  }
});

test('next: case variants are not the allowed path', () => {
  for (const variant of [
    '/AUTH/UPDATE-PASSWORD',
    '/Auth/Update-Password',
    '/auth/Update-password',
    '/auth/update-Password',
  ]) {
    assert.equal(resolveNextPath(variant), '/dashboard', variant);
  }
});

test('next: other internal paths are not honoured', () => {
  for (const internal of [
    '/',
    '/docs',
    '/dashboard',
    '/dashboard/anything',
    '/auth/sign-in',
    '/auth/sign-up',
    '/auth/forgot-password',
    '/auth/callback',
    '/auth/callback?next=/auth/update-password',
    '/api/webhook/abc',
  ]) {
    assert.equal(resolveNextPath(internal), '/dashboard', internal);
  }
});

test('next: a value that is not a string is ignored', () => {
  for (const odd of [0, 1, true, {}, [], ['/auth/update-password']]) {
    assert.equal(resolveNextPath(odd), '/dashboard');
  }
});

test('next: whatever comes in, the result resolves on the same origin', () => {
  const inputs = [
    null,
    '',
    '/auth/update-password',
    '//evil.example',
    'https://evil.example',
    '/\\evil.example',
    '/auth/update-password/../x',
    '/AUTH/UPDATE-PASSWORD',
  ];
  for (const input of inputs) {
    const path = resolveNextPath(input);
    const resolved = new URL(path, ORIGIN);
    assert.equal(resolved.origin, ORIGIN, String(input));
    // A plain path: resolving it adds or changes nothing.
    assert.equal(resolved.pathname, path);
    assert.equal(resolved.search, '');
    assert.equal(resolved.hash, '');
  }
});

/* --- Recognising a recovery session ------------------------------------------ */

/** An unsigned token with the given claims, in the shape the auth service issues. */
function token(claims) {
  const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part(claims)}.signature`;
}

test('recovery: a session from a password link is recognised by its amr claim', () => {
  assert.equal(isRecoverySession(token({ sub: 'u', amr: [{ method: 'recovery', timestamp: 1 }] })), true);
  // Later methods are appended; recovery anywhere in the list counts.
  assert.equal(
    isRecoverySession(token({ amr: [{ method: 'recovery', timestamp: 1 }, { method: 'totp', timestamp: 2 }] })),
    true
  );
  // The plain-string form some versions use.
  assert.equal(isRecoverySession(token({ amr: ['recovery'] })), true);
});

test('recovery: every other way of signing in is not a recovery', () => {
  for (const method of ['password', 'oauth', 'otp', 'magiclink', 'email/signup', 'invite']) {
    assert.equal(isRecoverySession(token({ amr: [{ method, timestamp: 1 }] })), false, method);
  }
  assert.equal(isRecoverySession(token({ sub: 'u' })), false);
  assert.equal(isRecoverySession(token({ amr: 'recovery' })), false);
  assert.equal(isRecoverySession(token({ amr: [{ method: 'RECOVERY' }] })), false);
});

test('recovery: anything that is not a readable token is not a recovery', () => {
  for (const bad of [null, undefined, '', 'abc', 'a.b.c', 'a..c', `x.${Buffer.from('[1,2]').toString('base64url')}.y`, `x.${Buffer.from('"s"').toString('base64url')}.y`]) {
    assert.equal(isRecoverySession(bad), false, String(bad));
  }
});

test('recovery: a payload with non-ASCII claims and base64url characters still reads', () => {
  // Emails and names put characters in the payload whose base64url form uses - and _.
  const claims = { email: 'zoë+test@example.com', name: '???>>>', amr: [{ method: 'recovery' }] };
  assert.equal(isRecoverySession(token(claims)), true);
});


test('spent code: an address without a code is left alone', () => {
  assert.equal(withoutCallbackParams('/dashboard', ''), null);
  assert.equal(withoutCallbackParams('/dashboard', '?tab=response'), null);
  assert.equal(withoutCallbackParams('/auth/sign-in', '?link=invalid'), null);
  // `next` alone is not the callback's leftovers.
  assert.equal(withoutCallbackParams('/docs', '?next=/x'), null);
});

test('spent code: the code is removed and the path kept', () => {
  assert.equal(withoutCallbackParams('/dashboard', '?code=abc'), '/dashboard');
  assert.equal(
    withoutCallbackParams('/auth/update-password', '?code=abc'),
    '/auth/update-password'
  );
  // An empty code is still the callback's parameter.
  assert.equal(withoutCallbackParams('/dashboard', '?code='), '/dashboard');
});

test('spent code: `next` goes with it, other parameters stay in order', () => {
  assert.equal(
    withoutCallbackParams('/dashboard', '?code=abc&next=%2Fauth%2Fupdate-password'),
    '/dashboard'
  );
  assert.equal(
    withoutCallbackParams('/dashboard', '?a=1&code=abc&b=two%20words&next=/x'),
    '/dashboard?a=1&b=two+words'
  );
});

test('spent code: the result never retriggers the cleanup', () => {
  for (const search of ['?code=abc', '?code=a&code=b', '?x=1&code=abc&next=/y']) {
    const clean = withoutCallbackParams('/dashboard', search);
    const [path, rest = ''] = clean.split('?');
    assert.equal(withoutCallbackParams(path, rest ? `?${rest}` : ''), null);
  }
});
