/**
 * FILE: test/ui-fixes.test.mjs
 * PURPOSE: Guards for the fixes from the 30 Nov 2026 screenshot audit (1440 px and 390 px): string checks on the
 *          assembled page (server/ui.mjs), so a later edit that brings one of the bugs back fails here.
 * USAGE: npm test
 * NOTES: The phone widths themselves were measured in a browser at 390 px; these checks pin the rules that fixed them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const fn = (name) => { const a = html.indexOf(`function ${name}(`); assert.ok(a > 0, `no ${name}`); return html.slice(a, html.indexOf("\n}\n", a)); };

test("a post job's toast needs the reel, the network and a status with words (no '✓ → : the studio posts it at')", () => {
  const live = fn("live");
  const guard = live.indexOf("if (!r || !r.slug || !r.network");
  assert.ok(guard > 0, "the row guard is gone");
  assert.ok(guard < live.indexOf('tr("pub.st.queued")'), "the guard comes before the toast");
  assert.match(live.slice(guard, guard + 200), /r\.status === "queued" && r\.at/);
});

test("an address's Ideas tab is set before the page is drawn, and the open explainer is in the redraw signature", () => {
  const route = fn("route");
  assert.ok(route.indexOf("ideaTab = it[1]") < route.lastIndexOf("showHome();"), "ideaTab after showHome() draws the old tab");
  assert.match(fn("renderHome"), /page === "explainer" \? \[EX\.sel, EX\.for\] : 0/);
});

test("Results reads with a time limit, so a request the studio never answers ends in Retry", () => {
  const within = fn("apiWithin");
  assert.match(within, /AbortController/);
  assert.match(within, /timedOut \? once\(\)/, "one more try after the time limit");
  assert.match(fn("loadPerf"), /apiWithin\(path\)/);
  assert.match(html, /insView = undefined; apiWithin\("\/api\/perf\/insights"\)/);
});

test("Help is in the phone header, About is one press away from Help, and Projects lights no tab", () => {
  const phone = html.slice(html.indexOf("@media (max-width: 480px) {  /* a phone's first header row"));
  assert.doesNotMatch(phone.slice(0, 600), /header #helpBtn \{ display: none; \}/);
  assert.match(fn("palOpen"), /data-palabout="1"/);
  assert.match(html, /closest\?\.\("\[data-palabout\]"\)[\s\S]{0,80}palClose\(\); openAbout\(\);/);
  assert.match(fn("paintNav"), /!noSec && b\.dataset\.sec === secOf\(page\)/);
});

test("the wizard's title-bar close stays a small button on a phone, and its count is the header chip's", () => {
  assert.doesNotMatch(html, /#wz \.w9ver \{ width: 100%; \} #wz \.w9btn \{ min-width: 0; flex: 1; \}/);
  assert.match(html, /#wz \.w9foot \.w9btn \{ min-width: 0; flex: 1; \}/);
  const wiz = fn("paintWizard");
  assert.match(wiz, /const ess = steps\.filter\(\(x\) => !x\.optional\)/);
  assert.match(wiz, /tr\("wz\.ready", \{ d: done, n: en \}\)/);
});

test("phone pages fit 390 px: the explainer list, AI blocks, the Words table, a folder path and the Reels tools", () => {
  assert.match(html, /\.ex-md \{ height: auto; min-height: 0; grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(html, /@media \(max-width: 760px\) \{ \.ks-body \.ab \{ grid-template-columns: 30px minmax\(0, 1fr\); \} \}/);
  assert.match(html, /\.wt th:last-child, \.wt td:last-child \{ display: none; \}/);
  assert.match(html, /\.sn-facts \.srcpath \{[^}]*white-space: normal; overflow-wrap: anywhere;/);
  assert.match(html, /\.cxtools \{ order: 3; flex: 1 1 100%; flex-wrap: wrap; min-width: 0; \}/);
});

test("plain words: the restart note, the wizard's greeting, and Remotion's licence in About", () => {
  const fixes = html.slice(html.indexOf("UI fixes from the 30 Nov 2026 screenshot audit"));
  assert.match(fixes, /"sys\.stale": "A newer version of the studio is ready\. Restart to use it\."/);
  assert.match(fixes, /"kenji\.hi": "Hi\. Point me at your footage and I'll make your first reels\."/);
  const remotion = [...fixes.matchAll(/"u_about\.remotionv": "(.*)",$/gm)].map((m) => m[1]);
  assert.equal(remotion.length, 2, "English and Japanese");
  for (const v of remotion) assert.ok(v.includes("https://www.remotion.dev/license"), v);
  assert.match(remotion[0], /up to 3 employees\. A company with more than 3 employees needs a/);
  assert.match(remotion[1], /従業員3人までの営利企業なら無料です。従業員が4人以上の会社/);
  assert.match(fn("openAbout"), /tr\("u_about\.remotion"\)/);
  assert.match(fn("paintWizard"), /kenji-wave\.png/, "the mascot stays");
});

test("a booked YouTube post's picture falls back to the reel's cover", () => {
  assert.match(html, /mqdefault\.jpg" data-fallback="\$\{r\.hook \? esc\(thumb\(r\.hook, 240\)\) : ""\}"[^>]*onerror="ytThumbMiss\(this\)"/);
  assert.match(fn("ytThumbMiss"), /img\.src = f/);
});

test("Posting says which posts need this computer on, and a queued post's drawer says so (BL-216)", async () => {
  const { assemblePage } = await import("../server/ui.mjs");
  const { fileURLToPath } = await import("node:url");
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));
  assert.match(html, /\$\{p30Health\(\)\}/);
  assert.match(html, /function p30Health\(\)/);
  assert.match(html, /p30_ph\.drawer/);
  assert.match(html, /"p30_ph\.here": "\{n\} posts in the next 7 days go out from this computer/);
});

test("the AI score shows no number while it does not go with views (BL-208)", async () => {
  const { assemblePage } = await import("../server/ui.mjs");
  const { fileURLToPath } = await import("node:url");
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));
  assert.match(html, /scoreTrust = r\.rankBy === "learned" \? \{ rho: r\.spearman \} : null/);
  assert.match(html, /if \(scoreTrust\) return `<span class="scorebadge muted"/);
});

test("full mode on a phone: Reels folds the Studio Monitor, Results folds By type and links Try next (BL-241)", async () => {
  const { assemblePage } = await import("../server/ui.mjs");
  const { fileURLToPath } = await import("node:url");
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));
  assert.match(html, /wait = waiting\.slice\(0, phone \? 2 : 4\)/);
  assert.match(html, /<details class="p30-fold mon-fold">/);
  assert.match(html, /<details class="p30-fold"><summary>\$\{esc\(tr\("bty\.h"\)\)\}<\/summary>/);
  assert.match(html, /class="rb-nextlink"/);
});
