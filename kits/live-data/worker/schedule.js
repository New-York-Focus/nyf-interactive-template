// Live-data kit (kits/live-data/README.md): faster checks for a set time, ending on their own with no deploy. From Veto
// Watch's December 19 (its PRs 131 and 137, removed in 139): on a night when news is expected, check the source and
// rebuild every few minutes instead of every 15, and go back by itself at the end. Times are UTC instants; write them
// with the New York offset in mind (midnight ET in December is 05:00Z).
//
//   export const WINDOWS = [{ from: '2026-12-19T05:00:00Z', until: '2026-12-20T05:00:00Z', ms: 5 * 60 * 1000, why: 'December 19 vetoes' }];
//   every(now, 15 * 60 * 1000, WINDOWS)   → 5 minutes on December 19 (ET), 15 before and after
//
// Test both edges of every window you add (kits/live-data/test/schedule.test.mjs shows how), and take it out once past.
export function every(now, normalMs, windows = []) {
  for (const w of windows) {
    // ISO instants only, with their zone: Date.parse reads "December 19" as 2001, which would never apply.
    const iso = (t) => typeof t === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(t);
    const from = Date.parse(w.from), until = Date.parse(w.until);
    if (!iso(w.from) || !iso(w.until) || !(until > from) || !(w.ms > 0)) throw new Error(`schedule: bad window ${JSON.stringify(w)}`);
    if (now >= from && now < until) return Math.min(w.ms, normalMs);
  }
  return normalMs;
}

// For api/status: the window in force, if any, and when it ends.
export function activeWindow(now, windows = []) {
  const w = windows.find((x) => now >= Date.parse(x.from) && now < Date.parse(x.until));
  return w ? { until: new Date(Date.parse(w.until)).toISOString(), everyMinutes: w.ms / 60000, why: w.why || null } : null;
}
