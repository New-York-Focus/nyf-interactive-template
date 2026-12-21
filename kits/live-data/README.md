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

## `api/status`
Every live project answers `GET api/status` with when each source was last checked and last delivered, its last error
(the provider and HTTP status only), the rebuild's state and any faster window in force. It's how anyone, and a
workflow that watches it, can tell the data is current without reading logs:

```json
{
  "sources": { "openleg": { "checkedAt": "…", "deliveredAt": "…", "error": null }, "press": { "deliveredAt": "…", "held": [] } },
  "rebuild": { "token": true, "wanted": [], "lastTried": "…", "last": { "at": "…", "reasons": ["…"], "status": 204 } },
  "window": null
}
```

`rebuild` is `{ token: !!env.GITHUB_TOKEN, ...report(state) }`; `window` is `activeWindow(Date.now(), WINDOWS)`.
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
