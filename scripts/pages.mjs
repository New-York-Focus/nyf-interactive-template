// Shared by the build and the checks: which files are pages, and the nysfocus.com address of each.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const BASE = "https://nysfocus.com/interactives/";

// JSON with comments and trailing commas (wrangler.jsonc).
export function jsonc(text) {
  let out = "", inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) { out += c; if (c === "\\") out += text[++i]; else if (c === '"') inStr = false; }
    else if (c === '"') { inStr = true; out += c; }
    else if (c === "/" && text[i + 1] === "/") { while (i < text.length && text[i] !== "\n") i++; out += "\n"; }
    else if (c === "/" && text[i + 1] === "*") { i = text.indexOf("*/", i + 2) + 1; }
    else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

// The folder the site is built in and served from: wrangler.jsonc's assets.directory ("site", or "dist" for a project
// whose pages are built at deploy and never committed), else "site" (a Pages project, or no Worker settings yet). The
// build and the checks use it when no folder is given, so the package scripts, which the template syncs, name none.
export function siteDir(path = "wrangler.jsonc") {
  if (!existsSync(path)) return "site";
  const d = jsonc(readFileSync(path, "utf8")).assets?.directory;
  return d ? d.replace(/^\.\//, "").replace(/\/$/, "") : "site";
}

export function config(path = "interactive.json") {
  const c = JSON.parse(readFileSync(path, "utf8"));
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(c.slug || "")) throw new Error("interactive.json: slug must be lowercase letters, digits and hyphens");
  return c;
}

// Every .html file under dir, as a path relative to dir with forward slashes.
export function htmlFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".html")) out.push(relative(dir, p).split(sep).join("/"));
    }
  };
  walk(dir);
  return out.sort();
}

// An embed: a chart or map made only to sit in an iframe in a nysfocus.com article (Kyle, 2026-11-07), marked
// <meta name="nyf-embed">. Not a page: no header, footer, shared head tags or analytics (the article around it has them,
// and counts the reader once), out of the sitemap and out of search (noindex). npm test checks each one for that.
export const EMBED = /<meta\s[^>]*name=["']nyf-embed["']/i;
export const isEmbed = (dir, f) => EMBED.test(readFileSync(join(dir, f), "utf8"));
export const embeds = (dir) => htmlFiles(dir).filter((f) => isEmbed(dir, f));

// Pages are folders: "index.html" and "county/erie/index.html". 404.html and embeds are not pages.
export const pages = (dir) => htmlFiles(dir).filter((f) => (f === "index.html" || f.endsWith("/index.html")) && !isEmbed(dir, f))
  .sort((a, b) => (a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b)));

export const pageUrl = (slug, file) => BASE + slug + "/" + file.replace(/index\.html$/, "");
