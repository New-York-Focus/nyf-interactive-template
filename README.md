<!-- nyf-template-sync: everything above this line is this project's own README; everything below comes from nyf-interactive-template (npm run template:sync replaces it). -->
# New York Focus interactive (template)

Start every reader-facing interactive from this repo. Each one is published at
`https://nysfocus.com/interactives/<slug>/` through the `nyf-interactives` Worker, from its own Cloudflare Worker with
static assets.

## Start a project
The quickest way: open an AI agent session (Claude Code, Codex) on this repo and say "start a new interactive"; it follows
`NEW-INTERACTIVE.md`. By hand:
1. Create a repo from this template, named `nyf-<slug>` (e.g. `nyf-2026-county-elections`), with **New-York-Focus** as its
   owner: GitHub picks your personal account by default, so switch the Owner menu before creating it.
2. Edit `interactive.json`: `slug` (the address after `/interactives/`), `worker` (the Cloudflare Worker's name, normally
   the repo name) and `title`, and set the same Worker name as `name` in `wrangler.jsonc`. Then search the repo for
   `example-interactive` and replace it with your slug.
3. Build the site into `site/`: one folder per page, each with an `index.html` (`site/county/erie/index.html` is served at
   `…/<slug>/county/erie/`). Keep data, images, styles and scripts in `site/` too.
4. `npm test` builds `site/sitemap.xml` and runs the checklist. It must pass; GitHub runs it on every pull request. Until
   the project has its own link cards, `npm run card:setup` writes a plain setup card so the setup can be committed;
   `npm test` warns about it, and `npm run check:launch` fails on it.
5. Ask Kyle to create the Cloudflare Worker (below) and to add the test entry to `nyf-interactives`.

## The checklist (what `npm test` enforces)
- **Relative links only.** No `href`, `src`, `action`, `fetch()` or CSS `url()` starting with `/`, and no `<base>`.
- **Every page is a folder** ending in `/`.
- **Canonical and `og:url`** on every page are its `https://nysfocus.com/interactives/<slug>/…` address. No links to
  `pages.dev`, `github.io` or `workers.dev`.
- **`sitemap.xml`** lists exactly the pages. `npm run build` writes it, so don't edit it by hand.
- **A pop-up from `nyf-popups` on every page** before launch, its `data-source` naming the project, or a reason for none in
  `interactive.json` (Pop-ups, below): a warning until then, a failure in `npm run check:launch`.
- **`_headers`** starts with `X-Robots-Tag: noindex`, so the `workers.dev` copy stays out of search. The router removes it
  on nysfocus.com.
- **`404.html`** exists.
- **`wrangler.jsonc`** names the Worker in `interactive.json` and serves `site/`: `assets.directory` `site`,
  `not_found_handling` `404-page`, every page a folder (`auto-trailing-slash`), and `workers_dev` and `preview_urls` on.
- **Static, unless it needs server routes.** Server code goes in `worker/`, with `main` in `wrangler.jsonc`; it never
  logs what readers send, holds no keys, and any route that writes checks a secret token against the `Authorization`
  header (the rules are in `AGENTS.md`). Pages Functions (`functions/`) aren't allowed on a Worker.
- **No keys or tokens in the repo.** Kyle enters secrets in Cloudflare himself.
- **Analytics** on every page: the Plausible script (tagged `event-category="Interactives"`, so interactives can be filtered in
  Plausible like article categories) and the Google Tag Manager snippet, exactly as in `site/index.html`.
- **Brand fonts** on every page: the nysfocus.com font kit `<link>`, as in `site/index.html`, with
  `referrerpolicy="origin"`.
- **The brand from `nysfocus.com/brand/`,** in the versions `brand.json` pins (`{ "brand": 1, "site": 1 }`): every page
  and `404.html` links that version's `brand.css`, and any link to `brand.css` or `brand.js` is that version's
  (`npm run build` points them there); no copy of either in the project.
- **The nysfocus.com header and footer** on every page and `404.html`, exactly as the pinned site version has them, each
  marked with its version (`data-nyf-site`). `npm run build` puts them there; don't edit them in the pages.
- **The shared head tags** on every page and `404.html`, exactly as the pinned brand version has them: the site's icons,
  the social tags that are the same on every page (`og:site_name`, `twitter:site`…), a font preconnect, and the link to
  the header and footer's styles. `npm run build` puts them before `</head>`.
- **Not behind:** `npm test` warns when `brand.json` pins an older version than the newest; `npm run check:launch` fails.

- **Search and link cards, on every page** (a project can't launch without them):
  - a `<title>` no wider than **580px** in Google's results (20px Arial), and a `<meta name="description">` no wider than
    **920px** (14px Arial). `npm test` measures both and prints the width. No two pages share a title or a description.
  - a link-card image: `og:image` pointing to a **1200×630 PNG or JPEG** in this project (under 5 MB), with matching
    `og:image:width` and `og:image:height`, an `og:image:alt` describing it, and `twitter:card` set to `summary_large_image`.
    `site/share.png` is a placeholder: `npm test` fails if a project still uses it. Make one image per page if the pages
    differ (the county elections project draws each county's chart); keep text off the image, since platforms show the
    page title beside it.

Not checked automatically, but expected: `twitter:image:alt` (the same as `og:image:alt`), and a page that works at phone width.

## Brand: colors, fonts, the header and the footer
- **Where it comes from:** `brand.css`, `brand.js`, the nysfocus.com header and footer and the shared head tags are
  served by `nyf-brand` at `https://nysfocus.com/brand/`, one copy for every interactive (2026-11-09). Each change there
  is a new numbered version, never an edit to one already out; `brand.json` pins the versions this project uses, and
  `npm run build` reads them (into `.brand/`, kept between builds) and puts them in the pages. To take a newer version,
  change the number, run `npm test`, and look at the PR's preview before merging. To change the brand itself, change
  `nyf-brand` (its README), never a project.
- **Colors, fonts and spacing:** `brand.css` has the nysfocus.com colors (with the brand kit's tertiary blues and
  light gray, `--nyf-blue-mid`, `--nyf-blue-light`, `--nyf-blue-pale` and `--nyf-grey-light`, for uses that need more
  colors to tell things apart), type and spacing as CSS variables
  (`--nyf-yellow`, `--nyf-ink`, `--nyf-font-headline`, `--nyf-font-serif`…, and the 8px spacing scale `--nyf-space-1`
  to `--nyf-space-8`, with `--nyf-gutter` and `--nyf-section`, which grow with the screen as the site's do). Space things
  as the site does: tight inside a group, generous between groups. Link the font kit and `brand.css` from every page, as `site/index.html`
  does (the build points `brand.css` at the pinned version), and style with the variables. The fonts (Knockout and Chronicle, from Hoefler&Co) are licensed for nysfocus.com:
  they load on `nysfocus.com/interactives/…` but not on `workers.dev` previews, which show the fallbacks. The kit checks
  the referrer and refuses a request without one (403), so its link carries `referrerpolicy="origin"`, which sends
  `https://nysfocus.com/` whatever the page's own policy: the 2026 election results set `no-referrer` for X's video
  server, and Safari then showed pages without their fonts, mostly links opened from email and social apps
  (2026-11-05). `npm test` checks it.
- **Shared pieces:** `brand.css` also has the site's section header, a full-width yellow bar (`<h2 class="nyf-section-bar">`,
  inside a container padded by `--nyf-gutter`); the dek under the headline (`<p class="nyf-dek">` right after the `<h1>`);
  a sentence under a section bar on what the section shows (`<p class="nyf-section-dek">`); a label above a list
  (`<p class="nyf-label">`, uppercase under a short yellow rule); secondary text such as "47% reporting" (`.nyf-meta`); and
  the site's 1366px frame for data pages (`<main class="nyf-wide">`; article-like pages keep a narrow reading column).
  From the 2026 election results: a kicker over the headline (`.nyf-kicker`: "Last updated at 10:42 pm ET on Nov. 3");
  breadcrumbs styled as the site's article categories (`.nyf-crumbs`); a section shelf, a row of links to an
  interactive's sections that sticks under the header (`.nyf-shelf`, on `--nyf-paper`, the page's own section with
  `aria-current="page"`, underlined in yellow), with menus where it needs them (`<button class="nyf-shelf-btn"
  aria-expanded="false" aria-controls="…">` in the row, `<div class="nyf-shelf-panel" id="…" hidden>` after it; the menu
  holding the page has `nyf-here`; `brand.js` opens them on a click or a tap, never on hover); and tooltips (`.nyf-tip` with `data-tip` and an `aria-label`, on hover,
  focus or a tap, at most 12.5rem wide), which `brand.js` keeps 8px inside the screen (load it with
  `<script src="brand.js" defer>`; the build points it at the pinned version). `site/index.html` and `site/detail/index.html` use them.
- **Type sizes, one per job** (`--nyf-text-*` in `brand.css`): 12px capitals for breadcrumbs, a shelf, labels and meta
  lines ("47% of election districts reporting", "Called by the AP at 10:30 pm ET on Nov. 3"); 14px gray for
  secondary text (a kicker, a source line, a party under a name, map legends); 16px for text, tables and controls; 18px
  for a section's description; 20px for the dek. Between a page's blocks, a section gap (`--nyf-section`), never stacked
  margins.
- **Editorial style** (New York Focus's style guide, the newsroom's Google Doc, in reader-facing text; Decisions,
  2026-12-20):
  - "US" without periods ("US House"); the serial comma; names as the official source has them.
  - **Titles and chambers** in full before a name, without "state": "Governor Kathy Hochul", "Representative Mike
    Lawler", "Senator Joe Thornton", "Assemblymember Tom Smith" ("Assemblymember", one word); "the New York Senate",
    "the New York Assembly", "the Senate", "the Assembly". "state Senate", "state Assemblymember" only where state and
    federal offices are mixed (a page of both) or it would otherwise be unclear.
  - **Numbers in running text** (deks, sentences, notes): zero to nine in words, then numerals ("five bills", "13
    counties"); "5 percent", never "%"; rounded millions as "1 million", "24.7 billion". **In displays** (a featured
    metric, a table, a chart, a map's hover card) and wherever precision matters (vote totals): numerals, exact figures
    and "%" ("6", "45.2%", "1,308,045").
  - **Dates:** "December 4" with a day alone; a full date abbreviated, "Dec. 4, 2026" (Jan., Feb., Mar., Apr., May,
    June, July, Aug., Sept., Oct., Nov., Dec.); "January 2022", no comma; headlines spelled out ("December 4, 2026").
    A display label that must be brief may shorten a day too ("Last updated at 10:42 pm ET on Nov. 3").
  - **Times** as "10:42 pm" and "12:50 am", lowercase without periods; with the day where they can span days ("Called by
    the AP at 10:30 pm ET on Nov. 4": the 2026 election results' calls came over three days).
  A count of what's left says first what's already done: "She has acted on one and must decide on the other by
  December 31", not "She must decide on one more by December 31" (Veto Watch's deadline deks).
  `scripts/style.mjs` has these as code, tested. Running text: `number` ("five"; "24.7 billion"), `count`, `percent`
  ("5 percent"). Displays: `figure` ("6", "1,308,045") and `pct` ("45.2%"). Both: `date` ("December 4", "Dec. 4,
  2026"), `month`, `time`, `list` (the serial comma), `office` ("Senator", "Assemblymember") and `chamber` ("New York
  Senate"). Use them in a build rather than writing your own.
- **Accepted alternatives** (Decisions): a dense dashboard with many sections may head them with a thin yellow rule and a
  heading in capitals (`.nyf-section-rule`) instead of the full bar; a data page may set its dek in sans, as wide as the
  page (`.nyf-dek.nyf-dek-data`), and keep Chronicle for long reading only (a live blog's posts); a project with many
  pages that look alike (district maps) may put the page's name on its link cards.
- **Footer and header:** the website's footer, as-is, at the end of every page, and the short version of its header (the
  bar it shows once you scroll: logo, menu, Donate and Sign Up) at the start, between `<!-- nyf-footer… -->` and
  `<!-- /nyf-footer -->` and the same for `nyf-header`. They're the site's own markup with links made absolute, and its own
  CSS rules for them, scoped to `.nyf-header` and `.nyf-footer` after a reset (in `site.css`, linked in the head), so they
  and the interactive can't restyle each other; a few lines of script replace the site's JS for the header's menu.
- **Keeping them in sync:** `nyf-brand` compares them with nysfocus.com every morning and opens an issue when they
  differ; a new site version is released there and moved to "current" (its README). The `nyf-interactives` router then
  swaps the current header and footer into the pages of every project whose entry has `brandSite: true`, as it serves
  them, so those projects show it within minutes with no rebuild; the version in `brand.json` is what the pages are built
  with (the fallback, and what `workers.dev` and `pages.dev` previews show). Change it to stay current there too.

## Maps (SVG)
Lessons from the 2026 election results maps:
- **Street maps:** a map that needs streets under it (zoomable, in MapLibre GL) uses New York Focus's own basemap,
  `https://nysfocus.com/maps/basemap/<date>/gray.json`, New York Focus's grey (or `light.json`, with blue water and green parks; nyf-maps' README lists the builds), never a third-party tile
  server (Decisions, 2026-12-08). Pin the date; credit "© OpenStreetMap contributors" and "Protomaps".
- **Borders drawn once.** Each shape drawing its own border makes shared borders look doubled or thin, and a neighbor
  drawn later covers half of a hover outline. All three fixes are needed:
  1. When thinning shapes, snap points to a fixed grid (not "drop a point close to the last one"), so neighbors keep the
     same points along the border they share.
  2. `vector-effect: non-scaling-stroke` on map paths, so a 1px border is 1px however the map is scaled.
  3. Shapes get `stroke: none`; a script clones each path's `d` into a `<g class="edges">` above them, with
     `pointer-events: none`, and moves the hovered shape's border to the end of that layer. (On a simpler map, moving
     the hovered shape itself to the end of the SVG fixes the hover outline.)
- **Gotchas:** give the cloned border paths a class, or a rule like `path:not([class]) { fill: … }` fills them and covers
  the map. An SVG element has no `.hidden` property: use `toggleAttribute("hidden", …)`. SVG text scales with the
  drawing: size map labels from the viewBox (e.g. `W / 46`), not in CSS pixels.
- **Smaller maps:** inline SVG is most of a map page's weight. Snap coordinates to a grid and write paths as relative
  steps (`l-.5 2.5 1.5.5`, not `L325.5,299L327,299.5`): the 2026 election results home page went from 1.24 MB to 0.74 MB
  with identical shapes.
- **Phones:** a map has to earn its scroll there. The election results home page hides its maps under 600px (the page
  is 60% shorter); its race pages, where the map is the point, keep theirs.
- **New York City:** a "New York State / New York City" switch showing one view at a time, both the same height
  (`aspect-ratio` on both SVGs), reads better than an inset or stacking them.
- **Hover cards:** the place's own results in a small table (party dot, last name, votes, share), one `tip()` for every map.
  Place a card against what it's actually positioned in (its `offsetParent`), not the map you assume it is: when a phone
  layout made the map `position: static`, every card showed far above the tap. Keep it on the screen: below and right of
  the point, or above it when there's no room below.
- **A tap isn't a click.** If a map does something different for a mouse and a finger (a click opens a district, a
  first tap shows its card; a click scrolls to the place's row in a table, a tap doesn't), read the pointer type from
  the press, not the click: Safari on an iPhone reports a tap's `click` as `pointerType: "mouse"`, and Chrome, where
  you test, doesn't. On the 2026 election results every tap scrolled the page to the county table, and a first tap
  opened a district's page (2026-11-05):

  ```js
  let pressedWith = "mouse";
  map.addEventListener("pointerdown", (e) => { pressedWith = e.pointerType || "mouse"; });
  map.addEventListener("click", (e) => {
    const mouse = (e.detail === 0 ? "mouse" : pressedWith) === "mouse";   // Enter on a keyboard: as a mouse
    // …
  });
  ```
  To test it in Chrome, make a click's `pointerType` say "mouse" as Safari does (override its getter on
  `PointerEvent.prototype` in an init script) and tap with Playwright's touchscreen.
- **Legends** go under the map and name only what's on it: a color's key appears once that color is drawn (a third
  party, a tie), not before.
- **Filtered maps:** places a filter leaves out turn a flat light gray, so the state keeps its shape; those shown keep
  their color with an ink outline. A fade all but erased the state.

Other patterns that worked: a sticky map beside a list
(`position: sticky` inside a grid), stacked on a phone. To measure nysfocus.com's styles, render saved copies of its
pages with Playwright, outside requests blocked, and read the computed styles.

## Tables and filters
- **Data tables:** a row's color is a bar at its start, not a dot, so the name and the line under it start the same
  distance from it; dots stay where they label one line (legends, hover cards, column heads). Tables sort by any column
  (`aria-sort` on the header), the arrow joined to its label by a non-breaking space (`content: "\00a0▼"`) so it
  never drops to a line of its own. On a phone, a wide table scrolls sideways in its own box with its first column
  pinned, so no page is wider than the screen. A column that doesn't fit can go under the one beside it where that
  second line is secondary (a results table's votes under each share); but where the share is the thing to read (a
  turnout table), keep each row to one line and give the column more room instead: counts under the shares made them
  harder to read (2026-11-05).
- **A row still in progress** (a county still counting): its row in the brand's cream with light diagonal stripes, as
  its map shape is hatched (`repeating-linear-gradient(135deg, rgb(12 35 41 / .07) 0 1.5px, transparent 1.5px 6px),
  var(--nyf-cream)` on the `<tr>`, and its cells transparent, so the stripes run on across them), and its name a
  tooltip with the detail ("93% of election districts reporting (1,006 of 1,083)"). No column for it, and no key over
  the table: the stripes read as "in progress", and the tooltip says the rest.
- **Filters:** behind a quiet "Filters" button, closed at first; groups of options, each on or off, one per group (no
  "All": none on is everything), each with its count, the groups combined; while any is on, "Showing 22 of 150
  districts: open, contested · Clear filters" under the button. The choice goes in the page's address
  (`?seat=open&race=contested`) so a link opens on it. Counts that change with live data are counted again on each load,
  and an option with none stays on offer. On a wide screen the groups sit on one line, above the table and the map.

## Election projects
From the 2026 general election results (`nyf-2026-election-results`, its Decisions), for primaries and generals to come:
- **Winners called, never leaders:** a race is called when the Associated Press calls it, or when it's uncontested (as
  many candidates as seats, or fewer) once the polls close; nobody is "leading" or "trailing", since which districts
  have reported isn't known. Candidates are sorted by votes, with their shares and how many election districts have
  reported. An accepted alternative where no one calls the races (the 2026 county elections, from counties' unofficial
  counts): leads, labeled as leads, and never calls.
- **The winner's ✓:** right after the name where the share has a column of its own (a results table), after the share
  where it follows the name on the same line ("Meeks 80.5% ✓"); joined to the word before it so it never wraps alone; a
  tooltip (`.nyf-tip`) says who called it and when.
- **Incumbents:** "(i)" after the name, as the AP does (lowercase, so it doesn't read as Independent), joined to the
  name, "Incumbent" in its tooltip.
- **Party colors:** `--nyf-party-*` in `brand.css`, two shades each (the lighter for a margin under 10 points on a map),
  checked for color-blind readers; a race's party is its candidate's first line; votes on a candidate's lines combined
  by default.
- **Turnout:** ballots over everyone who could vote. In New York, with no same-day registration, that's everyone
  registered by the deadline, active and inactive (inactive voters can still vote), as the footnote says: "a share of
  eligible voters: everyone registered to vote by the October 24 deadline". Both numbers from one source, the state's:
  ballots as the top race's total votes (every candidate, write-ins, blank and void: every ballot has the race),
  registration from the board's enrollment file; not another source's estimate (the UF Election Lab's turnout is over
  every eligible citizen, registered or not). Labeled unofficial, with which ballots are still out (late mail ballots,
  military and overseas ballots, affidavit ballots), until the results are certified.
- **Seats flipped:** a called seat whose winner's party (their first line) isn't the party of the seat's sitting member,
  or its last member's if it's vacant (by hand). Every seat's holder, running or not, from Open States (Legislature) and
  the congress-legislators project (House). Said by the party that gained the seat, in its color: "D flip" under the
  district, a filter's options "Dem +2" and "Rep +1"; arrows ("2 R → D · 1 D → R") had to be parsed to be read.
- **Freshness:** a page with live results says when they were last updated over its headline ("Last updated at 10:42
  pm ET on Nov. 3", the official source's time), and names a part that's gone quiet. Search engines read that time from
  the page itself: write it, the page's `dateModified` and the sitemap's `<lastmod>` into the page as it's served (the
  election results' `worker/fresh.js`).
- **Google's LIVE label:** Google shows the red LIVE label in Top Stories only on a page marked up as a schema.org
  `LiveBlogPosting`; a `WebPage` with a fresh `dateModified` gets "2 hours ago" instead. On the 2026 election results,
  adding it put the home page in Top Stories with the label beside NBC's and the New York Times's within the hour
  (2026-11-04). Add it to the page with the live coverage (a live updates feed: that project's home page) as the Worker
  serves it, and only while the coverage is live:
  - `coverageStartTime`: when the coverage started (the feed was turned on); `coverageEndTime`: when it ends (the feed's
    hard stop). Google drops the label after the end, so move the end, not the markup, to extend the coverage.
  - `liveBlogUpdate`: the newest updates (10), each a `BlogPosting` with a `headline` (its text, cut to 110 characters),
    `articleBody`, `datePublished`, `url` and `author`; the updates must be ones a reader can see on the page.
  - `headline`, `url`, `image` and `publisher` as the page's own (its `og:title`, canonical and link card).
  - Nothing before there's an update, after the end, or on any other page; on any failure, the page as built.
  - The election results' `liveBlog` in `worker/fresh.js` (and its tests in `test/fresh.test.js`) does all of this; copy
    it. Check the live page with Google's Rich Results Test ("Live blog"), and ask for a recrawl in Search Console (URL
    Inspection › Request indexing) to have Google see it sooner. The label is Google's to show, and not promised.


## Embeds (charts for an article)

**A chart or map made for an article goes in `nyf-embeds`, not in a project** (2026-11-09): one repo for every embed,
served at `nysfocus.com/embeds/YYYY/MM/name/`, with its checks, its height measured for each width, and an embed code to
paste into the article (`embed-code.txt`). The code is complete in itself: its iframe, sized by its own `<style>` from
the first paint, so the article never moves as the chart loads, and it works wherever the article's HTML goes,
including the sites that republish our articles, with no other code. Its README says how to add one. A published
embed stays as it ran, and its address is never reused.

The exception: an embed that reads a live project's data (a results widget, say) stays in that project, which serves
it; `nyf-embeds` will map an `/embeds/` address to it (its `external.json`, added with the first such embed). Such an
embed follows the same rules, which `npm test` here checks:

- Mark it with `<meta name="nyf-embed" content="chart">` and `<meta name="robots" content="noindex">` in its `<head>`.
  Then `npm run build` leaves out (or takes out) the header, footer and shared head tags, and leaves it out of the
  sitemap, and `npm test` checks that it has no Plausible or Tag Manager: the article around it counts the reader, once.
  It keeps the font kit `<link>`, its own relative links and the size limits.
- Report its height to the article, so the iframe fits it: `parent.postMessage({ nyfChart: location.pathname, height },
  "*")` on load and whenever it changes (a `ResizeObserver` on its content). `nyf-embeds`' loader listens for it.
- Load what it needs and no more: a map's shapes simplified for its size; libraries once, from a pinned version.
- Its interactions can be counted on the article's pageview: `parent.postMessage({ nyfEvent: "county", label: "Erie" },
  "*")` becomes a Plausible "Embed Interaction" event (`nyf-embeds` › README › The embed code).

## Speed
Measured on the 2026 election results pages (Lighthouse, and a phone-speed Chromium), 2026-10-31:
- **Nothing shifts after load.** Anything a script draws after the page loads (a results table, a chart, a list) starts
  in the page at the size it will be: render it in the build with the same code, or reserve its space, including lines
  that appear later ("Called by …"). The results table that replaced a shorter list was those pages' biggest layout shift.
- **Controls keep one height whatever the font.** A switch sized by its text was a pixel taller in Safari than elsewhere,
  nudging the map under it; give such controls a fixed height (and line height).
- **Images have `width` and `height`** (`npm test` fails one without), so their space is kept while they load.
- **Pages stay under 500 KB of HTML** (`npm test` warns): a big page costs a phone time just to read, however fast the
  connection. Move data and maps a page doesn't need at first into files the browser caches, or make them smaller (Maps).
- **Hidden panels draw their content the first time they open.** `loading="lazy"` doesn't stop images in an off-canvas
  panel from downloading: a live-updates panel was loading about 850 KB of photos on every visit.
- **Third-party scripts** are the largest script cost: Google Tag Manager's tags (GA4 and a Google Ads conversion tag)
  about 1.3s of a mid-range phone's processor, Cloudflare's bot check another 0.45s. Both are set outside the repo (in
  Google Tag Manager, and in Cloudflare for all of nysfocus.com); don't add more without asking.

## Cloudflare Worker settings (Kyle creates the Worker)
Workers & Pages › Create › Worker › **Import a repository** (Workers Builds), choosing `New-York-Focus/nyf-<slug>`:

| Setting | Value |
|---|---|
| Worker name | the repo name, the same as `worker` in `interactive.json` and `name` in `wrangler.jsonc` |
| Production branch | `main` |
| Build command | `npm test` |
| Deploy command | `npx wrangler deploy` |
| Preview builds | on (Settings › Build › Branch control): every branch gets a Preview at `<branch>-<worker>.new-york-focus.workers.dev` (noindex) |

A project whose pages are built at deploy (Server routes › Live data) has three more settings, which Kyle sets:
- **Build command:** `rm -rf dist && cp -r site dist && node source/render.mjs && npm test` (its own render step).
- **Build variable** `NYF_REBUILD=1`, on the build for `main` only.
- **A deploy hook** (Settings › Builds › Deploy Hooks, branch `main`), its URL saved as the Worker secret
  `DEPLOY_HOOK_URL`: the URL is the credential, so it goes nowhere else.

The rest of the Worker's settings live in `wrangler.jsonc`, which every deploy applies.
- **Two kinds of key.** Workers Builds makes its own API token to deploy the Worker: that's Cloudflare's, and nobody
  handles it. A project's own secrets (a write route's token) are set by Kyle under Settings › Variables and Secrets,
  with **Production** selected (not Previews Base), never in the repo.
- **Storage.** A KV binding without an `id` (`"kv_namespaces": [{ "binding": "RESULTS" }]`) is created on the first deploy.
- **Previews** get none of production's vars, bindings or secrets: `wrangler.jsonc` › `previews` gives them safe values,
  and `npm test` fails if a project has vars or bindings without that block.

## Server routes and tests (only if a project needs them)
- **Code:** `worker/`, with `main` in `wrangler.jsonc`, and only what's deployed. List its routes in
  `assets.run_worker_first` so static pages don't run it. `AGENTS.md` › Rules has the rules for reader and write routes.
- **Accepted alternatives** (Decisions): a live-data project may run its Worker on its pages too, to write how fresh their
  data is into them, as long as any failure serves the page as built. A route a reader's browser posts to is allowed
  only through the router's list for that route, which checks the request comes from a nysfocus.com page and adds a
  shared secret the route checks. Never for a newsletter sign-up: the router answers those itself (Pop-ups, below).
- **Paths:** the `nyf-interactives` router removes `/interactives/<slug>` before a request reaches the Worker, so
  `nysfocus.com/interactives/<slug>/api/x` arrives as `/api/x`. Write routes aren't reached through nysfocus.com at
  all: they're called at the Worker's `workers.dev` address.
- **Tests:** in `test/` (fixtures in `test/fixtures/`), run by a `test:project` script in `package.json`. GitHub runs it on
  every PR after `npm test`, installing from `package-lock.json` first. Keep test code out of `worker/`: `npm test` checks
  everything there as deployable code (a fake token in a test would fail it).
- **Rebuilds from live data** (a scheduled workflow, or one the Worker starts when the data changes) run with
  `NYF_REBUILD=1` in their environment, and so does the Worker's production build: Workers Builds runs `npm test`
  again on the rebuild's commit before deploying it, so without the variable there (Worker › Settings › Build › Build
  variables, on the build for `main`), a rebuild that only warned would commit pages its deploy then refuses. Set it
  on the production build only: PRs are checked by GitHub, which never sets it. A rebuild exists to publish new data, so what new data can trip warns there and
  fails only in a PR:
  - `npm test` (`scripts/check.mjs`): a page's title or description too wide for search, or the same as another page's,
    becomes a `::warning::` on the run's summary. Everything else (links, analytics, the brand, the sitemap) still fails:
    data can't break those, so a failure there is a code problem that shouldn't go live.
  - The project's own tests: a test that judges the data (a source printing a record differently, a hand entry that the
    record now agrees with or contradicts) prints `::warning::` and passes when `process.env.NYF_REBUILD === "1"`, and
    fails otherwise. A test of the code always fails. (Veto Watch: a test on the governor's memos' closing lines would
    have stopped every rebuild over four memos printed differently.)

  A PR's checks never set it, so whoever opens the next PR sees the problem and fixes it there.
- **Live data:** a project whose data changes while it's live starts from `kits/live-data/` (its README), and picks by
  how fast the data changes (Decisions, 2026-12-21):
  - **A few times a day** (a governor's decisions, a weekly count): pages built at deploy. `wrangler.jsonc` serves
    `dist/`, which `.gitignore` lists and the build makes (`npm test` checks both); hand-written files stay in `site/`.
    The Worker starts a build through a deploy hook when the data changes, saves the data each build reads to R2, and a
    freshness watch opens an issue when the pages trail the data past the project's alarm margin. Nothing data-driven is
    committed, so data updates never conflict with a PR. The kit's README has the setup.
  - **Every few minutes** (an election night): pages are built once, by PR, at their final size with no data; the page
    reads the data from the Worker (`api/…`, cached a few seconds at the edge), and the Worker writes it into the HTML
    as it serves each page (`run_worker_first`), any failure serving the page as built. Nothing is rebuilt for data. The
    kit's `worker/live.js` does it: the build marks each part that changes (`<!-- nyf-live:<key> -->`) and the Worker
    fills it from the data (kit README › Pages filled as they're served). From the 2026 election results, which wrote in
    how fresh their results were.
  - Either way: faster checks for a set time, `api/status`, and values entered by hand before their official record.
- **Failures open an issue.** A scheduled rebuild or data check that fails opens a GitHub issue, once while it's open,
  so nobody has to be watching (the template's weekly check, `.github/workflows/template.yml`, does it the same way):
  ```yaml
      - if: failure()
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          title="Rebuild from live data failing"
          [ -n "$(gh issue list --state open --search "in:title \"$title\"" --json number --jq '.[].number')" ] ||
            gh issue create --title "$title" --body "Run: $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID"
  ```
  with `issues: write` under the workflow's `permissions`. Close the issue once it's fixed. A live-data project's
  `api/status` says when the data was last checked; a workflow that reads it and opens the same kind of issue when the
  last check is too old catches a job that stopped running without failing.
- **Local build tools** (map tools, Playwright for link cards) go in `source/package.json`, so the root, which Workers
  Builds installs, keeps only what the Worker and its tests need. A globally installed Playwright loads in an ES module
  with `createRequire(import.meta.url)("playwright")`; `import` doesn't find it.

Merging to `main` publishes to production. Readers only see it once `nyf-interactives` serves the slug.

## Pop-ups (nyf-popups)
Every interactive has a pop-up before launch (Kyle, 2026-12-10): `npm test` warns while a page has none, and
`npm run check:launch` fails. Pop-ups and calls to action come from `nyf-popups`, at `nysfocus.com/popups/` (its README),
never copied into a project.
- **The newsletter pop-up** is in the template's pages already: one tag on every page, after the page's own scripts. Set
  its `data-source` to the project's name (its label in Plausible, "Veto Watch pop-up"); the template's placeholder,
  `PROJECT NAME`, fails at launch:
  ```html
  <script src="https://nysfocus.com/popups/newsletter/v1/newsletter.js" data-source="Veto Watch" defer></script>
  ```
  Its sign-ups go to `/interactives/<slug>/api/signup`, answered by the router once the project's launched entry names
  its Mailchimp tag (`signup: { tag: "Veto Watch 2026" }`, Launch step 4). The project needs no key, token or route. On a
  `-test` address and a Preview, the pop-up shows but a sign-up can't go through.
- **A pop-up of the project's own** (its own wording, photo or call to action): made in `nyf-popups` as a new pop-up
  (`src/<name>/<name>.js`, starting from a copy of the newsletter's), released and versioned there like any other, and
  linked the same way (`https://nysfocus.com/popups/<name>/v<N>/<name>.js`). The check accepts any pop-up from there.
- **A new version** of a pop-up is taken by changing the number in its tag, in a PR whose preview shows it first.
- **No pop-up:** a project that shouldn't have one says why in `interactive.json`,
  `"popup": { "exempt": "<the reason>" }`, and its router entry says so too (`noSignup`). Exempt today: the 2026 county
  elections dashboard (Kyle, 2026-12-10).

## Launch
Each step is a PR in `nyf-interactives` (its `CLAUDE.md` has the details):
1. `"<slug>-test": { worker: "<worker>", preview: "<branch>" }`: check the Preview at `nysfocus.com/interactives/<slug>-test/`.
2. Merge to `main` here, so production is deployed (readers can't reach it yet).
3. Add the service binding for the Worker and change the entry to `{ worker, binding, test: true }`: check
   `<slug>-test` again, now through the path readers will use.
4. Every source the project reads is tested end to end before launch: a real message, file or record sent through it
   arrives and shows up on the page, and a live-data project's `api/status` shows when each source last delivered.
   (Veto Watch: the governor's press office email list never delivered a single message, and nobody noticed until late.)
5. Once `npm run check:launch` passes here (every page has its own link card), rename the entry to `<slug>` and remove
   `test`. That merge is the launch. A project with the newsletter pop-up adds its tag to the entry in the same PR:
   `signup: { tag: "<Project> YYYY" }` (Pop-ups, above).
