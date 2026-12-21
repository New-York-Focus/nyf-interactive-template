// Live-data kit (kits/live-data/README.md), for pages built at deploy (track 1): every page carries the time it was
// built, <meta name="nyf-built" content="2026-12-19T22:15:03.000Z">, so the freshness watch (workflows/freshness.yml)
// can tell from the live page how far it trails the data. A build stamps its pages after drawing them:
//   node -e "import('./source/stamp.mjs').then((m) => m.stampDir('dist'))"
// or stampDir(dir) from the project's render script. Every .html file is stamped; the watch reads the home page.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const META = /<meta\s+name="nyf-built"\s+content="[^"]*"\s*\/?>/i;

export function stamp(html, at) {
  const tag = `<meta name="nyf-built" content="${new Date(at).toISOString()}">`;
  if (META.test(html)) return html.replace(META, tag);
  if (!/<\/head>/i.test(html)) throw new Error('stamp: no </head> to stamp before');
  return html.replace(/<\/head>/i, `${tag}\n</head>`);
}

export function builtAt(html) {
  const m = html.match(/<meta\s+name="nyf-built"\s+content="([^"]*)"/i);
  const t = m ? Date.parse(m[1]) : NaN;
  return Number.isNaN(t) ? null : t;
}

export function stampDir(dir, at = Date.now()) {
  let n = 0;
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) { writeFileSync(p, stamp(readFileSync(p, 'utf8'), at)); n++; }
    }
  };
  walk(dir);
  return n;
}
