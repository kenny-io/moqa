// Run: node --test components/inspector/__tests__/logic.test.mjs
// (Node >= 22.18 strips the TypeScript types; no test dependency is needed.)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildCurl,
  byteLength,
  delayText,
  detectBodyLanguage,
  draftFromConfig,
  draftToConfig,
  formatBytes,
  formatJson,
  hasErrors,
  headerValue,
  hslTripletToHex,
  isDraftDirty,
  maskToken,
  nextRowIndex,
  prettyBody,
  requestSummary,
  resolveSelection,
  rowDateLabel,
  statusText,
  validateBody,
  validateDelay,
  validateDraft,
  validateStatus,
} from '../logic.ts';

const saved = {
  status_code: 200,
  headers: { 'X-Moqa-Handled': 'true' },
  body: '{\n  "received": true\n}',
  content_type: 'application/json',
  delay: 0,
};

/* --- Bug 1: the response body must be typeable ----------------------------- */

test('every prefix of a JSON body is a legal draft; only validity changes', () => {
  const target = '{"ok": true, "items": [1, 2]}';
  let draft = { ...draftFromConfig(saved), body: '' };
  const invalidPrefixes = [];
  for (const char of target) {
    // The form stores whatever was typed. Nothing here can reject a keystroke.
    draft = { ...draft, body: draft.body + char };
    if (validateBody(draft.body, draft.contentType)) invalidPrefixes.push(draft.body);
  }
  assert.equal(draft.body, target);
  assert.ok(invalidPrefixes.includes('{'), 'the first "{" is invalid JSON yet kept');
  assert.equal(validateBody(draft.body, draft.contentType), null);
});

test('invalid JSON reports an error and blocks conversion to a config', () => {
  const draft = { ...draftFromConfig(saved), body: '{"ok": tru' };
  const errors = validateDraft(draft);
  assert.match(errors.body, /^This is not valid JSON\./);
  assert.equal(hasErrors(errors), true);
  assert.equal(draftToConfig(draft, saved), null);
});

test('the body is only parsed as JSON for application/json', () => {
  assert.equal(validateBody('<ok/>', 'application/xml'), null);
  assert.equal(validateBody('not json at all {', 'text/plain'), null);
  assert.notEqual(validateBody('<ok/>', 'application/json'), null);
});

test('an empty body is a valid response for any content type', () => {
  assert.equal(validateBody('', 'application/json'), null);
  assert.equal(validateBody('  \n', 'application/json'), null);
});

/* --- Status and delay: raw strings, never coerced -------------------------- */

test('an empty status is an error, not a silent 200', () => {
  assert.match(validateStatus(''), /Enter a status code/);
  const draft = { ...draftFromConfig(saved), status: '' };
  assert.equal(draftToConfig(draft, saved), null);
});

test('status accepts 200-599 whole numbers only', () => {
  for (const ok of ['200', '202', '301', '404', '503', '599', ' 201 ']) {
    assert.equal(validateStatus(ok), null, ok);
  }
  for (const bad of ['99', '600', '20', '2e2', '200.5', '-200', 'abc']) {
    assert.notEqual(validateStatus(bad), null, bad);
  }
});

test('status rejects what the route cannot send: 1xx, and the bodiless 204/205/304', () => {
  // Regression: these were accepted, and the route answered 500 because
  // `new Response(body, { status })` throws for each of them.
  for (const informational of ['100', '101', '199']) {
    assert.match(validateStatus(informational), /from 200 to 599/, informational);
  }
  for (const bodiless of ['204', '205', '304']) {
    assert.match(validateStatus(bodiless), /forbids a body/, bodiless);
    // An empty body does not rescue it: the route still passes one.
    const draft = { ...draftFromConfig(saved), status: bodiless, body: '' };
    assert.equal(draftToConfig(draft, saved), null, bodiless);
  }
});

test('every status the form accepts is one `Response` will construct', () => {
  // The route builds its reply with `new Response(body, { status })`.
  for (let status = 100; status <= 600; status += 1) {
    if (validateStatus(String(status)) !== null) continue;
    assert.doesNotThrow(() => new Response('', { status }), `status ${status}`);
    assert.doesNotThrow(() => new Response('{"ok":true}', { status }), `status ${status}`);
  }
});

test('delay accepts 0-60 whole seconds only', () => {
  for (const ok of ['0', '3', '60']) assert.equal(validateDelay(ok), null, ok);
  for (const bad of ['', '61', '-1', '1.5', 'soon']) {
    assert.notEqual(validateDelay(bad), null, bad);
  }
});

/* --- Dirty tracking and save ------------------------------------------------ */

test('a draft made from the saved config is clean; any edit makes it dirty', () => {
  const draft = draftFromConfig(saved);
  assert.equal(isDraftDirty(draft, saved), false);
  assert.equal(isDraftDirty({ ...draft, status: '503' }, saved), true);
  assert.equal(isDraftDirty({ ...draft, delay: '3' }, saved), true);
  assert.equal(isDraftDirty({ ...draft, body: draft.body + ' ' }, saved), true);
  assert.equal(isDraftDirty({ ...draft, contentType: 'text/plain' }, saved), true);
  assert.equal(isDraftDirty({ ...draft, status: '' }, saved), true);
});

test('saving parses numbers and carries the response headers over untouched', () => {
  const draft = {
    status: '503',
    contentType: 'text/plain',
    body: 'try later',
    delay: '12',
  };
  assert.deepEqual(draftToConfig(draft, saved), {
    status_code: 503,
    headers: { 'X-Moqa-Handled': 'true' },
    body: 'try later',
    content_type: 'text/plain',
    delay: 12,
  });
});

test('formatJson pretty-prints valid JSON and refuses invalid JSON', () => {
  assert.equal(formatJson('{"a":[1,2]}'), '{\n  "a": [\n    1,\n    2\n  ]\n}');
  assert.equal(formatJson('{"a":'), null);
});

test('the reply summary names the status and the delay in words', () => {
  assert.equal(statusText(503), 'Service Unavailable');
  assert.equal(statusText(299), 'Success');
  assert.equal(statusText(418), 'Client error');
  assert.equal(delayText(0), 'with no delay');
  assert.equal(delayText(1), 'after 1 second');
  assert.equal(delayText(3), 'after 3 seconds');
});

/* --- Bug 3: selection --------------------------------------------------------- */

test('an arrival never steals an existing selection', () => {
  const before = [{ id: 'b' }, { id: 'a' }];
  const after = [{ id: 'new' }, ...before];
  assert.equal(resolveSelection('a', before), 'a');
  assert.equal(resolveSelection('a', after), 'a');
});

test('with nothing selected, the newest request becomes selected', () => {
  assert.equal(resolveSelection(null, []), null);
  assert.equal(resolveSelection(null, [{ id: 'new' }]), 'new');
  assert.equal(resolveSelection(null, [{ id: 'new' }, { id: 'old' }]), 'new');
});

test('a selection whose request was cleared falls back, then re-pins', () => {
  assert.equal(resolveSelection('gone', []), null);
  assert.equal(resolveSelection('gone', [{ id: 'new' }]), 'new');
});

/* --- Request presentation ----------------------------------------------------- */

test('header lookup ignores case', () => {
  assert.equal(headerValue({ 'Content-Type': 'text/plain' }, 'content-type'), 'text/plain');
  assert.equal(headerValue({ host: 'x' }, 'content-type'), undefined);
});

test('body language follows the content type, then sniffs', () => {
  assert.equal(detectBodyLanguage('{}', 'application/json; charset=utf-8'), 'json');
  assert.equal(detectBodyLanguage('<a/>', 'application/xml'), 'xml');
  assert.equal(detectBodyLanguage('{"a":1}', 'text/plain'), 'plaintext');
  assert.equal(detectBodyLanguage('{"a":1}', undefined), 'json');
  assert.equal(detectBodyLanguage('<order/>', undefined), 'xml');
  assert.equal(detectBodyLanguage('hello', undefined), 'plaintext');
  assert.equal(detectBodyLanguage('', undefined), 'plaintext');
});

test('JSON bodies are pretty-printed; broken JSON and XML are shown as sent', () => {
  assert.equal(prettyBody('{"a":1}', 'json'), '{\n  "a": 1\n}');
  assert.equal(prettyBody('{"a":', 'json'), '{"a":');
  assert.equal(prettyBody('<a>\n</a>', 'xml'), '<a>\n</a>');
});

test('the log summary prefers the query, then content type, then body presence', () => {
  const base = { headers: {}, query_params: {}, body: '' };
  assert.equal(
    requestSummary({ ...base, query_params: { ping: 'true', source: 'health check' } }),
    '?ping=true&source=health%20check'
  );
  assert.equal(
    requestSummary({ ...base, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: '{}' }),
    'application/json'
  );
  assert.equal(requestSummary({ ...base, body: '{"a":1}' }), 'no content type');
  assert.equal(requestSummary(base), 'no body');
});

test('sizes are measured in bytes, not characters', () => {
  assert.equal(byteLength(''), 0);
  assert.equal(byteLength('Moqa Pro — monthly'), 20);
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(418), '418 B');
  assert.equal(formatBytes(1536), '1.5 kB');
});

/* --- Bug 2: a private endpoint can be called ---------------------------------- */

test('curl for a private endpoint carries the bearer token', () => {
  const curl = buildCurl({ url: 'http://localhost:3000/api/webhook/abc', token: 'mq_sk_123' });
  assert.match(curl, /^curl -X POST 'http:\/\/localhost:3000\/api\/webhook\/abc' \\\n/);
  assert.match(curl, /-H 'Authorization: Bearer mq_sk_123'/);
});

test('curl for a public endpoint has no Authorization header', () => {
  const curl = buildCurl({ url: 'http://x/api/webhook/abc', multiline: false });
  assert.doesNotMatch(curl, /Authorization/);
  assert.doesNotMatch(curl, /\n/);
});

test('a masked token never contains the secret part', () => {
  const masked = maskToken('mq_sk_7f3a91c4e85b42d6a0f9c2e7b1d84a63');
  assert.ok(masked.startsWith('mq_sk_'));
  assert.doesNotMatch(masked, /7f3a/);
});

/* --- Tokens -> Monaco ----------------------------------------------------------- */

test('HSL token triplets convert to hex', () => {
  assert.equal(hslTripletToHex('0 0% 100%'), '#ffffff');
  assert.equal(hslTripletToHex(' 222 22% 10% '), '#14171f');
  assert.equal(hslTripletToHex('22 92% 52%'), '#f56714');
  assert.equal(hslTripletToHex('0 0% 0%', 0.5), '#00000080');
  assert.equal(hslTripletToHex(''), null);
  assert.equal(hslTripletToHex('#fff'), null);
});

/* --- Request log: dates and keyboard ---------------------------------------- */

test('log row date: today shows the time alone, another day gets a short date', () => {
  // Local time on purpose: the label follows the reader's calendar day.
  const now = new Date(2026, 10, 30, 2, 31, 8).getTime();
  assert.equal(rowDateLabel(new Date(2026, 10, 30, 0, 0, 1).getTime(), now), null);
  // Regression: 18:20 two days ago sat under today's 02:31 with no cue.
  assert.equal(rowDateLabel(new Date(2026, 10, 28, 18, 20, 0).getTime(), now), '28 Nov');
  assert.equal(rowDateLabel(new Date(2026, 10, 29, 23, 59, 59).getTime(), now), '29 Nov');
});

test('log row date: another year says which, an unreadable time says nothing', () => {
  const now = new Date(2026, 0, 1, 9, 0, 0).getTime();
  assert.equal(rowDateLabel(new Date(2025, 11, 31, 23, 0, 0).getTime(), now), '31 Dec 2025');
  assert.equal(rowDateLabel(Number.NaN, now), null);
});

test('log keyboard: arrows step, Home/End jump, and the ends do not wrap', () => {
  assert.equal(nextRowIndex('ArrowDown', 0, 13), 1);
  assert.equal(nextRowIndex('ArrowUp', 5, 13), 4);
  assert.equal(nextRowIndex('Home', 7, 13), 0);
  assert.equal(nextRowIndex('End', 0, 13), 12);
  assert.equal(nextRowIndex('ArrowDown', 12, 13), 12);
  assert.equal(nextRowIndex('ArrowUp', 0, 13), 0);
});

test('log keyboard: other keys are left to the browser', () => {
  for (const key of ['Enter', ' ', 'Tab', 'a', 'ArrowLeft', 'PageDown']) {
    assert.equal(nextRowIndex(key, 3, 13), null, key);
  }
  assert.equal(nextRowIndex('ArrowDown', 0, 0), null);
});
