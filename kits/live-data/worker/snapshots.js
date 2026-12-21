// Live-data kit (kits/live-data/README.md), for pages built at deploy (track 1 of "Building interactive pages at
// deploy"): the Worker keeps the data a build reads in R2, as the build's fallback when the API can't be read and as the
// record of what each build showed (Kyle, 2026-12-21: kept for good; git no longer records data changes).
//
// saveSnapshot(bucket, slug, body): when the Worker starts a build (flushHook succeeded), it saves the snapshot that
// build will read, under data/<slug>/ in the public bucket nyf-files (binding FILES; files.nysfocus.com, one folder per
// use, never anything private: the data is public already, at the project's api/):
//   data/<slug>/latest.json                       the newest, which a build falls back to
//   data/<slug>/2026/12/19/22-15-03Z.json         one per build, kept for good (about 2 MB each for Veto Watch)
// `body` is the same JSON the build's snapshot route serves. Previews have no bucket: nothing is saved.
export const prefix = (slug) => {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug || '')) throw new Error('snapshots: slug must be the interactive.json slug');
  return `data/${slug}/`;
};

export const datedKey = (slug, now) => {
  const iso = new Date(now).toISOString();   // 2026-12-19T22:15:03.123Z
  return `${prefix(slug)}${iso.slice(0, 4)}/${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(11, 19).replaceAll(':', '-')}Z.json`;
};

export async function saveSnapshot(bucket, slug, body, { now = Date.now() } = {}) {
  if (!bucket) return { skipped: 'no bucket' };
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  JSON.parse(text);                           // never save what a build couldn't read
  const dated = datedKey(slug, now);
  const meta = (cache) => ({ httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: cache } });
  await bucket.put(dated, text, meta('public, max-age=31536000, immutable'));
  await bucket.put(`${prefix(slug)}latest.json`, text, meta('public, max-age=60'));
  return { saved: dated, bytes: text.length };
}
