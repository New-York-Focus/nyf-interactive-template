// Live-data kit (kits/live-data/README.md), for pages built at deploy (track 1): the freshness watch. A build the
// deploy hook starts has no commit, so no GitHub check fails when it does; this catches it from outside instead. It reads
// the live home page's build time (source/stamp.mjs) and when the data last changed (api/status's `dataAt`), both at the
// Worker's workers.dev address, and fails when the pages trail the data by more than the project's alarm margin.
//
// The margin is not how often pages update (the deploy hook's settle and spacing decide that): it is how far behind
// counts as broken, a failed build or a hook that stopped. Each project sets its own in interactive.json,
// "freshness": { "alarmMinutes": 30 } (60 when it's left out): 30 for a decision night, a few hours for daily data.
//   node source/freshness.mjs        (workflows/freshness.yml runs it, and opens an issue when it fails)

// How far the pages trail the data, and whether that's past the margin. A page with no stamp is past it.
export function behind({ builtAt, dataAt, alarmMinutes = 60 }) {
  if (dataAt == null) return { late: false, minutes: 0, why: 'no data time yet' };
  if (builtAt == null) return { late: true, minutes: null, why: 'the page has no build time (stamp.mjs)' };
  const minutes = Math.max(0, Math.round((dataAt - builtAt) / 60000));
  return { late: minutes > alarmMinutes, minutes, why: `the pages trail the data by ${minutes} minutes (alarm at ${alarmMinutes})` };
}

async function main() {
  const { readFileSync } = await import('node:fs');
  const { builtAt } = await import('./stamp.mjs');
  const cfg = JSON.parse(readFileSync('interactive.json', 'utf8'));
  if (!/^[a-z0-9-]+$/.test(cfg.worker || '')) throw new Error('freshness: interactive.json needs worker');
  const base = `https://${cfg.worker}.new-york-focus.workers.dev/`;
  const get = async (path, as) => {
    const res = await fetch(base + path, { headers: { 'user-agent': 'nyf-freshness' }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`${path || 'the home page'}: HTTP ${res.status}`);
    return as === 'json' ? res.json() : res.text();
  };
  const [html, status] = await Promise.all([get('', 'text'), get('api/status', 'json')]);
  const dataAt = status?.dataAt ? Date.parse(status.dataAt) : null;
  const r = behind({ builtAt: builtAt(html), dataAt, alarmMinutes: cfg.freshness?.alarmMinutes ?? 60 });
  console.log(`freshness: ${r.why}`);
  if (r.late) process.exit(1);
}

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.log(`freshness: couldn't check (${e.message})`); process.exit(1); });
}
