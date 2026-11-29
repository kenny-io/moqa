// Run: node --test components/dashboard/__tests__/logic.test.mjs
// (Node >= 22.18 strips the TypeScript types; no test dependency is needed.)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describeAge, requestCountLabel, showsDetailOnNarrow } from '../logic.ts';

const NOW = Date.UTC(2026, 10, 30, 12, 0, 0);
const ago = (ms) => new Date(NOW - ms).toISOString();
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

test('age: compact and spoken forms agree on the unit', () => {
  assert.deepEqual(describeAge(ago(5 * HOUR), NOW), { short: '5h', long: '5 hours ago' });
  assert.deepEqual(describeAge(ago(3 * DAY), NOW), { short: '3d', long: '3 days ago' });
  assert.deepEqual(describeAge(ago(12 * MINUTE), NOW), { short: '12m', long: '12 minutes ago' });
  assert.deepEqual(describeAge(ago(1 * DAY), NOW), { short: '1d', long: '1 day ago' });
});

test('age: months and years do not collide with minutes', () => {
  assert.equal(describeAge(ago(70 * DAY), NOW).short, '2mo');
  assert.equal(describeAge(ago(800 * DAY), NOW).short, '2y');
});

test('age: under a minute reads "now", a minute does not', () => {
  assert.deepEqual(describeAge(ago(0), NOW), { short: 'now', long: 'just now' });
  assert.equal(describeAge(ago(59 * SECOND), NOW).short, 'now');
  assert.equal(describeAge(ago(60 * SECOND), NOW).short, '1m');
});

test('age: a timestamp ahead of the clock reads "now", never a mirrored age', () => {
  // Regression: the seed was once dated in the future and rows showed "11h".
  assert.deepEqual(describeAge(ago(-11 * HOUR), NOW), { short: 'now', long: 'just now' });
});

test('age: an unparseable timestamp yields nothing rather than "NaN"', () => {
  assert.equal(describeAge('not a date', NOW), null);
  assert.equal(describeAge('', NOW), null);
});

test('request count label pluralises', () => {
  assert.equal(requestCountLabel(0), '0 requests');
  assert.equal(requestCountLabel(1), '1 request');
  assert.equal(requestCountLabel(2), '2 requests');
});

test('narrow layout: no endpoints shows the main pane (teaching empty state)', () => {
  for (const pane of ['list', 'detail']) {
    assert.equal(showsDetailOnNarrow({ endpointCount: 0, hasSelection: false, pane }), true);
  }
});

test('narrow layout: first load opens on the list even though one is selected', () => {
  assert.equal(showsDetailOnNarrow({ endpointCount: 3, hasSelection: true, pane: 'list' }), false);
});

test('narrow layout: opening an endpoint shows the detail, back returns', () => {
  assert.equal(showsDetailOnNarrow({ endpointCount: 3, hasSelection: true, pane: 'detail' }), true);
  assert.equal(showsDetailOnNarrow({ endpointCount: 3, hasSelection: true, pane: 'list' }), false);
});

test('narrow layout: deleting the open endpoint falls back to the list', () => {
  // `pane` is still "detail" but the selection no longer resolves.
  assert.equal(showsDetailOnNarrow({ endpointCount: 2, hasSelection: false, pane: 'detail' }), false);
});

test('narrow layout: while loading, zero endpoints is not "no endpoints"', () => {
  // Regression guard for the live backend: the list arrives asynchronously, and
  // the empty count before it does must not flip a phone to the teaching state.
  for (const pane of ['list', 'detail']) {
    assert.equal(
      showsDetailOnNarrow({ endpointCount: 0, hasSelection: false, pane, loading: true }),
      false
    );
  }
  assert.equal(
    showsDetailOnNarrow({ endpointCount: 0, hasSelection: false, pane: 'list', loading: false }),
    true
  );
});
