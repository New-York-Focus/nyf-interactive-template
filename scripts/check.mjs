// The editor checklist as a test. Fails (exit 1) on anything that would break under nysfocus.com/interactives/<slug>/
// or that the newsroom's rules forbid. Usage: node scripts/check.mjs [site dir] [interactive.json]
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { htmlFiles, pages, embeds, isEmbed, pageUrl, config, jsonc, siteDir } from "./pages.mjs";
import { pins, blocks, newest, brandUrl, BRAND_LINK } from "./brand.mjs";
import { TITLE, DESCRIPTION, IMAGE, width, decode, imageSize } from "./seo.mjs";
import { SETUP_MARK } from "./card.mjs";

// The template's placeholder site/share.png: a launched project must replace it with its own.
const PLACEHOLDER_IMAGE = "6470030c5107f7f3ab059678f10b1a4fd8580d4a0f1742449b2ef1a89925949a";

// Usage: node scripts/check.mjs [site dir] [interactive.json] [--launch] [--rebuild]; the folder defaults to
// wrangler.jsonc's assets.directory (pages.mjs › siteDir).
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dir = args[0] || siteDir();
// --launch (npm run check:launch): the check before a project's router entry goes live, which also fails on setup cards.
const LAUNCH = process.argv.includes("--launch");
// --rebuild, or NYF_REBUILD=1 (a scheduled rebuild from live data, README › Server routes): what new data can trip (a
// page's title or description too wide for search, or the same as another page's) warns instead of failing, so a new bill's
// long name can't stop live updates. A PR's check, which never sets it, still fails on them, and the fix goes in a PR.
const REBUILD = process.argv.includes("--rebuild") || process.env.NYF_REBUILD === "1";
const setupCards = [], dataWarnings = [];
const cfg = config(args[1]);
const problems = [];
const fail = (file, msg) => problems.push(`${file}: ${msg}`);
const dataFail = (file, msg) => (REBUILD ? dataWarnings : problems).push(`${file}: ${msg}`);
const read = (f) => readFileSync(`${dir}/${f}`, "utf8");

// Scripts and styles may contain "/" in code; links in markup are what resolve against the folder.
const markup = (html) => html.replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/<style\b[\s\S]*?<\/style>/gi, "");
// The closing quote matches the opening one: content="New York's races" keeps its apostrophe.
const attr = (tag, name) => (tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, "i")) || [])[2];

const MAX_KB = 500, heavy = [];
for (const f of htmlFiles(dir)) {
  const html = read(f), body = markup(html);
  // 1. Relative links only.
  if (/<base\b/i.test(body)) fail(f, "has a <base> tag");
  for (const m of body.matchAll(/\b(href|src|action|poster|data)\s*=\s*["'](\/[^/"'][^"']*|\/)["']/gi)) fail(f, `${m[1]}="${m[2]}" starts with /`);
  for (const m of html.matchAll(/\bfetch\(\s*["'`](\/[^/][^"'`]*)/g)) fail(f, `fetch("${m[1]}") starts with /`);
  for (const m of html.matchAll(/url\(\s*["']?(\/[^/)"'][^)"']*)/g)) fail(f, `url(${m[1]}) starts with /`);
  // No copy of the script Cloudflare's bot detection adds as nysfocus.com serves a page (scripts/brand.mjs takes it out)
  if (html.includes("__CF$cv$params")) fail(f, "has a copy of Cloudflare's bot detection script, from nysfocus.com: run npm run build");
  // Images keep their space while they load (width and height), so nothing shifts. The header and footer are the site's.
  const own = body.replace(/<!-- nyf-(header|footer)\b[\s\S]*?<!-- \/nyf-\1 -->/g, "");
  for (const m of own.matchAll(/<img\b[^>]*>/gi)) if (!attr(m[0], "width") || !attr(m[0], "height"))
    fail(f, `<img src="${attr(m[0], "src") || ""}"> needs width and height`);
  // Page weight: a big page is slow to read on a phone, whatever the connection.
  const kb = Math.round(Buffer.byteLength(html) / 1024);
  if (kb > MAX_KB) heavy.push(`${f} (${kb} KB)`);
}

const titles = new Map(), descriptions = new Map();
for (const f of pages(dir)) {
  const html = read(f), want = pageUrl(cfg.slug, f);
  const head = html.slice(0, Math.max(0, html.search(/<\/head>/i)));   // <title> in an SVG in the body doesn't count
  const meta = (key, value) => [...head.matchAll(/<meta\b[^>]*>/gi)].map((t) => t[0])
    .find((t) => new RegExp(`\\b${key}\\s*=\\s*["']${value}["']`, "i").test(t));
  const content = (key, value) => { const t = meta(key, value); return t ? decode(attr(t, "content") || "") : ""; };
  // Search: a title and a description that fit in Google's results, different on every page.
  const title = decode((head.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "");
  if (!title) fail(f, "no <title> (the title in search results)");
  else if (width(title, TITLE.px) > TITLE.max) dataFail(f, `<title> is ${width(title, TITLE.px)}px wide in search results, over ${TITLE.max}px: "${title}"`);
  const desc = content("name", "description");
  if (!desc) fail(f, 'no <meta name="description"> (the summary in search results)');
  else if (width(desc, DESCRIPTION.px) > DESCRIPTION.max) dataFail(f, `meta description is ${width(desc, DESCRIPTION.px)}px wide in search results, over ${DESCRIPTION.max}px`);
  for (const [v, seen, what] of [[title, titles, "<title>"], [desc, descriptions, "meta description"]])
    if (v) { if (seen.has(v)) dataFail(f, `same ${what} as ${seen.get(v)}`); else seen.set(v, f); }
  // Link card: a 1200x630 PNG or JPEG in this project, described for people who can't see it.
  const image = content("property", "og:image");
  if (!image) fail(f, 'no <meta property="og:image"> (the link-card image)');
  else if (!image.startsWith(pageUrl(cfg.slug, ""))) fail(f, `og:image ${image} must be a file in this project, at ${pageUrl(cfg.slug, "")}…`);
  else {
    const file = `${dir}/${image.slice(pageUrl(cfg.slug, "").length)}`, size = existsSync(file) ? imageSize(file) : null;
    if (!existsSync(file)) fail(f, `og:image ${image}: no file ${file}`);
    else if (!size) fail(f, `og:image ${image} must be a PNG or JPEG`);
    else {
      if (size.width !== IMAGE.width || size.height !== IMAGE.height) fail(f, `og:image is ${size.width}x${size.height}; link cards need ${IMAGE.width}x${IMAGE.height}`);
      if (size.bytes > IMAGE.maxBytes) fail(f, `og:image is ${(size.bytes / 1048576).toFixed(1)} MB; keep it under 5 MB`);
      if (content("property", "og:image:width") !== String(size.width) || content("property", "og:image:height") !== String(size.height))
        fail(f, `og:image:width and og:image:height must be ${size.width} and ${size.height}`);
      if (cfg.slug !== "example-interactive" && createHash("sha256").update(readFileSync(file)).digest("hex") === PLACEHOLDER_IMAGE)
        fail(f, "og:image is still the template's placeholder; make a link-card image for this project");
      // The setup card (npm run card:setup) lets a new project commit before its link cards exist, never launch.
      if (readFileSync(file).includes(SETUP_MARK)) {
        if (LAUNCH) fail(f, "og:image is still the setup card; make this page's own link-card image before launch");
        else setupCards.push(f);
      }
    }
  }
  if (!content("property", "og:image:alt")) fail(f, 'no <meta property="og:image:alt"> describing the link-card image');
  if (content("name", "twitter:card") !== "summary_large_image") fail(f, '<meta name="twitter:card" content="summary_large_image"> missing (a large link card on X)');
  // 3. Canonical and social addresses on nysfocus.com.
  const canon = [...html.matchAll(/<link\b[^>]*>/gi)].map((t) => t[0]).find((t) => /rel\s*=\s*["']canonical["']/i.test(t));
  if (!canon) fail(f, "no <link rel=\"canonical\">");
  else if (attr(canon, "href") !== want) fail(f, `canonical is ${attr(canon, "href")}, expected ${want}`);
  const og = [...html.matchAll(/<meta\b[^>]*>/gi)].map((t) => t[0]).find((t) => /property\s*=\s*["']og:url["']/i.test(t));
  if (!og) fail(f, "no og:url");
  else if (attr(og, "content") !== want) fail(f, `og:url is ${attr(og, "content")}, expected ${want}`);
  for (const m of html.matchAll(/https?:\/\/[a-z0-9.-]+\.(?:pages\.dev|github\.io|workers\.dev)[^"'\s<]*/gi)) fail(f, `links to ${m[0]}`);
  // Analytics: the same Plausible site and Tag Manager container as nysfocus.com, so readers are counted.
  if (!/<script\b[^>]*data-domain=["']nysfocus\.com["'][^>]*src=["']https:\/\/stats\.gridwork\.co\/js\/script\.pageview-props\.js["'][^>]*event-category=["']Interactives["']/i.test(html)) fail(f, "missing the Plausible script (data-domain=\"nysfocus.com\", script.pageview-props.js, event-category=\"Interactives\")");
  if (!html.includes("GTM-5GLGNHCQ")) fail(f, "missing the Google Tag Manager snippet (GTM-5GLGNHCQ)");
  // Brand: the nysfocus.com font kit (the footer and brand.css need it). Its link sends the site's address whatever the
  // page's referrer policy: the kit refuses a request without one (403), and a page with no-referrer (for an outside
  // video server, say) showed no fonts in Safari (2026 election results, 2026-11-05).
  const kit = html.match(/<link\b[^>]*href="https:\/\/cloud\.typography\.com\/14378\/7423632\/css\/fonts\.css"[^>]*>/);
  if (!kit) fail(f, "missing the font kit <link> (https://cloud.typography.com/14378/7423632/css/fonts.css)");
  else if (!/\sreferrerpolicy="origin"/.test(kit[0])) fail(f, 'the font kit <link> needs referrerpolicy="origin" (the kit refuses a request without a referrer)');
}

// The brand, from nyf-brand (nysfocus.com/brand/) in the versions brand.json pins (scripts/brand.mjs; 2026-11-09): the
// nysfocus.com header and footer and the shared <head> tags (icons, social, the header and footer's styles), exactly as
// npm run build puts them, on every page and 404.html; brand.css on every page, and every link to brand.css or brand.js
// the pinned version's. No copy of them in the project.
let pinned = null, b = null;
try { pinned = pins(); b = blocks(pinned); } catch (e) { fail("brand.json", e.message); }
for (const f of ["brand.css", "brand.js"]) {
  if (existsSync(`${dir}/${f}`)) fail(f, `comes from nysfocus.com/brand/ now (brand.json): delete ${dir}/${f}`);
}
for (const f of htmlFiles(dir)) {
  if (!pinned) break;
  const html = read(f);
  for (const m of html.matchAll(BRAND_LINK)) {
    const want = brandUrl(pinned.brand, `brand.${m[3]}`);
    if (m[2] + `brand.${m[3]}` !== want) fail(f, `links ${m[2]}brand.${m[3]}, expected ${want} (run npm run build)`);
  }
  if (isEmbed(dir, f)) continue;   // below
  if (!html.includes(`href="${brandUrl(pinned.brand, "brand.css")}"`)) fail(f, `doesn't link brand.css (${brandUrl(pinned.brand, "brand.css")})`);
  if (!html.includes(b.footer)) fail(f, "missing the nysfocus.com footer, or it was edited (run npm run build)");
  if (!html.includes(b.header)) fail(f, "missing the nysfocus.com header, or it was edited (run npm run build)");
  const i = html.indexOf(b.head);
  if (i < 0 || i > html.search(/<\/head>/i)) fail(f, "missing the shared <head> tags, or they were edited (run npm run build)");
}
// Behind nysfocus.com/brand/'s newest versions: a warning, and at launch a failure.
const latest = newest(), behind = [];
if (pinned && latest) for (const k of ["brand", "site"]) if (pinned[k] < latest[k]) behind.push(`${k} v${pinned[k]} (newest v${latest[k]})`);
if (behind.length && LAUNCH) fail("brand.json", `pins ${behind.join(" and ")}: take the newest before launch`);

// Embeds (pages.mjs): only in an article's iframe, so kept out of search, and without the header, footer or analytics,
// which the article has (Kyle, 2026-11-07: an article with six charts counted a reader seven times, and loaded Tag
// Manager seven times). The font kit, as on every page.
for (const f of embeds(dir)) {
  const html = read(f), head = html.slice(0, Math.max(0, html.search(/<\/head>/i)));
  const robots = [...head.matchAll(/<meta\b[^>]*>/gi)].map((t) => t[0]).find((t) => /name\s*=\s*["']robots["']/i.test(t));
  if (!robots || !/noindex/i.test(attr(robots, "content") || "")) fail(f, 'an embed needs <meta name="robots" content="noindex"> (it is only for an article\'s iframe)');
  if (/stats\.gridwork\.co|GTM-5GLGNHCQ|googletagmanager\.com/.test(html)) fail(f, "an embed has no analytics: the article around it counts the reader");
  if (/<!-- nyf-(header|footer|head)\b/.test(html)) fail(f, "an embed has no nysfocus.com header, footer or shared head tags (run npm run build)");
  const kit = html.match(/<link\b[^>]*href="https:\/\/cloud\.typography\.com\/14378\/7423632\/css\/fonts\.css"[^>]*>/);
  if (!kit) fail(f, "missing the font kit <link> (https://cloud.typography.com/14378/7423632/css/fonts.css)");
  else if (!/\sreferrerpolicy="origin"/.test(kit[0])) fail(f, 'the font kit <link> needs referrerpolicy="origin" (the kit refuses a request without a referrer)');
}

// 4. Sitemap lists exactly the pages.
if (!existsSync(`${dir}/sitemap.xml`)) fail("sitemap.xml", "missing (run npm run build)");
else {
  const listed = new Set([...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()));
  const expected = new Set(pages(dir).map((f) => pageUrl(cfg.slug, f)));
  for (const u of expected) if (!listed.has(u)) fail("sitemap.xml", `missing ${u}`);
  for (const u of listed) if (!expected.has(u)) fail("sitemap.xml", `lists ${u}, which is not a page`);
}

// workers.dev and pages.dev copies stay out of search; the nyf-interactives Worker removes this header on nysfocus.com.
if (!existsSync(`${dir}/_headers`) || !/^\/\*\s*\n\s+X-Robots-Tag:\s*noindex/im.test(read("_headers"))) fail("_headers", "must start with /* and X-Robots-Tag: noindex");
if (!existsSync(`${dir}/404.html`)) fail("404.html", "missing");

// 6. Hosting: a Cloudflare Worker with static assets (new projects), or a Pages project (2026-county-elections).
const walk = (p) => readdirSync(p, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(`${p}/${e.name}`) : [`${p}/${e.name}`]);
// Server code follows the rules in AGENTS.md: reader routes GET only, writes behind a secret token, never log what readers
// type or what's posted, no keys in the code.
function checkServerCode(files, { writes }) {
  for (const f of files.filter((f) => /\.(m?js|ts)$/.test(f))) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/console\.\w+\(([^)]*)\)/g)) if (/request|url|searchParams|\bq\b|query|address|body/i.test(m[1])) fail(f, `logs reader input? ${m[0].slice(0, 80)}`);
    if (/(api[_-]?key|secret|token)\s*[:=]\s*["'][A-Za-z0-9_\-]{16,}["']/i.test(src)) fail(f, "looks like it contains a key or token");
    writes(f, src);
  }
}
const fnDirs = ["functions", `${dir}/functions`].filter((d) => existsSync(d) && readdirSync(d).length);
if (cfg.worker) {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(cfg.worker)) fail("interactive.json", "worker must be lowercase letters, digits and hyphens");
  if (fnDirs.length) fail(fnDirs[0], "Pages Functions don't run on a Worker: put server code in worker/ and set main in wrangler.jsonc");
  const w = existsSync("wrangler.jsonc") ? jsonc(readFileSync("wrangler.jsonc", "utf8")) : null;
  if (!w) fail("wrangler.jsonc", "missing (the Worker's settings)");
  else {
    if (w.name !== cfg.worker) fail("wrangler.jsonc", `name must be "${cfg.worker}", the worker in interactive.json`);
    // "site", or "dist" for pages built at deploy: built there by the build, never committed (only "site" holds sources).
    const assets = (w.assets?.directory || "").replace(/^\.\//, "").replace(/\/$/, "");
    if (!["site", "dist"].includes(assets)) fail("wrangler.jsonc", `assets.directory must be "site" (or "dist", for pages built at deploy)`);
    if (assets === "dist") {
      const ignore = existsSync(".gitignore") ? readFileSync(".gitignore", "utf8") : "";
      if (!/^\/?dist\/?\s*$/m.test(ignore)) fail(".gitignore", "must list dist/: pages built at deploy are never committed");
      let tracked = "";
      try { tracked = execFileSync("git", ["ls-files", "--", "dist"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { /* no git here: .gitignore above is the check */ }
      if (tracked) fail("dist", `${tracked.split("\n").length} file(s) under dist/ are committed: remove them from git (git rm -r --cached dist), the build makes them`);
    }
    if (w.assets?.not_found_handling !== "404-page") fail("wrangler.jsonc", `assets.not_found_handling must be "404-page" (404.html for unknown paths)`);
    if ((w.assets?.html_handling || "auto-trailing-slash") !== "auto-trailing-slash") fail("wrangler.jsonc", `assets.html_handling must be "auto-trailing-slash": every page is a folder`);
    if (w.workers_dev === false || w.preview_urls === false) fail("wrangler.jsonc", "keep workers_dev and preview_urls on: the <slug>-test address serves a Preview");
    // Previews inherit no vars or bindings from production, and Workers Builds' preview command fails without this block.
    const BINDINGS = ["vars", "kv_namespaces", "d1_databases", "r2_buckets", "services", "durable_objects", "queues",
      "hyperdrive", "vectorize", "ai", "analytics_engine_datasets", "workflows", "browser", "images"];
    const bound = BINDINGS.filter((k) => w[k] !== undefined);
    if (bound.length && w.previews === undefined) fail("wrangler.jsonc", `has ${bound.join(", ")} but no "previews" block: give Previews safe values (see the template's wrangler.jsonc)`);
    if (w.main) {
      if (!existsSync(w.main)) fail("wrangler.jsonc", `main ${w.main} doesn't exist`);
      else if (w.main.replace(/^\.\//, "").startsWith("site/")) fail("wrangler.jsonc", "main must be outside site/: site/ holds only static files");
      else {
        const mainDir = w.main.replace(/^\.\//, "").split("/").slice(0, -1).join("/");
        checkServerCode(mainDir ? walk(mainDir) : [w.main], { writes: (f, src) => {
        // A route that writes (an ingest, an admin action) checks a secret token, set as a Worker secret.
        if (/["'](POST|PUT|PATCH|DELETE)["']/.test(src) && !(/authorization/i.test(src) && /env\.[A-Z0-9_]*(TOKEN|SECRET)/.test(src)))
          fail(f, "a route that writes must check a secret token (the Authorization header against an env secret)");
        } });
      }
    }
  }
} else if (cfg.pagesProject) {
  // Pages: static unless the project declares its Functions ("functions": true in interactive.json).
  if (fnDirs.length && cfg.functions !== true) fail(fnDirs[0], "this project has Functions: declare them with \"functions\": true in interactive.json (their rules are in AGENTS.md)");
  for (const d of fnDirs) checkServerCode(walk(d), { writes: (f, src) => { if (/onRequest(Post|Put|Patch|Delete)\b/.test(src)) fail(f, "Functions are GET only"); } });
} else fail("interactive.json", "needs worker, the Cloudflare Worker's name (a Pages project has pagesProject instead)");
// A pop-up from nyf-popups on every page (Kyle, 2026-12-10: required before launch): a script from
// https://nysfocus.com/popups/<popup>/v<N>/<popup>.js (the newsletter's, or a pop-up made for the project there), with
// data-source naming the project (its label in Plausible), never the template's placeholder. Missing: a warning, and at
// launch a failure. A project that shouldn't have one says why in interactive.json: "popup": { "exempt": "<reason>" }.
const POPUP = /<script\b[^>]*\bsrc=["']https:\/\/nysfocus\.com\/popups\/([a-z][a-z0-9-]*)\/v[1-9]\d*\/\1\.js["'][^>]*>/i;
const POPUP_PLACEHOLDER = "PROJECT NAME";
const exempt = cfg.popup?.exempt;
if (cfg.popup !== undefined && !(typeof exempt === "string" && exempt.trim().length >= 10))
  fail("interactive.json", 'popup must be { "exempt": "<why this project has no pop-up>" }, or left out');
const noPopup = [];
if (!exempt) for (const f of pages(dir)) {
  const tag = read(f).match(POPUP)?.[0];
  const source = tag && attr(tag, "data-source");
  if (!tag) noPopup.push(`${f} (no pop-up)`);
  else if (!source || source.trim() === POPUP_PLACEHOLDER) noPopup.push(`${f} (data-source is ${source ? "the placeholder" : "missing"})`);
}
if (noPopup.length && LAUNCH) for (const p of noPopup) fail(p.replace(/ \(.*$/, ""), `needs a pop-up from nyf-popups before launch, its data-source naming the project: ${p.match(/\((.*)\)$/)[1]} (README › Pop-ups)`);

// Secrets never go in the repo.
for (const f of htmlFiles(dir)) if (/(api[_-]?key|secret|token)\s*[:=]\s*["'][A-Za-z0-9_\-]{16,}["']/i.test(read(f))) fail(f, "looks like it contains a key or token");

if (setupCards.length) console.warn(`check: ${setupCards.length} page(s) still use the setup card (${setupCards.slice(0, 3).join(", ")}${setupCards.length > 3 ? "…" : ""}); npm run check:launch fails until each has its own link-card image`);
if (heavy.length) console.warn(`check: ${heavy.length} page(s) over ${MAX_KB} KB of HTML (${heavy.slice(0, 3).join(", ")}${heavy.length > 3 ? "…" : ""}); move data and maps into shared files the browser caches, or make them smaller (README › Speed)`);
if (noPopup.length && !LAUNCH) console.warn(`check: ${noPopup.length} page(s) without a pop-up ready for launch (${noPopup.slice(0, 3).join(", ")}${noPopup.length > 3 ? "…" : ""}); npm run check:launch fails until each has one, or interactive.json gives a reason for none (README › Pop-ups)`);
if (behind.length && !LAUNCH) console.warn(`check: brand.json pins ${behind.join(" and ")}; change the number, npm test, and look at the PR's preview`);
// In GitHub Actions, ::warning:: puts each on the run's summary, where a person sees it.
for (const w of dataWarnings) console.warn(`${process.env.GITHUB_ACTIONS ? "::warning::" : "check (rebuild): "}${w}; fix it in a PR`);
if (problems.length) {
  console.error(`${problems.length} problem(s):\n` + problems.map((p) => "  - " + p).join("\n"));
  process.exit(1);
}
console.log(`check: ${pages(dir).length} pages${embeds(dir).length ? ` and ${embeds(dir).length} embeds` : ""} OK for ${"https://nysfocus.com/interactives/" + cfg.slug + "/"}`);
