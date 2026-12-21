// Live-data kit (kits/live-data/README.md): the Worker starts the project's Rebuild workflow when its data changes, so a
// change reaches the built pages in minutes, not at the next scheduled rebuild. From Veto Watch (worker/rebuild.js there),
// with the repo, the key and the timings as options.
//
// - want(kv, reason): marks a rebuild wanted, with why. Whatever notices a change calls it; nothing waits on it.
// - flush(kv, token, opts): from the Cron Trigger, every minute: starts the wanted rebuild once the change has settled
//   (a minute: the api the rebuild reads may cache for that long) and the last attempt is at least `everyMs` old, the
//   same as the workflow's "Run workflow" button. Changes in between wait and go together in the next.
// - flushHook(kv, hookUrl, opts): the same, for a project whose pages are built at deploy (track 1 of "Building
//   interactive pages at deploy"): it calls the Worker's Workers Builds deploy hook instead of GitHub, so nothing is
//   committed. `hookUrl` is the Worker secret DEPLOY_HOOK_URL (Kyle creates the hook and sets it): the URL is the
//   credential, so it is never logged, saved or shown.
// - report(state): what api/status shows.
//
// `token` is the Worker secret GITHUB_TOKEN (Kyle sets it): a fine-grained token that can only run this repo's Actions.
// Without it nothing is sent, and api/status says so. On a failure only the HTTP status is kept, never a body.
// KV, under `key`: { wanted: [reasons], wantedAt, startedAt (the last attempt), last: { at, reasons, status } }.
// A reason is short and holds no reader data: "openleg: A7603, S9408", "press: 12 decisions".
export const EVERY_MS = 15 * 60 * 1000;
export const SETTLE_MS = 60 * 1000;
// At most this many builds started in any 24 hours (`maxPerDay`): a bug, a source that flaps or a busy news day can't run
// through the account's Workers Builds minutes (6,000 a month, shared by every Worker), whatever `everyMs` allows (96 a
// day at 15 minutes). 24 at about 3 minutes a build (an estimate: Veto Watch's rebuild ran 67 seconds, and Workers
// Builds adds its install and deploy) is about 70 minutes a day, a third of the account's daily share (200).
// Changes past the cap wait and go together once the oldest start is 24 hours old; the freshness watch says so if the
// pages trail the data meanwhile. A project raises it for a busy night with `maxPerDay`.
export const MAX_PER_DAY = 24;
const DAY_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 15000;
const KEY = 'rebuild';

export const dispatchUrl = (repo, workflow = 'rebuild.yml') =>
  `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`;

export async function want(kv, reason, { now = Date.now(), key = KEY } = {}) {
  if (!kv) return;
  const s = (await kv.get(key, { type: 'json' })) || {};
  s.wanted = [...(s.wanted || []), reason].slice(-20);
  s.wantedAt = s.wantedAt || now;
  await kv.put(key, JSON.stringify(s));
}

// The shared rules: settle, spacing, no credential, one attempt, its outcome kept. `send(fetcher)` makes the one request
// and returns its HTTP status and, on success, what to keep (a build id), never a body or a URL.
async function run(kv, credential, opts, send, missing) {
  const { key = KEY, settleMs = SETTLE_MS, maxPerDay = MAX_PER_DAY, now = Date.now(), fetcher = fetch } = opts;
  const everyMs = typeof opts.everyMs === 'function' ? opts.everyMs(now) : (opts.everyMs ?? EVERY_MS);
  if (!kv) return { skipped: 'no KV' };
  const s = (await kv.get(key, { type: 'json' })) || {};
  if (!s.wanted?.length) return { idle: true };
  if (now - s.wantedAt < settleMs) return { waiting: 'settling' };
  if (s.startedAt && now - s.startedAt < everyMs) return { waiting: `within ${everyMs / 60000} minutes of the last` };
  s.starts = (s.starts || []).filter((t) => now - t < DAY_MS);
  if (s.starts.length >= maxPerDay) return { waiting: `${maxPerDay} builds in 24 hours` };
  if (!credential) {
    s.last = { at: now, reasons: s.wanted, status: missing };
    s.wanted = []; s.wantedAt = null;
    await kv.put(key, JSON.stringify(s));
    return { skipped: missing };
  }
  let status, ok = false, build = null;
  try { ({ status, ok, build = null } = await send(fetcher)); }
  catch (e) { status = e.name === 'TimeoutError' ? 'timeout' : 'network'; }
  s.last = { at: now, reasons: s.wanted, status, ...(build ? { build } : {}) };
  s.startedAt = now;                           // a failure is tried again `everyMs` later, not every minute
  if (ok) { s.wanted = []; s.wantedAt = null; s.starts.push(now); }   // only a started build counts toward the cap
  await kv.put(key, JSON.stringify(s));
  return { started: ok, status, ...(build ? { build } : {}) };
}

// opts: repo ("New-York-Focus/nyf-<slug>", required), workflow, ref ("main"), key, everyMs (a number, or a function of
// now: kits/live-data/worker/schedule.js), settleMs, maxPerDay, now, fetcher.
export async function flush(kv, token, opts = {}) {
  const { repo, workflow = 'rebuild.yml', ref = 'main' } = opts;
  if (kv && !repo) throw new Error('rebuild: repo is required ("New-York-Focus/nyf-<slug>")');
  return run(kv, token, opts, async (fetcher) => {
    const res = await fetcher(dispatchUrl(repo, workflow), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28',
        'user-agent': `nyf-rebuild (${repo})`, 'content-type': 'application/json',
      },
      body: JSON.stringify({ ref }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: res.status, ok: res.status === 204 };
  }, 'no token');
}

// The deploy hook answers 200 with { result: { build_uuid } }; the build id is kept for api/status (Workers Builds'
// history finds it), nothing else from the answer. opts as flush's, without repo, workflow and ref (the hook names
// its branch).
export async function flushHook(kv, hookUrl, opts = {}) {
  if (hookUrl && !/^https:\/\/api\.cloudflare\.com\/client\/v4\/workers\/builds\/deploy_hooks\/[\w-]+$/.test(hookUrl))
    throw new Error('rebuild: DEPLOY_HOOK_URL is not a Workers Builds deploy hook');   // the URL itself is never printed
  return run(kv, hookUrl, opts, async (fetcher) => {
    const res = await fetcher(hookUrl, { method: 'POST', headers: { 'user-agent': 'nyf-rebuild' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    let build = null;
    if (res.ok) { try { build = (await res.json())?.result?.build_uuid || null; } catch { /* the status is enough */ } }
    return { status: res.status, ok: res.ok, build };
  }, 'no hook');
}

export const report = (s, { now = Date.now(), maxPerDay = MAX_PER_DAY } = {}) => (s ? {
  wanted: s.wanted || [], lastTried: s.startedAt ? new Date(s.startedAt).toISOString() : null,
  last24h: { started: (s.starts || []).filter((t) => now - t < DAY_MS).length, max: maxPerDay },
  last: s.last ? { at: new Date(s.last.at).toISOString(), reasons: s.last.reasons, status: s.last.status, ...(s.last.build ? { build: s.last.build } : {}) } : null,
} : null);
