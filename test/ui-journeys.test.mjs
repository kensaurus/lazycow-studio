/**
 * FILE: test/ui-journeys.test.mjs
 * PURPOSE: Guards for the bugs found walking every user journey of the page (server/editor.html) by hand:
 *   a click whose server error is never shown (the "dead button"), and lists of the same steps kept twice.
 * USAGE: npm test
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const start = html.indexOf("<script>");
const script = html.slice(start, html.lastIndexOf("</script>"));
const lines = script.split("\n");
const base = html.slice(0, start).split("\n").length;  // file line of the script's first line
const asyncFns = new Set([...script.matchAll(/async function ([A-Za-z0-9_]+)\(/g)].map((m) => m[1]));

/* Each event handler: `document.addEventListener("click"|..., async (e) => { ... });` and `$("#x").onclick = async () => { ... };`
   (at any indent; the handler ends at the closing line with the same indent). */
function handlers() {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(document\.addEventListener\("(click|change|submit|input|keydown)", async|\$\("#[\w-]+"\)\.on(click|change|submit) = async)/.exec(lines[i]);
    if (!m) continue;
    const end = new RegExp(`^${m[1]}\\}(, true)?\\);|^${m[1]}\\};`);
    let j = i; while (j < lines.length && !end.test(lines[j])) j++;
    out.push({ at: base + i, body: lines.slice(i + 1, j) });
  }
  return out;
}
/* Per character: is a `try {` open there? Template `${}` and "{n}" are balanced, so a plain brace count is enough for
   this file's one-statement-per-line style. */
function tryMask(body) {
  let depth = 0; const tries = [];
  return body.map((line) => {
    const on = [];
    for (let k = 0; k < line.length; k++) {
      if (line.startsWith("try {", k)) { tries.push(depth); depth++; for (let q = 0; q < 5; q++) on.push(true); k += 4; continue; }
      if (line[k] === "{") depth++;
      else if (line[k] === "}") { depth--; if (tries.length && depth === tries[tries.length - 1]) tries.pop(); }
      on.push(tries.length > 0);
    }
    return on;
  });
}
const scan = (pick) => {
  const bad = [];
  for (const { at, body } of handlers()) {
    const mask = tryMask(body);
    body.forEach((line, k) => { const why = pick(line, mask[k]); if (why) bad.push(`${at + k + 1}: ${why}: ${line.trim().slice(0, 110)}`); });
  }
  return bad;
};

test("no handler returns an async call from inside try without await (its error would never be shown)", () => {
  assert.deepEqual(scan((line, on) => {
    const m = [...line.matchAll(/return (?!await )([A-Za-z0-9_]+)\(/g)].find((x) => on[x.index] && (asyncFns.has(x[1]) || x[1] === "post" || x[1] === "api"));
    return m ? m[1] : "";
  }), []);
});

test("every server call a click, change or submit makes is inside try, so a refusal is shown", () => {
  // .catch(...) on the same call handles it too
  assert.deepEqual(scan((line, on) => [...line.matchAll(/await (post|api)\(/g)].some((x) => !on[x.index]) && !/\.catch\(/.test(line) ? "unguarded call" : ""), []);
});

/* An async helper that asks the server to do something (POST) and catches nothing: a handler must call it inside try (or the helper must catch). */
const unguarded = new Set([...asyncFns].filter((name) => {
  const i = lines.findIndex((l) => l.startsWith(`async function ${name}(`));
  let j = i; while (j < lines.length && !/^}/.test(lines[j])) j++;
  const body = lines.slice(i, j + 1).join("\n");
  return /await post\(/.test(body) && !/try \{|\.catch\(/.test(body);
}));

test("no handler calls an async helper that catches nothing outside try", () => {
  assert.deepEqual(scan((line, on) => {
    const m = [...line.matchAll(/\b([A-Za-z0-9_]+)\(/g)].find((x) => !on[x.index] && unguarded.has(x[1]));
    return m ? m[1] : "";
  }), []);
});

test("one setup list: Home's cards and the number beside Settings are cut from startSteps; Reels has no second card", () => {
  assert.ok(!script.includes("function setupCard()"), "the Reels page's own checklist is gone (BL-115: Home owns it)");
  const body = (name) => { const at = script.indexOf(`function ${name}(`); assert.ok(at > 0, name); return script.slice(at, script.indexOf("\n}", at) + 2); };
  assert.match(body("essentialSteps"), /startSteps\(\)\.filter\(\(s\) => !s\.optional\)/, "the essentials are cut from the one list");
  assert.match(body("homeSteps"), /return essentialSteps\(\)/, "Home's cards are the essentials");
  assert.match(body("paintStartChip"), /setupSteps\(\)/, "the number beside Settings");
  assert.equal((body("startSteps").match(/set: true/g) || []).length, 4, "the project's name and time zone, videos in, and a place to post them; a channel of long videos has its own");
  const steps = body("startSteps");
  assert.doesNotMatch(script.replace(steps, ""), /ok: [^,]*postsLog\.some|ok: [^,]*connected\) \|\|/, "no second copy of a step's test outside startSteps");
  for (const id of ["network", "footage", "reel", "book", "vlogs", "ytvlog"]) {
    assert.ok(steps.includes(`id: "${id}"`), id);
  }
  // What the cards and the palette show: tr(step.key).
  const keys = [...steps.matchAll(/\bkey: "([\w.]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length >= 9, "every step names its label");
  for (const x of new Set(keys)) assert.equal(html.split(`"${x}":`).length, 3, `${x} has an English and a Japanese label`);
});

test("setting up is a place of its own: no wizard; an empty studio opens on Today, the one page with the box (27 Dec 2026)", () => {
  assert.doesNotMatch(html, /openWizard|id="startBtn"|id="wz"/);
  assert.doesNotMatch(script, /location\.replace\("#\/setup"\)/, "nobody is sent to Settings");
  assert.match(script, /const ctAdd = \(\) => \(overviewLoaded && footNone\(\) && !suMade\(\) \? "#\/home" : "#\/footage\/sources"\);/, "the empty pages lead to that one box");
  assert.doesNotMatch(script.slice(script.indexOf("function renderSetup("), script.indexOf("\n}", script.indexOf("function renderSetup("))), /addDropHtml/, "Settings has no second one");
  const say = script.slice(script.indexOf("function suSay("), script.indexOf("function renderSetup("));
  assert.ok(say.indexOf('tr("su.ready")') < say.indexOf('"su.todo"'), "the first video comes before any sign-in");
  assert.match(say, /tr\(suNamed\(\) \? "su\.todo" : "su\.next"\)/, "'One thing left' only when one is: with no name yet the gear says 2");
});

test("the old addresses of Mentions and Reply on Bluesky open them where they stand now, beside the comments", () => {
  assert.match(script, /location\.replace\("#\/comments\/" \+ \(moved\[1\] === "bluesky" \? "find" : "mentions"\)\)/);
  assert.match(script, /const CM_TABS = \["comments", "mentions", "find"\];/);
});

test("the header's project chip always shows the project name, Main included", () => {
  const at = script.indexOf("function paintWsChip()");
  assert.match(script.slice(at, script.indexOf("\n}", at)), /nm\.hidden = false/);
});

test("footage tags follow the page's language: no chip prints tagsJa directly", () => {
  assert.doesNotMatch(script, /\(i\.tagsJa \|\| \[\]\)\.includes|\(it\.tagsJa \|\| \[\]\)\.map|it\.tagsJa\.slice|for \(const t of i\.tagsJa|\(i\.tagsJa \|\| \[\]\)\[0\]/);
  assert.match(script, /const footTags = \(i\) => i\.tags \? i\.tags\.map\(\(k, n\) => \[k, lang === "ja"/);
});

test("Esc closes the footage viewer and the folder picker, which are real dialogs", () => {
  assert.match(script, /if \(foot\.open != null\) \{ foot\.open = null; renderHome\(true\); \}/);
  assert.match(html, /<div class="lightbox" data-fclose="1"><div class="lb-card mw-clip" role="dialog" aria-modal="true"/);
  assert.match(html, /<div class="lightbox picker" data-pclose="1"><div class="lb-card pk" role="dialog" aria-modal="true"/);
});

test("Being made with nothing running shows no empty placeholder boxes (they read as loading that never ends)", () => {
  assert.doesNotMatch(html, /ghostq/);
});

test("a tooltip never shows for a button a live re-render removed (it stuck over the project chip and took its clicks)", () => {
  const at = script.indexOf("function tipShow(el)");
  assert.match(script.slice(at, script.indexOf("\n}", at)), /if \(!el\.isConnected\) return;/);
});

test("a waiting project switch follows the project the studio runs, not a downtime it may never see", () => {
  const at = script.indexOf("function waitForSwitch()");
  const body = script.slice(at, script.indexOf("\n}", at));
  assert.match(body, /api\("\/api\/workspaces"\)/);
  assert.match(body, /v\.running !== from/);
  assert.match(script, /if \(wsView\.active !== wsView\.running\) \{ toast\(.*ws\.toolate/);
});

test("phones: one header row with the project's name, tab rows show a fade when there is more, state chips wrap cleanly", () => {
  const phone = html.slice(html.indexOf("/* Phones: the header's first row holds every control"), html.indexOf("/* ==== Monokai accents"));
  // The width is the last rule's (css/21-room.css): the first one was always overridden, and went on 30 Dec 2026.
  assert.match(phone, /\.app\.at-home \.wschip \.wsname \{ display: inline-block; \}/);
  assert.match(html, /@media \(max-width: 760px\) \{ [^@]*\.app\.at-home \.wschip \.wsname \{ max-width: clamp\(52px, calc\(100vw - 326px\), 140px\); \}/);
  // The name is never hidden or cut to a few letters: phones give it the room Help and the search prompt took (Help is in
  // Search) and let it wrap at its spaces; no rule anywhere hides it (12 Nov: "● >" with no name at 768 px).
  const last = html.slice(html.lastIndexOf("/* Phones, last so they win"), html.indexOf("</style>"));
  // 30 Nov 2026: Help (?) came back to the first row (it leads to About); the name gives it 34 px and still wraps.
  assert.match(last, /header \.wschip \{ max-width: calc\(100vw - 224px\); \}/);
  assert.match(last, /\.app \.wschip \.wsname, \.app\.at-home \.wschip \.wsname \{ display: -webkit-box; -webkit-line-clamp: 2;/);
  assert.doesNotMatch(html, /\.wschip \.wsname[^{}]*\{ display: none; \}/);
  assert.doesNotMatch(html, /\.wsname, [^{}]*\{ display: none; \}/);
  assert.match(phone, /header #syncBtn \{ display: none; \}/);
  assert.match(phone, /header #lang \.lfull \{ display: none; \} header #lang \.lshort \{ display: inline; \}/);
  assert.match(phone, /\.seg \.flow-sep, \.seg \.seg-gap \{ display: none; \}/);
  assert.match(script, /const FADE_ROWS = "\.topnav, \.subtabs, \.posttabs";/);
  assert.match(html, /:is\(header \.topnav, \.subtabs, \.posttabs\)\.more-r \{ mask-image/);
  // The counts come after the tabs and make them wider: the open tab is brought back into view then (1 Jan 2027).
  assert.match(script, /if \(wider\) \{ tabsInView\(\); navFades\(\); \}/);
});

test("a swapped-out booking is history: never counted as sent or listed twice (Post › Sent, Results)", () => {
  // The owner's posting log had 137 rows "replaced by a new render"; they took their replacement's state, so Sent said 36
  // (21 real) and Learn › Out and booked said 65 booked on YouTube (29 real).
  const pick = (re) => { const m = script.match(re); assert.ok(m, `not found: ${re}`); return m[0]; };
  const src = [pick(/const isHistory = [^\n]+\n/), pick(/function recentPosts\(limit = 10\) \{[\s\S]*?\n\}\n/)].join("\n");
  const postsLog = [
    { slug: "a", network: "youtube", status: "replaced", at: "2026-11-12T19:00+09:00" },
    { slug: "a", network: "youtube", status: "posted", at: "2026-11-12T19:00+09:00" },
    { slug: "b", network: "facebook", status: "failed", at: "2026-11-11T19:00+09:00" },
    { slug: "b", network: "facebook", status: "posted", at: "2026-11-11T19:05+09:00" },
  ];
  const postState = (slug) => ({ youtube: { status: "posted" }, facebook: { status: "posted" } });
  const recentPosts = new Function("postsLog", "postState", `${src}; return recentPosts;`)(postsLog, postState);
  assert.deepEqual(recentPosts(Infinity).map((p) => `${p.slug}/${p.network}/${p.status}`), ["a/youtube/posted", "b/facebook/posted"]);
  assert.match(script, /for \(const x of out\) \{\n\s+if \(isHistory\(x\)\) continue;/, "Learn › Out and booked skips history rows");
});

test("a project already open in its own studio opens there at once, not by a switch that waits (owner, 13 Nov)", () => {
  const server = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8");
  assert.match(server, /pinned: PINNED,\s+\/\/ a studio started for one project/, "a pinned studio says which project it holds");
  assert.match(server, /elsewhere: \{ \.\.\.otherStudios \}/, "the main studio lists projects open in other studios");
  assert.match(script, /there \? `<a class="wsmain" href="\$\{escUrl\(there\)\}" target="_blank"/, "its row opens that studio");
  assert.match(script, /p\.busy \? tr\("ws\.now", \{ v: /, "a waiting switch says what it waits for");
});

test("the number beside Settings waits for the accounts and posts before it calls a studio unfinished", () => {
  // 15 Dec 2026: judged before they arrived, a finished studio read "2/4" in every new browser.
  const at = script.indexOf("function paintStartChip("), body = script.slice(at, at + 900);
  const gate = body.indexOf("!startKnown"), counts = body.indexOf("b.hidden = !left");
  assert.ok(at > 0 && gate > 0 && counts > gate, "the facts are asked for before the chip counts");
  assert.match(script.slice(script.indexOf("async function askStartFacts(")), /api\("\/api\/connections"\), api\("\/api\/youtube"\), api\("\/api\/posts"\)/);
});

test("Home's Next posts leaves out what already went out today", () => {
  // It asked for the state "posted", a word lnState never gives, so every post sent today stayed listed as next.
  const states = script.match(/const lnState = \(p\) => \(([^;]+);/)[1];
  const at = script.indexOf("function renderHomePage("), line = script.slice(at).match(/outs = laneData\(\[today\]\)\.items\.filter\(([^;]+);/)[1];
  for (const word of line.match(/"(\w+)"/g)) assert.ok(states.includes(word), `${word} is a state lnState gives`);
  assert.match(line, /"out"/);
});

test("a photo post linked like a reel opens its set on Photo posts", () => {
  const at = script.indexOf("function routeTo()"), body = script.slice(at, at + 700);
  assert.match(body, /PHOTO_SET_RX\.test\(m\[1\]\)\) \{ phSel = m\[1\]; location\.replace\("#\/photos"\); return; \}/);
  const rx = new RegExp(script.match(/const PHOTO_SET_RX = \/(.+)\/;/)[1]);
  assert.ok(rx.test("1129-121452-09-polaroid-night") && !rx.test("day-1129-take") && !rx.test("ex-three-ways"));
});

test("the Review page lists the reels its count says, and neither counts a shelved one", () => {
  // 15 Dec 2026: "To review 0" stood over "1 waiting": the list had its own rule and offered a reel marked Don't post.
  assert.match(script, /function reviewList\(\) \{ return needsReview\(\); \}/);
  assert.match(script, /const waitsForReview = [^\n]*!r\.wordsPending && !r\.picturesPending && !shelved;/);
  assert.match(script, /const known = overviewLoaded && \(one \|\| postsLogIn \|\| postsFailed\);/, "what is shelved comes with the posting log");
  assert.match(script.slice(script.indexOf("async function loadPosting(")).slice(0, 2500), /paintReelCount\(\); setTitle\(\);/, "the number beside Reels follows the posting log");
});

test("Today names each job that stopped, with how often and why, and drops one that worked on its last try", () => {
  // 15 Dec 2026: "22 jobs failed" beside 1 listed. One line per job, the reason in plain words, what worked since left out.
  const at = script.indexOf("function nightHtml("), src = script.slice(at, script.indexOf("\n}\n", at) + 2);
  const job = (slug, status, min, last = "") => ({ slug, kind: "build", status, last, endedAt: Date.now() - min * 60e3 });
  const run = (jobs, max) => new Function("jobsSince", "nightSince", "postsLog", "isLive", "NET_NAME", "tr", "esc", "ico", "boardName", "jobWhy", "reelName", "todayLog", `${src}\nreturn nightHtml(${max ?? ""});`)(
    () => jobs, () => Date.now() - 864e5, [], () => false, {}, (k, v) => `${k}${v ? " " + Object.values(v).join(" ") : ""}`, String, () => "", (j) => j.slug, (j) => j.last, (s) => s, {});
  const html = run([job("a", "error", 5, "no room on the disk"), job("a", "error", 9), job("b", "done", 3), job("b", "error", 20, "old"), job("c", "error", 30, "signed out")]);
  assert.match(html, /<b>2×<\/b><span>td\.failed a no room on the disk<\/span>/);
  assert.match(html, /<b>!<\/b><span>td\.failed c signed out<\/span>/);
  assert.doesNotMatch(html, /td\.failed b/, "b worked after it failed");
  assert.match(run([1, 2, 3, 4, 5, 6].map((n) => job("j" + n, "error", n, "x")), 4), /<b>\+2<\/b><span>t43_morefailed/, "the rest are counted, not dropped");
});

test("a p value is never written as p = 0", () => {
  const src = script.match(/function pText\(p\) \{[^\n]+/)[0], pText = new Function(`${src}; return pText;`)();
  assert.deepEqual([pText(0), pText(0.0004), pText(0.012), pText(null)], ["< 0.001", "< 0.001", "= 0.012", "–"]);
});

test("what worked reads in Japanese on a Japanese page, from the same numbers", () => {
  const src = script.slice(script.indexOf("const DAY_JA = "), script.indexOf("function findHead("));
  const ja = Object.fromEntries([...script.matchAll(/"?(p43_[\w.]+)"?: "([^"]*)"/g)].map((m) => [m[1], m[2]]));  // ja comes second, so it wins
  const tr = (k, v = {}) => (ja[k] || k).replace(/\{(\w+)\}/g, (_, x) => v[x]);
  const make = (lang) => new Function("lang", "I18N", "tr", "nameOf", "rbLen", `${src}; return { findLabel, findSentence };`)(lang, { ja }, tr, (_, x) => x, (x) => x);
  const e = { feature: "weekday", level: "Saturday", label: "posting on Saturday", mult: 1.24, posts: 11, pBetter: 0.8, sentence: "posting on Saturday: about 1.2x" };
  assert.equal(make("ja").findLabel(e), "土曜の投稿");
  assert.equal(make("ja").findSentence(e), "ふつうの投稿の約1.2倍（11件、たぶん効いている、まだ不確か）");
  assert.equal(make("en").findSentence(e), e.sentence);
});

test("every settings section is one press away: General's in its list, the AI ones on the AI bar, none folded", () => {
  const read = (f) => readFileSync(new URL(`../server/ui/js/${f}`, import.meta.url), "utf8");
  const secs = [...read("11-settings-accounts.js").match(/const KEYS_SECS = \[[\s\S]*?\]\];/)[0].matchAll(/\["(\w+)", "[\w-]+", "[\w.]+", "(\w+)"\]/g)];
  const of = (g) => secs.filter((s) => s[2] === g).map((s) => s[1]);
  assert.equal(secs.length, 13);
  assert.deepEqual(of("ai").sort(), JSON.parse(read("51-journey.js").match(/const AI_SECS = (\[[^\]]+\])/)[1]).sort());
  assert.deepEqual(of("agent"), ["connect"]); assert.equal(of("everyday").length, 7);
  assert.doesNotMatch(read("11-settings-accounts.js"), /ks-adv/);
});

/* 25 Dec 2026, booking a reel by hand as a person would: a click on an empty slot of the week led nowhere. */
const fn = (name) => { const at = script.indexOf(`function ${name}(`); assert.ok(at > 0, name); return script.slice(at, script.indexOf("\n}", at) + 2); };
test("an empty slot asks for a reel, and the reel clicked is proposed for that slot", () => {
  const LANES = { pick: null, slot: null, pending: null, sent: [], m: {}, cur: {} }, said = [], sentTo = (net) => LANES.sent.filter((x) => x.net === net);
  const env = { LANES, sentTo, postsLog: [], holdsSlot: () => true, dayOf: (d) => d, renderHome() {}, lnRead: (m, t) => said.push(t), tr: (k) => k, postDayLabel: (d) => d, NET_NAME: {}, matchMedia: () => ({ matches: false }), openDrawer: (...a) => said.push(a), requestAnimationFrame() {}, toast() {}, ico: () => "", esc: (x) => x,
    wallOf: () => "2027-01-01T09:00", netsInUse: () => ["youtube", "x"], planReady: (n) => n !== "x", planBooks: () => true, BOOK_AHEAD: { youtube: 60 }, lnSlotAt: (n, d) => `${d}T19:00`, lnWhyNot: () => "" };
  const make = new Function(...Object.keys(env), `${fn("lnOpen")}\n${fn("lnSlotShut")}\n${fn("lnPropose")}\nreturn { lnOpen, lnPropose };`)(...Object.values(env));
  make.lnOpen({ m: {}, net: "youtube", day: "2027-01-08" });
  assert.deepEqual(LANES.slot, { net: "youtube", day: "2027-01-08" });
  make.lnPropose("snow-1", LANES.slot.net, LANES.slot.day);
  assert.deepEqual([LANES.pending, LANES.slot], [{ slug: "snow-1", net: "youtube", day: "2027-01-08", at: "2027-01-08T19:00" }, null]);
  for (const [net, day] of [["x", "2027-01-08"], ["youtube", "2026-12-31"], ["youtube", "2027-06-01"]]) { make.lnOpen({ m: {}, net, day }); assert.equal(LANES.slot, null); assert.equal(said.at(-1), { x: "ln.w.connect", "2026-12-31": "ln.w.past", "2027-06-01": "ln.w.ahead" }[net === "x" ? net : day], "and it says why"); }
  make.lnOpen({ m: {}, net: "youtube", day: "2027-01-08", p: { slug: "a", row: "youtube" } });
  assert.deepEqual(said.at(-1), ["a", "youtube"], "a post there opens it");
  LANES.sent.push({ net: "youtube", day: "2027-01-08" }); make.lnOpen({ m: {}, net: "youtube", day: "2027-01-08" });
  assert.equal(LANES.slot, null, "a reel is on its way there");
});
test("a slot stays taken while its booking runs, and a second question survives the first booking", async () => {
  const LANES = { pending: { slug: "a", net: "youtube", day: "2027-01-08", at: "2027-01-08T19:00:00+09:00" }, sent: [] }, log = [], ends = [];
  const lines = ["const chromeBooks = ", "const sentTo = ", "const jobOf = ", "function takenTimes("].map((s) => { const i = script.indexOf(s); assert.ok(i > 0, s); return script.slice(i, script.indexOf("\n", i)); });
  const env = { LANES, postsLog: log, holdsSlot: (p) => p.status !== "failed", CHROME_NETS: { gbp: 1 }, chanOf: () => ({ chrome: true }), NET_NAME: {}, renderHome() {}, toast() {}, ico: () => "", esc: (x) => x, tr: (k) => k, reelName: (s) => s, loadPosting: async () => {}, post: () => new Promise((ok, no) => ends.push({ ok, no })) };
  const m = new Function(...Object.keys(env), `${lines.join("\n")}\nasync ${fn("lnBook")}\nreturn { lnBook, takenTimes, jobOf };`)(...Object.values(env));
  const first = m.lnBook();
  assert.deepEqual(m.takenTimes("youtube"), [Date.parse("2027-01-08T19:00:00+09:00")]);
  assert.deepEqual([m.takenTimes("facebook"), m.jobOf({ slug: "a", net: "youtube" }), m.jobOf({ slug: "a", net: "gbp" }), m.jobOf({ slug: "a", net: "facebook" })], [[], "a", "helper-a-gbp", "post-a-facebook"]);
  const second = LANES.pending = { slug: "b", net: "youtube", day: "2027-01-09", at: "2027-01-09T19:00:00+09:00" };
  ends[0].ok(); await first;
  assert.equal(LANES.pending, second);
  log.push({ network: "youtube", slug: "a", status: "scheduled", at: "2027-01-08T19:00:00+09:00" });
  assert.equal(m.takenTimes("youtube").length, 1, "its row is there: counted once");
  const again = m.lnBook(); ends[1].no(new Error("busy")); await again;
  assert.deepEqual([m.takenTimes("youtube").length, LANES.pending], [1, second], "refused: free again, and the question is still there");
});
test("a press on the week is not redrawn away before its click", () => {
  assert.match(script, /LANES\.mouse = !!svg;/);
  assert.match(script, /if \(!svg \|\| LANES\.mouse\) return;/);
});

test("the tray starts with the newest reel, and holds every one that fits a slot", () => {
  const line = script.match(/function trayPool\(\) \{.*\}/)[0];
  const pool = new Function("overviewLoaded", "plannerPool", `${line} return trayPool();`)(true, () => [{ slug: "old", updated: 1 }, { slug: "new", updated: 9 }, { slug: "mid", updated: 5 }]);
  assert.deepEqual(pool.map((r) => r.slug), ["new", "mid", "old"]);
  assert.match(fn("lanesWeekHtml"), /shown = slot \? pool : pool\.slice\(0, 24\)/);
});

test("a yes or no to a line shows at once, and an older count never puts it back", async () => {
  const src = script.slice(script.indexOf("let wordsLoading = false"), script.indexOf("function wDepth("));
  const line = (ja) => ({ ja, kind: "hook", status: "suggested" }), saves = [], reads = [], said = [];
  const env = { page: "words", renderHome() {}, toast: (t) => said.push(t), ico: () => "", esc: (x) => x,
    api: () => new Promise((ok) => reads.push(ok)), post: (_, b) => new Promise((ok, no) => saves.push({ ...b, ok, no })) };
  const w = new Function(...Object.keys(env), `let wordsView = null; ${src.slice(0, src.lastIndexOf("/* 7 Dec 2026"))}
    return { loadWords, answerLine, view: () => wordsView };`)(...Object.values(env));
  const at = () => w.view().lines.map((l) => l.status), tick = () => new Promise((r) => setTimeout(r));
  w.loadWords(); reads[0]({ lines: ["a", "b", "c"].map(line), approved: { hook: 4, line: 0 } }); await tick();
  w.loadWords(true);  // a count from before the answers, still on its way
  w.answerLine("a", "approved"); w.answerLine("b", "retired"); w.answerLine("c", "approved");
  assert.deepEqual([at(), w.view().approved.hook, saves.length], [["approved", "retired", "approved"], 6, 3]);
  reads[1]({ lines: ["a", "b", "c"].map(line), approved: { hook: 4 } }); await tick();
  assert.deepEqual(at(), ["approved", "retired", "approved"], "the old count is dropped");
  saves[0].ok(); saves[1].ok(); await tick();
  assert.equal(reads.length, 2, "counted again only when the last answer is saved");
  saves[2].no(new Error("disk full")); await tick();
  assert.deepEqual([at()[2], w.view().approved.hook, said.length, reads.length], ["suggested", 5, 1, 3], "one that was not saved comes back, with the reason");
});
