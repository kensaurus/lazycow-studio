/**
 * FILE: test/ui-fixes.test.mjs
 * PURPOSE: Guards for the fixes from the 30 Nov 2026 screenshot audit (1440 px and 390 px): string checks on the
 *          assembled page (server/ui.mjs), so a later edit that brings one of the bugs back fails here.
 * USAGE: npm test
 * NOTES: The phone widths themselves were measured in a browser at 390 px; these checks pin the rules that fixed them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";
import { serverSource } from "./fixtures/server-source.mjs";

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
  const route = fn("routeTo");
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

test("phone pages fit 390 px: the explainer list, AI helpers, the Words table, a folder path and the page tabs", () => {
  assert.match(html, /\.ex-md \{ height: auto; min-height: 0; grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(html, /@media \(max-width: 760px\) \{ \.ks-body \.ab \{ grid-template-columns: 30px minmax\(0, 1fr\); \} \}/);
  assert.match(html, /@media \(max-width: 1100px\) \{ #home \.mw-heads \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(html, /\.sn-facts \.srcpath \{[^}]*white-space: normal; overflow-wrap: anywhere;/);
});

test("plain words: the restart note and Remotion's licence in About", () => {
  const fixes = html.slice(html.indexOf("UI fixes from the 30 Nov 2026 screenshot audit"));
  assert.match(fixes, /"sys\.stale": "A newer version of the studio is ready\. Restart to use it\."/);
  const remotion = [...fixes.matchAll(/"u_about\.remotionv": "(.*)",$/gm)].map((m) => m[1]);
  assert.equal(remotion.length, 2, "English and Japanese");
  for (const v of remotion) assert.ok(v.includes("https://www.remotion.dev/license"), v);
  assert.match(remotion[0], /up to 3 employees\. A company with more than 3 employees needs a/);
  assert.match(remotion[1], /従業員3人までの営利企業なら無料です。従業員が4人以上の会社/);
  assert.match(fn("openAbout"), /tr\("u_about\.remotion"\)/);
});

test("a booked YouTube post's picture falls back to the reel's cover", () => {
  assert.match(html, /mqdefault\.jpg" data-fallback="\$\{r\.hook \? esc\(thumb\(r\.hook, 240\)\) : ""\}"[^>]*data-ytthumb/);
  assert.match(html, /ytThumbMiss\(/);
  assert.match(fn("ytThumbMiss"), /img\.src = f/);
});

test("Posting says which posts need this computer on, and a queued post's drawer says so (BL-216)", async () => {
  const { assemblePage } = await import("../server/ui.mjs");
  const { fileURLToPath } = await import("node:url");
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));
  assert.match(html, /\$\{p30Health\(\)\}/);
  assert.match(html, /function p30Health\(\)/);
  assert.match(html, /p30_ph\.drawer/);
  assert.match(html, /"p30_ph\.here": "This computer sends \{n\} of these posts: keep it on/);
});

test("the AI score shows no number while it does not go with views (BL-208)", async () => {
  const { assemblePage } = await import("../server/ui.mjs");
  const { fileURLToPath } = await import("node:url");
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));
  assert.match(html, /scoreTrust = r\.trusted === false \? \{ rho: r\.spearman \} : null/);
  // a list leaves an untrusted score out; the one reel in focus shows it muted, with no number
  assert.match(html, /if \(scoreTrust\) return !full \|\| fix \? fix : `<span class="scorebadge muted"/);
});

test("Videos leads with one key for what waits, Results folds By type and links Try next (BL-241)", async () => {
  const { assemblePage } = await import("../server/ui.mjs");
  const { fileURLToPath } = await import("node:url");
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));
  assert.match(html, /class="wl-next"/, "the wall's next step: review, make, book (69-wall.js)");
  assert.match(html, /<details class="p30-fold"><summary>\$\{esc\(tr\("bty\.h"\)\)\}<\/summary>/);
  assert.match(html, /class="rb-nextlink"/);
});

test("the page's undo list is called `history`, so address changes go through window.history (2 Dec: Find in Library threw)", () => {
  assert.match(html, /\blet reel = null[^\n]*\bhistory = \[\]/, "the global undo list is still named history: if renamed, this guard can go");
  const bare = html.split("\n").filter((l) => /(^|[^.\w])history\.(replaceState|pushState|back|forward|go)\(/.test(l));
  assert.deepEqual(bare, [], "use window.history: the bare name is the editor's undo list");
});

test("a home page never draws an <aside> it means to show: .app.at-home aside is hidden (2 Dec: the footage map's side list)", () => {
  for (const name of ["footMapHtml", "reachHtml", "visitsHtml", "webHtml", "mnHtml", "plainTabHtml", "planSetHtml"]) {
    assert.ok(!fn(name).includes("<aside"), `${name} draws an <aside>`);
  }
  assert.ok(html.includes(".app.at-home aside"), "the rule moved: re-check this guard");
});

test("Ctrl K: a recently used item comes up only when it matches the words (2 Dec: \"visits\" led with Review the next reel)", () => {
  const palScore = new Function(`${fn("palScore")}
}; return palScore;`)();
  const norm = (s) => String(s).toLowerCase();
  const review = { label: "Review the next reel (20 waiting)", kw: norm("review the next reel (20 waiting) review approve") };
  const visits = { label: "Website visits and link clicks", kw: norm("website visits and link clicks results visits") };
  globalThis.norm = norm;
  try {
    assert.ok(palScore(review, ["visits"]) < 0 && palScore(visits, ["visits"]) > 0);
  } finally { delete globalThis.norm; }
  assert.match(html, /s > 0 \? s \+ \(rec\.includes\(c\.id\) \? 2 : 0\) : s/, "the recent lift is added only to an item that matches");
});

test("going to a section follows it while what is above it loads, unless the person scrolls (2 Dec: Ctrl K visits)", () => {
  const f = fn("flashAnchor");
  assert.match(f, /for \(const ms of \[400, 1000, 1800, 3000\]\)/, "re-checks the section's place after loading");
  assert.match(f, /"wheel", "keydown", "touchmove", "pointerdown"/, "the person's own scrolling wins");
  assert.match(f, /offsetHeight > innerHeight \* 0\.7 \? "start" : "center"/, "a tall section shows its heading");
});

test("Posting's checks start folded and stay as the person last left them; a jump link's opening is not remembered (BL-259)", () => {
  const f = fn("p30Fold");
  assert.match(f, /localStorage\.getItem\(P30_OPEN\) === "1"/);
  assert.doesNotMatch(f, /phone \? "" : "open"/, "a desktop no longer opens it by default");
  assert.match(html, /if \(e\.target\.dataset\.jump\) \{ delete e\.target\.dataset\.jump; sessionStorage\.setItem\(P30_OPEN, "1"\); return; \}/,
    "a jump opens it for this tab only, so a redraw keeps it open");
  assert.match(f, /sessionStorage\.getItem\(P30_OPEN\) === "1"/);
});

test("a Needs-you See Posting link opens the checks fold and scrolls to it (2 Dec: it did nothing on Posting itself)", () => {
  assert.match(html, /closest\?\.\('\[data-wnjump\], a\.wn-fix\[href="#\/posting"\]'\)/);
  assert.match(html, /folds\[0\]\?\.scrollIntoView/);
});

test("a version being switched shows its progress, not the buttons again, after the page reloads (2 Dec: a second press got 409)", () => {
  assert.match(html, /v\.switching\?\.\[x\.slug\] \? `<p class="meta" role="status">/);
  assert.match(html, /Object\.keys\(verView\.switching \|\| \{\}\)\.length\) verTimer = setTimeout/, "the page keeps checking until it is live");
  const server = serverSource();
  assert.match(server, /key\.startsWith\("ver-"\) && j\.status === "running"\) switching\[key\.slice\(4\)\]/);
});

test("opening a reel that was never made says so instead of 'still being made: queued' (2 Dec: carstay-1129-4)", () => {
  const f = fn("openReel");
  assert.match(f, /const making = \["queued", "running"\]\.includes\(r\.job\?\.status\)/);
  assert.match(f, /tr\("card\.draft"\)/);
  assert.match(html, /data-render="\$\{esc\(r\.slug\)\}" data-kind="make">[^]*?data-remake="\$\{esc\(r\.theme\)\}"/, "a draft's card offers a new version too");
});

test("Review offers a re-cut when captions sit over the wrong picture, for a reel not booked yet (2 Dec)", () => {
  const f = fn("rvPlanHtml");
  assert.match(f, /p\.id === "picture" && p\.verdict === "fix"/);
  assert.match(f, /data-rvrecut="\$\{esc\(slug\)\}"/);
  assert.match(f, /p\.recut !== "none"/, "no button once a re-cut found nothing better");
  assert.match(html, /j\.slug === "versions" && j\.status !== "running" && typeof rvPlan !== "undefined"/, "Review asks again when a re-cut run ends");
  assert.match(html, /post\("\/api\/versions\/recut", \{ slug: b\.dataset\.rvrecut \}\)/);
});

test("a reel marked Don't post does not wait for review (2 Dec: nightsound-1129-walk-3)", () => {
  // Run, not read: 29 Dec 2026 a marked reel with a booking ahead does wait (the studio sends only approved ones).
  const line = (rx) => { const m = rx.exec(html); assert.ok(m, String(rx)); return m[0]; };
  const waits = (posts) => new Function("overview", "postsOf", "busyJob", ["GOING", "stillToGo", "isShelved", "waitsForReview", "needsReview"]
    .map((n) => line(new RegExp(`^const ${n} = [^;]*;$`, "m"))).join("\n") + "\nreturn needsReview().map((r) => r.slug);")(
    { reels: [{ slug: "a", rendered: true, status: "rendered" }] }, () => posts, () => false);
  const mark = { status: "skipped", network: "all" }, post = (status, days) => ({ status, network: "youtube", at: new Date(Date.now() + days * 864e5).toISOString() });
  assert.deepEqual(waits([]), ["a"]);
  for (const gone of [[], [post("scheduled", -1)], [post("dropped", 2)]]) assert.deepEqual(waits([mark, ...gone]), []);
  assert.deepEqual(waits([mark, post("scheduled", 2)]), ["a"]);
});

test("a draft can be put aside with Don't post, so a failed make you do not want stops waiting (2 Dec: carstay-1129-4)", () => {
  const line = html.split("\n").find((l) => l.includes('${s === "draft" ? `<div class="card-acts">'));
  assert.ok(line, "the draft actions row");
  assert.match(line, /data-skip="\$\{r\.slug\}"/);
});

test("Versions sends an explainer with a wrong-picture caption to its editor, not to a re-cut (2 Dec: ex-onsen-heights)", () => {
  assert.match(html, /k\.status === "explainer"/);
  assert.match(html, /tr\("ver\.explainer", \{ list: ex\.map\(\(k\) => `<a href="#\/explainer\/\$\{esc\(k\.slug\)\}">/);
  // Shown where it is seen (not folded with the reels that stay as they are), and "as good as the studio can make it" is not said over it.
  assert.match(html, /<\/div>\s*\$\{exFix\}\$\{kept \? `<details/);
  assert.match(html, /cards \|\| \(exFix && !busy && !v\.open\.length \? "" :/);
  assert.match(html, /"ver\.explainer": "The AI review found a caption over the wrong picture in these explainers/);
});

test("16 Dec: photo posts can be stopped, the footage count says what it counts, and a starting studio opens simple", () => {
  const prog = fn("phProgress"), count = fn("footCount"), apply = fn("uiApply");
  assert.match(prog, /j\.cancellable \? `<button[^`]*data-cancel="\$\{esc\(j\.slug\)\}" data-ask="ph\.stopask"/);
  assert.match(html, /data-phmake \$\{busy \? `disabled title="\$\{esc\(tr\("ph\.busytip"\)\)\}"`/, "the greyed Make button says why");
  assert.match(count, /foot\.q \|\| foot\.f !== "all"/, "only the whole library is compared with the map");
  assert.match(count, /title="\$\{esc\(tr\("f\.countheretip"/, "said on hover beside the short number");
  assert.match(apply, /if \(v\.undecided\) setTimeout\(uiLoad, 3000\)/, "BL-151: asked again once the studio has started");
  assert.match(serverSource(), /level: level \|\| "simple"/, "BL-151: simple meanwhile, never full and back");
  assert.match(html, /for \(const m of res\.made\) autoThemes\?\.delete\(m\.theme\)/, "BL-152: queued themes are unticked");
  assert.match(fn("tryRow"), /\^exploring/, "BL-264: a choice with no proof says it is a test, beside ones that worked");
});

test("on a phone Review's Approve and Reject stay on the screen while the reel scrolls (BL-150)", () => {
  // Measured 16 Dec 2026: at 390 x 844 Approve was 1,669 px down, two screens below the reel.
  const phone = html.slice(html.indexOf("/* Review: the queue is one row of reels to swipe"));
  const bar = /\.rv-md \.rvfocus \.rvacts \{([^}]*)\}/.exec(phone.slice(0, 2000))?.[1] || "";
  assert.match(bar, /position: sticky; bottom: 0/);
  assert.match(bar, /background: var\(--panel\)/, "the reel would show through the bar");
  assert.match(bar, /max-height: \d+vh; overflow-y: auto/, "an open Reject form must not cover the whole screen");
});

test("an opened Reject form comes onto the screen: the card scrolls on a phone, the form itself on wider screens", () => {
  // Review, 17 Dec 2026: at 768 x 1024 and on a phone held sideways the card scrolled and the form went off the screen.
  const run = (position, barBottom) => {
    const did = [];
    const form = { scrollIntoView: (o) => did.push(`form ${o?.block}`) }, card = { scrollIntoView: () => did.push("card") };
    const bar = { querySelector: () => form, closest: () => card, getBoundingClientRect: () => ({ bottom: barBottom }) };
    const document = { querySelector: (q) => (q === ".rvacts" ? bar : { focus: (o) => did.push(`focus ${o.preventScroll}`) }) };
    new Function("document", "$", "getComputedStyle", `${fn("tdRejShow")}\n}\ntdRejShow();`)(
      document, () => ({ getBoundingClientRect: () => ({ bottom: 800 }) }), () => ({ position }));
    return did;
  };
  assert.deepEqual(run("sticky", 1200), ["card", "focus true"]);
  assert.deepEqual(run("sticky", 790), ["focus true"]);
  assert.deepEqual(run("static", 1200), ["form nearest", "focus true"]);
});

test("Comments sends a Google account with several listings to the listing picker, not to another sign-in", () => {
  const line = html.split("\n").find((l) => l.includes('st.need === "pick"')) || "";
  assert.match(line, /fix\("#\/results\/where", "rc_x\.gbp\.pick", 'data-rcseg="gbp"'\)/);
});

test("an AI review's fixes are read as sentences and shown beside its mismatches, in the editor and under an app video (BL-076)", () => {
  const line = html.match(/const aiFixes = [^\n]+/)[0], advice = html.match(/const pvAdvice = [^\n]+/)[0];
  const tr = (k, p) => (k === "c_is.aimm" ? `AI review: "${p.l}" is over a picture of ${p.s}` : k);
  const pvAdvice = new Function("tr", `${line}\n${advice}\nreturn pvAdvice;`)(tr);
  const review = { mismatches: [{ line: "Stars", shows: "a daytime tent" }], fixes: [{ action: "swap", detail: "swap shot 2 for a night clip" }, "shorter", { action: "" }] };
  assert.deepEqual(pvAdvice(review), ['"Stars" is over a picture of a daytime tent', "swap shot 2 for a night clip", "shorter"]);
  assert.deepEqual(pvAdvice({}), []);

  const out = new Function("tr", "ai", `${line}
    const edit = { slug: "x", shots: [{ sec: 2, file: "a" }, { sec: 3, file: "b" }], beats: [] }, reel = {}, overview = { reels: [] }, cIss = { ai };
    const cAiLoad = () => {}, starts = () => [0, 2], total = () => 5, rules = () => [], lookChecks = () => [], planIssues = () => [], shotAt = () => 0;
    ${fn("edIssues")}\n}\nreturn edIssues();`)((k, p) => (k === "c_is.aifix" ? p.f : k), review);
  assert.deepEqual(out.filter((x) => x.text !== "c_is.aimm").map((x) => [x.text, x.t, x.shot]), [["shorter", [0, 5], undefined], ["swap shot 2 for a night clip", [2, 5], 1]], "on the shot it names, else over the whole reel");
});

test("Post never says that every booked post has its way out over an old video or a network that is not connected", () => {
  const run = (staleView, ready, postsLog = []) => new Function("postsLoaded", "postsLog", "handingOver", "staleView", "autoView", "NET_NAME", "tr", "esc", "ico", "whenText", "woByHand", `${fn("p30Health")}\n}\nreturn p30Health();`)(
    true, postsLog, () => false, staleView, { ready }, { bluesky: "Bluesky" }, (k, p) => `${k}${p?.n ? ` ${p.n}` : ""}`, String, () => "", String, () => false);
  const mine = [{ status: "queued", network: "bluesky", at: new Date(Date.now() + 864e5).toISOString() }];
  assert.match(run({ total: 0 }, {}), /p30_ph\.ok/);
  assert.match(run({ total: 1 }, {}), /warn.*p30_ph\.old1.*#\/accounts/);
  assert.match(run(null, { bluesky: false }, mine), /p30_ph\.away Bluesky/);
  assert.doesNotMatch(run(null, { bluesky: true }, mine), /away|warn/);
});
test("the work lists name a round of new reels in words, never by its internal name", () => {
  const app = readFileSync(new URL("../server/ui/js/86-history.js", import.meta.url), "utf8").match(/^const hxApp = .*$/m)[0];
  for (const name of ["boardName", "jobName"]) {
    const say = new Function("tr", "wsLabel", "reelName", "NET_NAME", "hxKit", `${app}
${fn(name)}\n}\nreturn ${name};`)((k) => k, String, String, {}, (n) => (n === "my-app" ? { app: "My App" } : undefined));
    assert.equal(say(name === "boardName" ? { slug: "make-my9tv8p1" } : "make-my9tv8p1"), "job.make");
    if (name === "jobName") assert.deepEqual([say("pv-my-app--social-9x16--ask"), say("pv-other-app--play-promo")], ["My App", "other app"], "an app's video has the app's name");
  }
});

test("the Videos page does not count bookings before the list of posts is in", () => {
  const src = readFileSync(new URL("../server/ui/js/69-wall.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const known = src.match(/^const WL_KNOWN = .*$/m)[0], stages = src.match(/^const WL_STAGES = .*$/m)[0];
  const fn = src.slice(src.indexOf("function wlTabsHtml() {"), src.indexOf("\n}", src.indexOf("function wlTabsHtml() {")) + 2);
  const draw = (loaded) => new Function("postsLoaded", `const WL = { found: [1, 2], pool: [1, 2] }, wlKeep = (r, k) => k !== "scheduled", homeFilter = "all", esc = String, tr = (k) => k;
    ${stages}\n${known}\n${fn}\nreturn wlTabsHtml();`)(loaded);
  const n = (html, k) => html.match(new RegExp(`data-wlstage="${k}">[^<]*<span class="n">([^<]*)<`))[1];
  assert.deepEqual(["all", "review", "ready", "scheduled", "posted"].map((k) => n(draw(false), k)), ["2", "2", "…", "…", "…"]);
  assert.deepEqual(["all", "ready", "scheduled"].map((k) => n(draw(true), k)), ["2", "2", "0"]);
});
