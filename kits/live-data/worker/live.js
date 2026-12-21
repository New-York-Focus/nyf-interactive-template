// Live-data kit (kits/live-data/README.md), for data that changes every few minutes (track 2 of "Building interactive
// pages at deploy", Kyle, 2026-12-21): pages are built once and never rebuilt for data; the page's own script reads the
// data from the Worker, and the Worker writes the same data into the page's HTML as it serves it, so search engines,
// link previews and readers without JavaScript get today's numbers. From the 2026 election results (worker/fresh.js and
// fresh() in worker/index.js there), made general.
//
// The parts of a page that change are marked in its HTML, as nyf-brand marks the header and footer:
//   <!-- nyf-live:governor -->…the governor's table, as the build drew it at zero votes…<!-- /nyf-live:governor -->
// The build draws each region once, from no data, at its final size (so nothing moves when the data comes); the Worker
// replaces what's between the markers, keeping the markers, so it can do it again on the next request.
//
// - fillLive(html, render): replaces each region with render(key, inner). A region whose render returns null, or throws,
//   stays as it was. Plain string work, so the build (Node) and the Worker share it.
// - keep(load, { ttlMs }): the data, read at most every ttlMs per Worker instance (15 s, as api/ is cached at the edge),
//   so a page view doesn't read and parse it again. A failed read isn't kept.
// - serveLive(request, opts): what the Worker's fetch handler calls for its pages (listed in run_worker_first). GET and
//   HEAD on a page (a path ending "/" or ".html", an HTML answer) only; anything else, or any failure, is the file as
//   built. It never reads or logs the query string.
export const MARK = /<!-- nyf-live:([a-z0-9-]+) -->([\s\S]*?)<!-- \/nyf-live:\1 -->/g;

export function fillLive(html, render) {
  let filled = 0;
  const failed = [];
  const out = html.replace(MARK, (whole, key, inner) => {
    let next;
    try { next = render(key, inner); } catch { failed.push(key); return whole; }
    if (next == null) return whole;
    filled++;
    return `<!-- nyf-live:${key} -->${next}<!-- /nyf-live:${key} -->`;
  });
  return { html: out, filled, failed };
}

export function keep(load, { ttlMs = 15000 } = {}) {
  let kept = null;
  return async (now = Date.now()) => {
    if (kept && now - kept.at < ttlMs) return kept.data;
    const data = await load();
    if (data != null) kept = { at: now, data };
    return data;
  };
}

const CONDITIONAL = ['if-none-match', 'if-modified-since', 'if-match', 'if-unmodified-since', 'if-range', 'range'];

// opts:
//   assets      env.ASSETS
//   data        async () => the data, or null when there's none yet (a Preview, before the first results): use keep()
//   render      (key, inner, data, path) => the region's new HTML, or null to leave it as built
//   updated     (data) => when the data last changed, in ms (optional): sent as Last-Modified, and written into the
//               page's og:updated_time and JSON-LD dateModified where the page has them
//   version     (data) => a short string that changes when the data does (optional): with it, each page's output is kept
//               per Worker instance until the data changes (up to `memoBytes` of pages, 24 MB by default: a Worker
//               has 128 MB), so a busy page is written once per change, not once per view
//   log         log(route, what) for failures (default console.log), never with the URL
export async function serveLive(request, opts) {
  const { assets, data, render, updated, version, memoBytes = 24e6, log = (...a) => console.log(...a) } = opts;
  const url = new URL(request.url);
  const path = url.pathname;
  const page = (request.method === 'GET' || request.method === 'HEAD') && (path.endsWith('/') || path.endsWith('.html'));
  if (!page) return assets.fetch(request);
  // The file in full, never "unchanged since" (304): what we serve isn't the file's own version.
  const plain = new Headers(request.headers);
  for (const h of CONDITIONAL) plain.delete(h);
  const res = await assets.fetch(new Request(request.url, { method: 'GET', headers: plain }));
  const head = (r) => (request.method === 'HEAD' ? new Response(null, { status: r.status, headers: r.headers }) : r);
  if (res.status !== 200 || !/text\/html/.test(res.headers.get('content-type') || '')) return head(res);
  try {
    const d = await data();
    if (d == null) return head(res);
    const v = version ? String(version(d)) : null;
    const etag = res.headers.get('etag') || '';
    const memoKey = v == null ? null : `${path}\n${etag}\n${v}`;
    let html = memoKey ? cache.get(memoKey) : undefined;
    if (html === undefined) {
      const at = updated ? updated(d) : null;
      const filled = fillLive(await res.clone().text(), (key, inner) => render(key, inner, d, path));
      if (filled.failed.length) log('live', 'render failed', filled.failed.slice(0, 5).join(','));
      html = at ? stampUpdated(filled.html, at) : filled.html;
      if (memoKey) remember(memoKey, html, memoBytes);
    }
    const headers = new Headers(res.headers);
    headers.delete('etag');
    headers.delete('content-length');
    headers.set('cache-control', 'public, max-age=0, must-revalidate');
    const at = updated ? updated(d) : null;
    if (at) headers.set('last-modified', new Date(at).toUTCString());
    return head(new Response(html, { status: 200, headers }));
  } catch (e) {
    log('live', 'error', e?.name || 'Error');
    return head(res);
  }
}

// Per Worker instance: the newest outputs, by page, file version and data version, up to `max` characters in all.
const cache = new Map();
let size = 0;
function remember(k, html, max) {
  if (html.length > max) return;
  size += html.length - (cache.get(k)?.length || 0);
  cache.delete(k);
  cache.set(k, html);
  for (const [old, v] of cache) {
    if (size <= max) break;
    cache.delete(old);
    size -= v.length;
  }
}
export const _forget = () => { cache.clear(); size = 0; };   // tests

// og:updated_time and JSON-LD dateModified, where the page has them (written by the build, at its build time).
export function stampUpdated(html, ms) {
  const iso = new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
  return html
    .replace(/(<meta property="og:updated_time" content=")[^"]*(")/, `$1${iso}$2`)
    .replace(/("dateModified"\s*:\s*")[^"]*(")/, `$1${iso}$2`);
}
