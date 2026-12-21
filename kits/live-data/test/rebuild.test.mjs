// node --test kits/live-data/test/   (the template's own CI; in a project, its test:project)
// Adapted from Veto Watch's test/rebuild.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { want, flush, report, dispatchUrl, EVERY_MS, SETTLE_MS } from '../worker/rebuild.js';
import { every } from '../worker/schedule.js';

const TOKEN = 'test-token-not-a-secret', REPO = 'New-York-Focus/nyf-example';
function kv() {
  const store = new Map();
  return { store, get: async (k, o) => (store.has(k) ? (o?.type === 'json' ? JSON.parse(store.get(k)) : store.get(k)) : null), put: async (k, v) => { store.set(k, v); } };
}
function github(status = 204) {
  const calls = [];
  return { calls, fetcher: async (url, init) => { calls.push({ url, init }); return new Response(null, { status }); } };
}
const state = (k) => report(JSON.parse(k.store.get('rebuild')));

test('a change waits a minute, then starts the Rebuild workflow on main', async () => {
  const k = kv(), gh = github();
  await want(k, 'source: A7603', { now: 0 });
  assert.deepEqual(await flush(k, TOKEN, { repo: REPO, now: 30_000, fetcher: gh.fetcher }), { waiting: 'settling' });
  assert.deepEqual(await flush(k, TOKEN, { repo: REPO, now: SETTLE_MS, fetcher: gh.fetcher }), { started: true, status: 204 });
  assert.equal(gh.calls.length, 1);
  assert.equal(gh.calls[0].url, 'https://api.github.com/repos/New-York-Focus/nyf-example/actions/workflows/rebuild.yml/dispatches');
  assert.equal(gh.calls[0].url, dispatchUrl(REPO));
  assert.equal(gh.calls[0].init.method, 'POST');
  assert.equal(gh.calls[0].init.headers.authorization, `Bearer ${TOKEN}`);
  assert.deepEqual(JSON.parse(gh.calls[0].init.body), { ref: 'main' });
  assert.deepEqual(await flush(k, TOKEN, { repo: REPO, now: SETTLE_MS + 60_000, fetcher: gh.fetcher }), { idle: true });
});

test('at most one rebuild every 15 minutes; changes in between go together in the next', async () => {
  const k = kv(), gh = github();
  await want(k, 'source: A7603', { now: 0 });
  await flush(k, TOKEN, { repo: REPO, now: SETTLE_MS, fetcher: gh.fetcher });
  await want(k, 'email: 12 decisions', { now: 2 * 60_000 });
  await want(k, 'source: S9408', { now: 5 * 60_000 });
  assert.deepEqual(await flush(k, TOKEN, { repo: REPO, now: 10 * 60_000, fetcher: gh.fetcher }), { waiting: 'within 15 minutes of the last' });
  assert.equal((await flush(k, TOKEN, { repo: REPO, now: SETTLE_MS + EVERY_MS, fetcher: gh.fetcher })).started, true);
  assert.equal(gh.calls.length, 2);
  assert.deepEqual(state(k).last.reasons, ['email: 12 decisions', 'source: S9408']);
  assert.deepEqual(state(k).wanted, []);
});

test('without the token: nothing is sent, and the status says so', async () => {
  const k = kv(), gh = github();
  await want(k, 'email: 3 decisions', { now: 0 });
  assert.deepEqual(await flush(k, undefined, { repo: REPO, now: SETTLE_MS, fetcher: gh.fetcher }), { skipped: 'no token' });
  assert.equal(gh.calls.length, 0);
  assert.equal(state(k).last.status, 'no token');
});

test('a refusal keeps the change and tries again later, not every minute', async () => {
  const k = kv(), gh = github(401);
  await want(k, 'source: A7603', { now: 0 });
  assert.deepEqual(await flush(k, TOKEN, { repo: REPO, now: SETTLE_MS, fetcher: gh.fetcher }), { started: false, status: 401 });
  assert.deepEqual(await flush(k, TOKEN, { repo: REPO, now: SETTLE_MS + 60_000, fetcher: gh.fetcher }), { waiting: 'within 15 minutes of the last' });
  assert.equal(gh.calls.length, 1);
  assert.deepEqual(state(k).wanted, ['source: A7603']);
});

test('a timeout or network failure is kept as such, never an error body', async () => {
  const k = kv();
  await want(k, 'x', { now: 0 });
  const timeout = async () => { const e = new Error('t'); e.name = 'TimeoutError'; throw e; };
  assert.deepEqual(await flush(k, TOKEN, { repo: REPO, now: SETTLE_MS, fetcher: timeout }), { started: false, status: 'timeout' });
});

test('a faster window shortens the gap between rebuilds, and ends on its own', async () => {
  const WINDOWS = [{ from: '2026-12-19T05:00:00Z', until: '2026-12-20T05:00:00Z', ms: 5 * 60_000 }];
  const t0 = Date.parse('2026-12-19T12:00:00Z'), k = kv(), gh = github();
  const opts = (now) => ({ repo: REPO, now, fetcher: gh.fetcher, everyMs: (n) => every(n, EVERY_MS, WINDOWS) });
  await want(k, 'a', { now: t0 });
  await flush(k, TOKEN, opts(t0 + SETTLE_MS));
  await want(k, 'b', { now: t0 + 2 * 60_000 });
  assert.equal((await flush(k, TOKEN, opts(t0 + SETTLE_MS + 5 * 60_000))).started, true);   // 5 minutes, in the window
  const after = Date.parse('2026-12-20T05:00:00Z'), k2 = kv();
  await want(k2, 'a', { now: after });
  await flush(k2, TOKEN, opts(after + SETTLE_MS));
  await want(k2, 'b', { now: after + 60_000 });
  assert.deepEqual(await flush(k2, TOKEN, opts(after + SETTLE_MS + 5 * 60_000)), { waiting: 'within 15 minutes of the last' });
});

test('previews (no KV) do nothing; a missing repo is a mistake, not a silent skip', async () => {
  assert.deepEqual(await flush(undefined, TOKEN, { repo: REPO, fetcher: () => assert.fail('no call') }), { skipped: 'no KV' });
  await want(undefined, 'x');
  const k = kv();
  await want(k, 'x', { now: 0 });
  await assert.rejects(flush(k, TOKEN, { now: SETTLE_MS }), /repo is required/);
});
