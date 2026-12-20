// Live-data kit (kits/live-data/README.md): the Worker starts the project's Rebuild workflow when its data changes, so a
// change reaches the built pages in minutes, not at the next scheduled rebuild. From Veto Watch (worker/rebuild.js there),
// with the repo, the key and the timings as options.
//
// - want(kv, reason): marks a rebuild wanted, with why. Whatever notices a change calls it; nothing waits on it.
// - flush(kv, token, opts): from the Cron Trigger, every minute: starts the wanted rebuild once the change has settled
//   (a minute: the api the rebuild reads may cache for that long) and the last attempt is at least `everyMs` old, the
//   same as the workflow's "Run workflow" button. Changes in between wait and go together in the next.
// - report(state): what api/status shows.
//
// `token` is the Worker secret GITHUB_TOKEN (Kyle sets it): a fine-grained token that can only run this repo's Actions.
// Without it nothing is sent, and api/status says so. On a failure only the HTTP status is kept, never a body.
// KV, under `key`: { wanted: [reasons], wantedAt, startedAt (the last attempt), last: { at, reasons, status } }.
// A reason is short and holds no reader data: "openleg: A7603, S9408", "press: 12 decisions".
export const EVERY_MS = 15 * 60 * 1000;
export const SETTLE_MS = 60 * 1000;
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

// opts: repo ("New-York-Focus/nyf-<slug>", required), workflow, ref ("main"), key, everyMs (a number, or a function of
// now: kits/live-data/worker/schedule.js), settleMs, now, fetcher.
export async function flush(kv, token, opts = {}) {
  const { repo, workflow = 'rebuild.yml', ref = 'main', key = KEY, settleMs = SETTLE_MS, now = Date.now(), fetcher = fetch } = opts;
  const everyMs = typeof opts.everyMs === 'function' ? opts.everyMs(now) : (opts.everyMs ?? EVERY_MS);
  if (!kv) return { skipped: 'no KV' };
  if (!repo) throw new Error('rebuild: repo is required ("New-York-Focus/nyf-<slug>")');
  const s = (await kv.get(key, { type: 'json' })) || {};
  if (!s.wanted?.length) return { idle: true };
  if (now - s.wantedAt < settleMs) return { waiting: 'settling' };
  if (s.startedAt && now - s.startedAt < everyMs) return { waiting: `within ${everyMs / 60000} minutes of the last` };
  if (!token) {
    s.last = { at: now, reasons: s.wanted, status: 'no token' };
    s.wanted = []; s.wantedAt = null;
    await kv.put(key, JSON.stringify(s));
    return { skipped: 'no token' };
  }
  let status;
  try {
    const res = await fetcher(dispatchUrl(repo, workflow), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28',
        'user-agent': `nyf-rebuild (${repo})`, 'content-type': 'application/json',
      },
      body: JSON.stringify({ ref }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
  } catch (e) { status = e.name === 'TimeoutError' ? 'timeout' : 'network'; }
  const ok = status === 204;
  s.last = { at: now, reasons: s.wanted, status };
  s.startedAt = now;                           // a failure is tried again `everyMs` later, not every minute
  if (ok) { s.wanted = []; s.wantedAt = null; }
  await kv.put(key, JSON.stringify(s));
  return { started: ok, status };
}

export const report = (s) => (s ? {
  wanted: s.wanted || [], lastTried: s.startedAt ? new Date(s.startedAt).toISOString() : null,
  last: s.last ? { at: new Date(s.last.at).toISOString(), reasons: s.last.reasons, status: s.last.status } : null,
} : null);
