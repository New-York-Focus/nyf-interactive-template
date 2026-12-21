// Live-data kit (kits/live-data/README.md), for pages built at deploy (track 1): the build reads the data from the
// project's own API, and if that can't be read in time, from the last snapshot the Worker saved in R2
// (worker/snapshots.js), saying so on the build's log. If neither can be read, the build fails, and the deploy before it
// stays live: readers never get an empty page.
//
//   const { data, from } = await loadSnapshot({
//     api: 'https://nyf-<slug>.new-york-focus.workers.dev/api/snapshot',
//     fallback: 'https://files.nysfocus.com/data/<slug>/latest.json',
//   });
//
// The API is read at the Worker's workers.dev address (the build runs outside nysfocus.com). Both are public, so the
// build needs no key. A PR's check never calls this: it builds from test/fixtures/snapshot.json (offline, the same every
// time). `check(data)` throws on data that doesn't have what the pages need, so a broken answer falls back too.
export async function loadSnapshot({ api, fallback, timeoutMs = 60000, fetcher = fetch, check = () => {}, log = console.log } = {}) {
  const get = async (url) => {
    const res = await fetcher(url, { headers: { 'user-agent': 'nyf-build' }, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    check(data);
    return data;
  };
  const why = (e) => (e.name === 'TimeoutError' ? 'timed out' : e.message);   // never the URL or a body
  try {
    return { data: await get(api), from: 'api' };
  } catch (e) {
    if (!fallback) throw new Error(`snapshot: the API failed (${why(e)}) and there is no fallback`);
    log(`::warning::snapshot: the API failed (${why(e)}); building from the last saved snapshot`);
    try {
      return { data: await get(fallback), from: 'fallback' };
    } catch (e2) {
      throw new Error(`snapshot: the API failed (${why(e)}) and so did the saved snapshot (${why(e2)}); nothing deployed`);
    }
  }
}
