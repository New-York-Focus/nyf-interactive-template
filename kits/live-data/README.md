# Live-data kit

For a project whose pages are built from data that changes while it's live: a tracker of votes, decisions, calls or
results. Taken from Veto Watch (2026), where each part worked through a busy night. It's optional: copy the parts a
project needs into it, then delete `kits/` from the project. Nothing here is synced into projects.

| Part | Copy to | What it does |
|---|---|---|
| `workflows/rebuild.yml` | `.github/workflows/rebuild.yml` | Rebuilds the pages from the live data twice a day, on demand, and when the Worker asks; commits only generated files to `main`; opens an issue if it fails. |
| `worker/rebuild.js` | `worker/rebuild.js` | The Worker starts that rebuild when the data changes: a minute after the change, at most every 15 minutes, changes in between going together. |
| `worker/schedule.js` | `worker/schedule.js` | Faster checks for a set time (a decision night), ending on their own with no deploy. |
| `source/manual.mjs` | `source/manual.mjs` | Values entered by hand before their official record, each with its source; the record always wins. |
| `worker/snapshots.js` | `worker/snapshots.js` | Pages built at deploy: the Worker saves each build's data to R2, the build's fallback and the record. |
| `source/snapshot.mjs` | `source/snapshot.mjs` | Pages built at deploy: the build reads the API, or the saved snapshot if it can't. |
| `source/stamp.mjs` | `source/stamp.mjs` | Pages built at deploy: each page carries its build time. |
| `source/freshness.mjs`, `workflows/freshness.yml` | `source/`, `.github/workflows/` | Pages built at deploy: an issue opens when the live pages trail the data past the project's alarm margin. |
| `test/*.test.mjs` | `test/` | Their tests, run by the project's `test:project`. Fix the import paths to where the files went. |

The template's own CI runs these tests (`.github/workflows/kits.yml`, in the template only).

## Setup
- **KV** for the Worker's state (`"kv_namespaces": [{ "binding": "DATA" }]` in `wrangler.jsonc`), and none in
  `previews`, so a Preview does nothing (the code skips without KV).
- **The token:** a fine-grained GitHub token that can only run this repo's Actions, set by Kyle as the Worker secret
  `GITHUB_TOKEN`. Without it nothing is sent, and `api/status` says so.
- **Rebuild mode in Cloudflare:** `NYF_REBUILD=1` under the Worker's Settings › Build › Build variables, on the build for
  `main` (README › Server routes). The workflow sets it for itself.
- **The Cron Trigger** (`"triggers": { "crons": ["* * * * *"] }`) calls `flush` every minute:

```js
import { want, flush, report } from './rebuild.js';
import { every, activeWindow } from './schedule.js';
const REPO = 'New-York-Focus/nyf-<slug>';
export const WINDOWS = [];   // [{ from: '2026-12-19T05:00:00Z', until: '2026-12-20T05:00:00Z', ms: 5 * 60 * 1000, why: '…' }]

// Wherever the Worker notices a change readers will see (not every edit: the scheduled runs cover the rest):
await want(env.DATA, 'source: A7603, S9408');            // short, and never what a reader typed

// scheduled(): after checking the sources
const r = await flush(env.DATA, env.GITHUB_TOKEN, { repo: REPO, everyMs: (now) => every(now, 15 * 60 * 1000, WINDOWS) });
console.log('rebuild', JSON.stringify(r));               // the outcome only: never a URL with a key, or a body
```

## Pages built at deploy
For data that changes a few times a day (track 1 of "Building interactive pages at deploy", Kyle, 2026-12-21). The
pages are never committed: Workers Builds builds them from the data on every deploy, so data updates can't conflict with
anyone's PR. Data that changes every few minutes (an election night) doesn't rebuild pages at all: the page reads the
data from the Worker, as the 2026 election results did.

- **`wrangler.jsonc`:** `"assets": { "directory": "./dist", … }`, and `dist/` in `.gitignore` (`npm test` checks both).
  Hand-written files stay in `site/`; the build copies them into `dist/` and draws the pages there. The R2 bucket for
  the snapshots: `"r2_buckets": [{ "binding": "FILES", "bucket_name": "nyf-files" }]`, and none in `previews`.
- **The build command** (Workers Builds › Settings › Build, the build for `main`; Kyle sets it):
  `rm -rf dist && cp -r site dist && node source/render.mjs && npm test`, where `render.mjs` reads the data with
  `loadSnapshot` and stamps the pages with `stampDir('dist')`. With `NYF_REBUILD=1` as a build variable there.
- **PRs** build from `test/fixtures/snapshot.json` (GitHub's check runs offline, so its result never depends on live
  data): `render.mjs` reads it when `process.env.WORKERS_CI` isn't `1` (Workers Builds sets that).
- **The deploy hook:** Kyle creates one (Worker › Settings › Builds › Deploy Hooks, branch `main`) and sets its URL as
  the Worker secret `DEPLOY_HOOK_URL`. The Cron Trigger calls `flushHook` where a commit-based project calls `flush`, and
  saves the snapshot when a build starts:

```js
const r = await flushHook(env.DATA, env.DEPLOY_HOOK_URL, { everyMs: (now) => every(now, 15 * 60 * 1000, WINDOWS) });
if (r.started) await saveSnapshot(env.FILES, SLUG, await snapshotBody(env));   // the same JSON api/snapshot serves
```

- **The freshness watch:** `workflows/freshness.yml` every 15 minutes, with the alarm margin in `interactive.json`,
  `"freshness": { "alarmMinutes": 30 }` (60 when left out). It needs `dataAt` in `api/status`: when the data last
  changed. No `GITHUB_TOKEN`, and no Rebuild workflow.

## `api/status`
Every live project answers `GET api/status` with when each source was last checked and last delivered, its last error
(the provider and HTTP status only), the rebuild's state and any faster window in force. It's how anyone, and a
workflow that watches it, can tell the data is current without reading logs:

```json
{
  "sources": { "openleg": { "checkedAt": "…", "deliveredAt": "…", "error": null }, "press": { "deliveredAt": "…", "held": [] } },
  "dataAt": "…",
  "rebuild": { "token": true, "wanted": [], "lastTried": "…", "last": { "at": "…", "reasons": ["…"], "status": 204 } },
  "window": null
}
```

`dataAt` is when the data last changed in a way readers see. `rebuild` is `{ token: !!env.GITHUB_TOKEN, ...report(state) }`
(`hook: !!env.DEPLOY_HOOK_URL` for pages built at deploy, never the URL); `window` is `activeWindow(Date.now(), WINDOWS)`.
`deliveredAt` matters most for a source that pushes (an email list, a webhook): it shows a feed that never delivers,
which a check of the Worker alone can't (Veto Watch's press list never delivered a message, and it was noticed late).

## Hand entries
For the night the newsroom learns an outcome before its official record. The project decides, in its Decisions, which
sources count (Veto Watch: an official document, or New York Focus's own reporting; never other outlets' reporting
alone). Each entry is added by PR, names its source, and stands aside once the record has the value: the rebuild warns
to remove an entry the record agrees with, and warns about one it contradicts (the site shows the record's).

```js
import { applyManual, logManual } from './manual.mjs';
const FILE = 'source/decisions-manual.json';
const manual = JSON.parse(readFileSync(new URL('decisions-manual.json', import.meta.url), 'utf8'));
const result = applyManual(bills, manual, {
  recorded: (b) => b.decision,                                         // the record's own value, or null
  agrees: (own, e) => own.type === e.decision,
  apply: (b, e) => { b.decision = { type: e.decision, date: e.date }; },
  check: (id, e) => (['signed', 'vetoed'].includes(e.decision) ? [] : ['decision must be signed or vetoed']),
  file: FILE,
});
logManual(result, FILE);
```

A test that the file reads against the project's records (as in Veto Watch's `test/manual.test.js`) catches a bad entry
in its PR. Take entries out once the record has them; the rebuild's warnings say which.
