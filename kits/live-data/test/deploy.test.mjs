// Track 1 of "Building interactive pages at deploy": the deploy hook, the R2 snapshots, the build's snapshot with its
// fallback, the build stamp and the freshness watch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { want, flushHook, report, SETTLE_MS, EVERY_MS, MAX_PER_DAY } from '../worker/rebuild.js';
import { saveSnapshot, datedKey } from '../worker/snapshots.js';
import { loadSnapshot } from '../source/snapshot.mjs';
import { stamp, builtAt, stampDir } from '../source/stamp.mjs';
import { behind } from '../source/freshness.mjs';

const HOOK = 'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/0123abcd-test-not-a-secret';
function kv() {
  const store = new Map();
  return { store, get: async (k, o) => (store.has(k) ? (o?.type === 'json' ? JSON.parse(store.get(k)) : store.get(k)) : null), put: async (k, v) => { store.set(k, v); } };
}
const answer = (status, body) => async () => new Response(body === undefined ? null : JSON.stringify(body), { status });

test('the deploy hook: a change settles, then one POST starts a build, and its id is kept', async () => {
  const k = kv(), calls = [];
  const fetcher = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ success: true, result: { build_uuid: 'b-1', branch: 'main' } }), { status: 200 }); };
  await want(k, 'source: A7603', { now: 0 });
  assert.deepEqual(await flushHook(k, HOOK, { now: 30_000, fetcher }), { waiting: 'settling' });
  assert.deepEqual(await flushHook(k, HOOK, { now: SETTLE_MS, fetcher }), { started: true, status: 200, build: 'b-1' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, HOOK);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.authorization, undefined);   // the URL is the credential; nothing else is sent
  const r = report(JSON.parse(k.store.get('rebuild')));
  assert.equal(r.last.build, 'b-1');
  assert.ok(!JSON.stringify(r).includes('deploy_hooks'));      // the URL never reaches api/status
  await want(k, 'source: S9408', { now: SETTLE_MS + 60_000 });
  assert.deepEqual(await flushHook(k, HOOK, { now: SETTLE_MS + 5 * 60_000, fetcher }), { waiting: 'within 15 minutes of the last' });
  assert.equal((await flushHook(k, HOOK, { now: SETTLE_MS + EVERY_MS, fetcher })).started, true);
});

test('the deploy hook: no secret sends nothing; a refusal is tried again later; a URL that is not a hook is refused', async () => {
  const k = kv();
  await want(k, 'x', { now: 0 });
  assert.deepEqual(await flushHook(k, undefined, { now: SETTLE_MS, fetcher: () => assert.fail('no call') }), { skipped: 'no hook' });
  const k2 = kv();
  await want(k2, 'x', { now: 0 });
  assert.deepEqual(await flushHook(k2, HOOK, { now: SETTLE_MS, fetcher: answer(429) }), { started: false, status: 429 });
  assert.deepEqual(report(JSON.parse(k2.store.get('rebuild'))).wanted, ['x']);
  await assert.rejects(flushHook(k2, 'https://example.com/hook', { now: EVERY_MS * 2 }), (e) => /not a Workers Builds deploy hook/.test(e.message) && !e.message.includes('example.com'));
  assert.deepEqual(await flushHook(undefined, HOOK, { fetcher: () => assert.fail('no call') }), { skipped: 'no KV' });
});

test('snapshots: saved dated and as latest under data/<slug>/, never something a build could not read', async () => {
  const puts = new Map(), bucket = { put: async (key, text, opts) => { puts.set(key, { text, opts }); } };
  const now = Date.parse('2026-12-19T22:15:03.123Z');
  assert.equal(datedKey('2026-veto-watch', now), 'data/2026-veto-watch/2026/12/19/22-15-03Z.json');
  const r = await saveSnapshot(bucket, '2026-veto-watch', { bills: [1, 2] }, { now });
  assert.deepEqual(r, { saved: 'data/2026-veto-watch/2026/12/19/22-15-03Z.json', bytes: 15 });
  assert.equal(puts.get('data/2026-veto-watch/latest.json').text, '{"bills":[1,2]}');
  assert.match(puts.get('data/2026-veto-watch/latest.json').opts.httpMetadata.cacheControl, /max-age=60/);
  assert.match(puts.get(r.saved).opts.httpMetadata.cacheControl, /immutable/);
  await assert.rejects(saveSnapshot(bucket, '2026-veto-watch', '{not json', { now }));
  await assert.rejects(saveSnapshot(bucket, '../other', {}, { now }), /slug/);
  assert.deepEqual(await saveSnapshot(undefined, '2026-veto-watch', {}), { skipped: 'no bucket' });
});

test('the build reads the API, falls back to the saved snapshot, and fails only when both fail', async () => {
  const urls = { api: 'https://nyf-x.new-york-focus.workers.dev/api/snapshot', fallback: 'https://files.nysfocus.com/data/x/latest.json' };
  const logs = [], log = (m) => logs.push(m);
  const route = (map) => async (url) => (map[url] ? map[url]() : new Response(null, { status: 404 }));
  const good = () => new Response(JSON.stringify({ bills: [1] }), { status: 200 });
  assert.deepEqual(await loadSnapshot({ ...urls, log, fetcher: route({ [urls.api]: good }) }), { data: { bills: [1] }, from: 'api' });
  assert.equal(logs.length, 0);
  const down = await loadSnapshot({ ...urls, log, fetcher: route({ [urls.api]: () => new Response(null, { status: 503 }), [urls.fallback]: good }) });
  assert.equal(down.from, 'fallback');
  assert.match(logs[0], /^::warning::snapshot: the API failed \(HTTP 503\)/);
  assert.ok(!logs[0].includes('workers.dev'));                      // no URL in the log
  const check = (d) => { if (!Array.isArray(d.bills)) throw new Error('no bills'); };
  const broken = await loadSnapshot({ ...urls, log, check, fetcher: route({ [urls.api]: () => new Response('{"oops":1}', { status: 200 }), [urls.fallback]: good }) });
  assert.equal(broken.from, 'fallback');                            // an answer without what the pages need falls back too
  await assert.rejects(loadSnapshot({ ...urls, log, fetcher: route({}) }), /nothing deployed/);
});

test('the build stamp: added before </head>, replaced on a rebuild, read back', () => {
  const at = Date.parse('2026-12-19T22:15:03Z');
  const once = stamp('<html><head><title>x</title></head><body></body></html>', at);
  assert.match(once, /<meta name="nyf-built" content="2026-12-19T22:15:03.000Z">\n<\/head>/);
  const twice = stamp(once, at + 60_000);
  assert.equal(twice.match(/nyf-built/g).length, 1);
  assert.equal(builtAt(twice), at + 60_000);
  assert.equal(builtAt('<html><head></head></html>'), null);
  assert.throws(() => stamp('<p>no head</p>', at), /no <\/head>/);
  const dir = mkdtempSync(join(tmpdir(), 'stamp-'));
  mkdirSync(join(dir, 'bills'));
  writeFileSync(join(dir, 'index.html'), '<head></head>');
  writeFileSync(join(dir, 'bills', 'index.html'), '<head></head>');
  writeFileSync(join(dir, 'style.css'), 'head{}');
  assert.equal(stampDir(dir, at), 2);
  assert.equal(builtAt(readFileSync(join(dir, 'bills', 'index.html'), 'utf8')), at);
  assert.equal(readFileSync(join(dir, 'style.css'), 'utf8'), 'head{}');
});

test('freshness: late only past the alarm margin; a page with no stamp is late; no data yet is fine', () => {
  const t = Date.parse('2026-12-19T22:00:00Z'), min = 60_000;
  assert.deepEqual(behind({ builtAt: t, dataAt: t + 20 * min, alarmMinutes: 30 }).late, false);
  assert.deepEqual(behind({ builtAt: t, dataAt: t + 31 * min, alarmMinutes: 30 }).late, true);
  assert.equal(behind({ builtAt: t, dataAt: t + 61 * min }).late, true);           // 60 minutes when not set
  assert.equal(behind({ builtAt: t + 5 * min, dataAt: t }).minutes, 0);            // built after the data: not behind
  assert.equal(behind({ builtAt: null, dataAt: t }).late, true);
  assert.equal(behind({ builtAt: t, dataAt: null }).late, false);
});

test('the daily cap: at most maxPerDay builds in any 24 hours; changes past it wait and go together', async () => {
  const k = kv(), calls = [];
  const fetcher = async () => { calls.push(1); return new Response(JSON.stringify({ result: { build_uuid: `b-${calls.length}` } }), { status: 200 }); };
  const DAY = 24 * 60 * 60 * 1000;
  let t = 0;
  for (let i = 0; i < 3; i++) {
    await want(k, `change ${i}`, { now: t });
    assert.equal((await flushHook(k, HOOK, { now: t + SETTLE_MS, fetcher, maxPerDay: 3 })).started, true);
    t += EVERY_MS;
  }
  await want(k, 'change 3', { now: t });
  await want(k, 'change 4', { now: t + 1000 });
  assert.deepEqual(await flushHook(k, HOOK, { now: t + SETTLE_MS, fetcher, maxPerDay: 3 }), { waiting: '3 builds in 24 hours' });
  assert.equal(calls.length, 3);
  assert.deepEqual(report(JSON.parse(k.store.get('rebuild')), { now: t + SETTLE_MS, maxPerDay: 3 }).last24h, { started: 3, max: 3 });
  // The first start turns 24 hours old: the two changes go together in one build.
  const r = await flushHook(k, HOOK, { now: SETTLE_MS + DAY, fetcher, maxPerDay: 3 });
  assert.equal(r.started, true);
  assert.deepEqual(JSON.parse(k.store.get('rebuild')).last.reasons, ['change 3', 'change 4']);
  assert.equal(MAX_PER_DAY, 24);
});

test('the daily cap counts only builds that started, not refusals', async () => {
  const k = kv();
  let t = 0;
  for (let i = 0; i < 3; i++) {
    await want(k, `change ${i}`, { now: t });
    assert.equal((await flushHook(k, HOOK, { now: t + SETTLE_MS, fetcher: answer(503), maxPerDay: 2 })).started, false);
    t += EVERY_MS;
  }
  assert.equal((await flushHook(k, HOOK, { now: t + SETTLE_MS, fetcher: answer(200, { result: { build_uuid: 'b' } }), maxPerDay: 2 })).started, true);
});
