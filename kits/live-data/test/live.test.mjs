// node --test kits/live-data/test/   (the template's own CI; in a project, its test:project)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillLive, keep, serveLive, stampUpdated, _forget } from '../worker/live.js';

const PAGE = `<!doctype html><html><head><title>Governor</title>
<meta property="og:updated_time" content="2026-11-01T00:00:00Z">
<script type="application/ld+json">{"@type":"WebPage","dateModified":"2026-11-01T00:00:00Z"}</script></head><body>
<p class="kicker"><!-- nyf-live:kicker -->Polls close at 9 pm<!-- /nyf-live:kicker --></p>
<table><!-- nyf-live:governor --><tr><td>Hochul</td><td>0</td></tr><!-- /nyf-live:governor --></table>
<!-- nyf-live:other -->as built<!-- /nyf-live:other -->
</body></html>`;
const DATA = { at: Date.UTC(2026, 10, 4, 3, 42), version: 'r17', votes: { Hochul: 2359473 } };
const render = (key, inner, d) => {
  if (key === 'kicker') return 'Last updated at 10:42 pm';
  if (key === 'governor') return `<tr><td>Hochul</td><td>${d.votes.Hochul}</td></tr>`;
  return null;
};

function assets(body = PAGE, { status = 200, type = 'text/html; charset=utf-8', etag = '"abc"' } = {}) {
  const calls = [];
  return {
    calls,
    fetch: async (req) => {
      calls.push(req);
      return new Response(body, { status, headers: { 'content-type': type, etag, 'cache-control': 'public, max-age=3600' } });
    },
  };
}
const get = (path, init) => new Request(`https://example.workers.dev${path}`, init);

test('fillLive replaces each marked region, keeps its markers, and leaves the rest', () => {
  const r = fillLive(PAGE, (key, inner) => render(key, inner, DATA));
  assert.equal(r.filled, 2);
  assert.match(r.html, /<!-- nyf-live:kicker -->Last updated at 10:42 pm<!-- \/nyf-live:kicker -->/);
  assert.match(r.html, /<td>2359473<\/td>/);
  assert.match(r.html, /<!-- nyf-live:other -->as built<!-- \/nyf-live:other -->/);
  // Markers kept: filling the output again gives the same page.
  assert.equal(fillLive(r.html, (key, inner) => render(key, inner, DATA)).html, r.html);
});

test('a region whose render throws stays as built, and the others are still filled', () => {
  const r = fillLive(PAGE, (key) => { if (key === 'governor') throw new Error('bad row'); return key === 'kicker' ? 'new' : null; });
  assert.deepEqual(r.failed, ['governor']);
  assert.equal(r.filled, 1);
  assert.match(r.html, /<td>0<\/td>/);
});

test('mismatched markers are left alone', () => {
  const html = '<!-- nyf-live:a -->x<!-- /nyf-live:b -->';
  assert.equal(fillLive(html, () => 'y').html, html);
});

test('keep reads the data at most every ttl, and never keeps a failed read', async () => {
  let n = 0, give = null;
  const k = keep(async () => { n++; return give; }, { ttlMs: 15000 });
  assert.equal(await k(0), null);
  give = DATA;
  assert.equal(await k(1000), DATA);
  assert.equal(await k(10000), DATA);
  assert.equal(n, 2);
  await k(16001);
  assert.equal(n, 3);
});

test('serveLive writes the data into a page, with fresh headers and no conditional request to the assets', async () => {
  _forget();
  const a = assets();
  const res = await serveLive(get('/governor/', { headers: { 'if-none-match': '"abc"', 'if-modified-since': 'x' } }),
    { assets: a, data: async () => DATA, render, updated: (d) => d.at });
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /<td>2359473<\/td>/);
  assert.match(html, /og:updated_time" content="2026-11-04T03:42:00Z"/);
  assert.match(html, /"dateModified":"2026-11-04T03:42:00Z"/);
  assert.equal(res.headers.get('etag'), null);
  assert.equal(res.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  assert.equal(res.headers.get('last-modified'), 'Wed, 04 Nov 2026 03:42:00 GMT');
  assert.equal(a.calls[0].headers.get('if-none-match'), null);
  assert.equal(a.calls[0].headers.get('if-modified-since'), null);
});

test('HEAD gets the same headers and no body', async () => {
  _forget();
  const res = await serveLive(get('/governor/', { method: 'HEAD' }), { assets: assets(), data: async () => DATA, render });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '');
});

test('anything but a page goes straight to the assets, untouched', async () => {
  for (const [path, init] of [['/results.js'], ['/api/results'], ['/governor/', { method: 'POST', body: 'x' }]]) {
    const a = assets('body');
    let read = false;
    const res = await serveLive(get(path, init), { assets: a, data: async () => { read = true; return DATA; }, render });
    assert.equal(await res.text(), 'body');
    assert.equal(read, false, path);
  }
});

test('no data yet, a non-HTML answer, a 404, or a failure: the file as built', async () => {
  _forget();
  const cases = [
    { a: assets(), data: async () => null },
    { a: assets(PAGE, { type: 'application/json' }), data: async () => DATA },
    { a: assets('Not found', { status: 404 }), data: async () => DATA },
    { a: assets(), data: async () => { throw new Error('KV down'); } },
  ];
  for (const { a, data } of cases) {
    const logs = [];
    const res = await serveLive(get('/governor/'), { assets: a, data, render, log: (...x) => logs.push(x.join(' ')) });
    const body = await res.text();
    assert.doesNotMatch(body, /2359473/);
    assert.ok(logs.every((l) => !l.includes('example.workers.dev')), 'never logs the URL');
  }
});

test('with a version, a page is written once per data change, and again when the data or the file changes', async () => {
  _forget();
  let renders = 0, d = DATA;
  const count = (...args) => { renders++; return render(...args); };
  const opts = (a) => ({ assets: a, data: async () => d, render: count, version: (x) => x.version });
  await serveLive(get('/governor/'), opts(assets()));
  await serveLive(get('/governor/?utm_source=x'), opts(assets()));
  const once = renders;
  assert.equal(once, 3);   // three regions, once
  d = { ...DATA, version: 'r18', votes: { Hochul: 2400000 } };
  const res = await serveLive(get('/governor/'), opts(assets()));
  assert.match(await res.text(), /<td>2400000<\/td>/);
  assert.equal(renders, once * 2);
  await serveLive(get('/governor/'), opts(assets(PAGE, { etag: '"def"' })));   // a new deploy
  assert.equal(renders, once * 3);
});

test('stampUpdated leaves a page without those tags as it is', () => {
  assert.equal(stampUpdated('<p>x</p>', 0), '<p>x</p>');
});

test('fills a 500 KB page quickly', () => {
  const row = '<tr><td>County</td><td>0</td></tr>';
  const regions = Array.from({ length: 300 }, (_, i) => `<!-- nyf-live:r${i} -->${row.repeat(40)}<!-- /nyf-live:r${i} -->`).join('\n');
  const big = `<html><body>${regions}</body></html>`;
  assert.ok(big.length > 400000);
  const t = performance.now();
  for (let i = 0; i < 10; i++) fillLive(big, () => row.repeat(40));
  const ms = (performance.now() - t) / 10;
  assert.ok(ms < 50, `${ms.toFixed(1)} ms`);
  console.log(`# fillLive on ${(big.length / 1024).toFixed(0)} KB, 300 regions: ${ms.toFixed(1)} ms`);
});

test('kept pages stay under memoBytes: the oldest go first', async () => {
  _forget();
  let renders = 0;
  const opts = { assets: assets(), data: async () => DATA, render: (...a) => { renders++; return render(...a); }, version: (x) => x.version, memoBytes: PAGE.length * 2.5 };
  for (const p of ['/a/', '/b/', '/c/']) await serveLive(get(p), opts);   // /a/ dropped to make room for /c/
  const before = renders;
  await serveLive(get('/c/'), opts);
  assert.equal(renders, before);
  await serveLive(get('/a/'), opts);
  assert.equal(renders, before + 3);
});
