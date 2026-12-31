/**
 * FILE: test/console-ux.test.mjs
 * PURPOSE: The console pass of 27 Nov 2026 (owner: "fix everything"): the type of every scheduled post (Monitor, the
 *   week, Posting's filter), one navigation for Reels (type, then stage; no tab listed twice), cards that leave the
 *   cover whole, Results by type, and the Needs you fixes (a stopped posting job is a post, not a render; a pin with no
 *   link cannot be checked, so it is not "missing"; TikTok's dropped first tag is put back).
 * USAGE: npm test
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";
import { missingTags, pinIdOf } from "../server/helper.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const html = assemblePage(ROOT).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const body = (name) => { const at = script.indexOf(`function ${name}(`); assert.ok(at > 0, name); return script.slice(at, script.indexOf("\n}", at) + 2); };
const method = (name) => { const at = script.indexOf(`\n  ${name}(`); assert.ok(at > 0, name); return script.slice(at, script.indexOf("\n  },", at) + 4); };
const css = readFileSync(new URL("../server/ui/css/07-console.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const TR = { "vx.reel": "Reels", "vx.explainer": "Explainers", "vx.photo": "Photo posts", "vx.walk": "Slow shots" };
// eslint-disable-next-line no-new-func
const vx = new Function("tr", "reelState", `${body("vxType")}\n${body("postType")}\n${body("vxTypeCounts")}\n${body("vxTypeLine")}\n${body("vxTitle")}\n${body("cxKeep")}\n${body("btRows")}\n${body("btBest")}
  const TYPES = { "cafe-a": "reel", "cafe-why": "explainer", "cafe-walk": "walk" };
  function vxTypeOf(slug) { return TYPES[slug] || null; }
  return { postType, vxTypeCounts, vxTypeLine, vxTitle, cxKeep, btRows, btBest };`)((k) => TR[k] || k, (r) => r.state);

test("every post has a type: a photo post's Story or set id is a photo post, else its reel's type", () => {
  assert.equal(vx.postType({ slug: "cafe-why", network: "youtube" }), "explainer");
  assert.equal(vx.postType({ slug: "cafe-walk", network: "x" }), "walk");
  assert.equal(vx.postType({ slug: "1121-130614-06-dump-winter", network: "photo-story" }), "photo");
  assert.equal(vx.postType({ slug: "1121-130614-06-dump-winter", network: "instagram" }), "photo", "a photo set's id on any network");
  assert.equal(vx.postType({ slug: "gone-reel", network: "x" }), "reel", "a reel no longer on disk still reads as a reel");
});

test("the week's mix of types, most first, in one line (the Monitor's legend and each day's hover)", () => {
  const list = [{ slug: "cafe-a" }, { slug: "cafe-why" }, { slug: "cafe-a" }, { slug: "x", network: "photo-story" }, { slug: "cafe-a" }, { slug: "cafe-why" }];
  assert.deepEqual(vx.vxTypeCounts(list), [["reel", 3], ["explainer", 2], ["photo", 1]]);
  assert.equal(vx.vxTypeLine(list), "Reels 3 · Explainers 2 · Photo posts 1");
  assert.deepEqual(vx.vxTypeCounts([{ slug: "a", type: "walk" }]), [["walk", 1]], "a lane item carries its type already");
  assert.equal(vx.vxTypeLine([]), "");
});

test("the stage filter: approved means approved and not booked; to review means made and waiting", () => {
  const a = { state: "topost", status: "approved" }, w = { state: "topost", status: "rendered" }, s = { state: "scheduled", status: "approved" };
  assert.deepEqual([a, w, s].map((r) => vx.cxKeep(r, "ready")), [true, false, false]);
  assert.deepEqual([a, w, s].map((r) => vx.cxKeep(r, "review")), [false, true, false]);
  assert.deepEqual([a, w, s].map((r) => vx.cxKeep(r, "scheduled")), [false, false, true]);
  assert.ok([a, w, s].every((r) => vx.cxKeep(r, "all")));
});

test("Reels has one navigation under its tabs: the type row and the stage row", () => {
  assert.match(body("subTabs"), /if \(CX_VIEWS\.includes\(page\) && head && !document\.querySelector\("#home :is\(\.fw, \.wl\)"\)\) head\.insertAdjacentHTML\("afterend", cxNav\(\)\);/, "the wall and the desk have them of their own");
  const nav = body("cxNav");
  assert.match(nav, /const kinds = VX_TYPES\.filter\(\(t\) => uiLevel !== "simple" \|\| tc\[t\] \|\| vxSel === t\)/, "every type once; simple mode only the ones this project has");
  assert.match(nav, /if \(!tc\.all && !tc\.vlog && !tc\.photo\) return "";/, "nothing made yet: no rows of zeros");
  assert.match(nav, /CX_STAGES\.map\(stage\)/, "every stage once");
  assert.match(script, /var CX_STAGES = \[\["all", "st\.all"\], \["making", "nav\.making", "#\/making"\], \["review", "sub\.review", "#\/review"\],\s*\["ready", "cx\.ready"\], \["scheduled", "st\.scheduled"\], \["posted", "st\.posted"\]\];/);
  // Explainers, long videos, photo posts and Words are tabs of Make (15 Dec 2026), so the rows hold no links to them.
  assert.doesNotMatch(nav, /href="#\/(words|explainer|videos|photos)"/);
  const SECTIONS = new Function(`${script.match(/const STEPS = [^\n]+/)[0]}\n${script.match(/const PAGES = \{[\s\S]*?\};/)[0]}\n${script.match(/const FEATURES = \{[\s\S]*?\n\};/)[0]}\n${script.match(/const SECTIONS = [^\n]+/)[0]}\nreturn SECTIONS;`)();
  const make = SECTIONS.find(([s]) => s === "make")[1];
  for (const pg of ["reels", "words", "explainer", "videos", "photos", "product"]) assert.ok(make.includes(pg), `${pg} is a tab of Make`);
  // The five steps, in the order a video goes through them (docs/journey.md); Settings, which is no step, and the tool list last (27 Dec 2026).
  assert.deepEqual(SECTIONS.map(([s]) => s), ["today", "footage", "make", "review", "post", "learn", "settings", "more"]);
  assert.deepEqual(SECTIONS.find(([s]) => s === "review")[1], ["review", "versions"]);
  const reels = body("renderReels");
  assert.doesNotMatch(reels, /segBar\(|vxTypeBar\(/, "no third row of states, no second row of types");
  assert.match(reels, /cxKeep\(r, homeFilter\)/);
  // A stage picked from another page survives the router's reset for a new page.
  assert.match(script, /if \(hf\) \{ homeFilter = hf\.dataset\.hf; if \(!atHome\(\) \|\| page !== "reels"\) \{ page = "reels"; location\.hash = "#\/reels"; \}/);
});

test("a card leaves the cover whole: type, score and length sit under the picture; the title loses its hashtags", () => {
  const card = body("reelCard").replace("${reelFacts(r)}", () => body("reelFacts")), thumb = card.slice(card.indexOf('<div class="thumb"'), card.indexOf('<div class="rcbar">'));
  assert.ok(thumb.length > 100, "the strip follows the picture");
  assert.doesNotMatch(thumb, /vxChip\(r\)|scoreBadge\(|chip dur/, "nothing over the cover's top");
  assert.match(card, /<div class="rcbar">\$\{r\.house \? "" : vxChip\(r\)\}\$\{r\.rendered && !busyJob\(r\) \? scoreBadge\(r\.slug\) : ""\}/);
  assert.doesNotMatch(css, /\.rcard \.thumb \.vxchip \{ position: absolute/);
  assert.match(css, /\.rcard \.t\.clamp \{ min-height: calc\(2 \* 1\.45em\); \}/, "two full lines");
  assert.equal(vx.vxTitle({ title: "山の上でもWi-Fi｜光回線100Mbps #Shorts #キャンプ" }), "山の上でもWi-Fi｜光回線100Mbps");
  assert.equal(vx.vxTitle({ title: "#Shorts", slug: "cafe-a" }), "cafe-a");
});

test("Posting's week and list say each post's type", () => {
  assert.match(body("laneData"), /type: postType\(p\)/);
  assert.match(body("laneData"), /\(kind === "all" \|\| postType\(p\) === kind\)/);
  assert.match(body("lnDayHead"), /vxTypeLine\(mine\)/);
  assert.match(body("renderPosting"), /vxPostBar\(onNet\)/);
  assert.match(body("renderPosting"), /list = onNet\.filter\(vxPostKeep\)/);
  assert.match(body("lanesWeekHtml"), /kind: vxPostSel/);
  assert.match(body("shTile"), /vxTag\(postType\(g\.posts\[0\]\), true\)/);
});

test("Results by type: each row from the server, honest when a type has nothing, the best kept named only with ten Shorts each in two", () => {
  const rows = vx.btRows([{ type: "reel", posted: 12, posts: 40, youtube: { n: 10, views: 700, engaged: 80, kept: 12.5 }, instagram: { n: 8, plays: 40 } },
    { type: "explainer", posted: 2, posts: 3, youtube: { n: 1, views: 300, engaged: 90, kept: 30 }, instagram: { n: 0 } },
    { type: "walk", posted: 0, posts: 0, youtube: { n: 0 }, instagram: { n: 0 } }]);
  assert.deepEqual(rows[2], { type: "walk", posted: 0, posts: 0, eng: null, views: null, ytN: 0, kept: null, plays: null, igN: 0 });
  assert.equal(rows[1].plays, null, "no Instagram reading: no number");
  const [split] = vx.btRows([{ type: "explainer", posted: 1, posts: 1, facebook: { n: 4, plays: 154 }, forms: [{ type: "filmed", posted: 0, posts: 0, next: { n: 17, at: "2027-01-01T19:00+09:00" } }] }]);
  assert.deepEqual([split.fb, split.fbN, split.forms[0].type, split.forms[0].next.n], [154, 4, "filmed", 17], "explainers carry the ways they are made");
  assert.equal(vx.btBest(rows), null, "one explainer is not the kind people keep watching");
  assert.equal(vx.btBest([rows[0], { ...rows[1], ytN: 12 }]), "explainer");
  assert.equal(vx.btBest(rows.slice(0, 1)), null);
  assert.match(body("rbOverviewHtml"), /\$\{resInsightsHtml\(\)\}\$\{btHtml\(\)\}/);
  assert.match(body("btHtml"), /tr\("bty\.none"\)/);
  assert.match(body("btHtml"), /tr\("bty\.nopost"\)/);
});

test("Needs you: a stopped posting job is a post that could not be booked, under Posting, not 'Making stopped'", () => {
  // eslint-disable-next-line no-new-func
  const PROB = new Function(`${script.slice(script.indexOf("const PROB_CAUSE = {"), script.indexOf("\n};", script.indexOf("const PROB_CAUSE = {")) + 3)}
    return { items: [], ${method("cause").trim()}, ${method("causeName").trim()} };`)();
  for (const id of ["job:helper-autumn-1107-b-tiktok", "job:post-field-1109-instagram-story", "job:replace-x-1"]) assert.equal(PROB.cause(id), "sendjob", id);
  assert.equal(PROB.cause("job:pov-1114"), "job", "a render that stopped is still making");
  assert.equal(PROB.cause("job:helper-perf"), "numbers", "reading numbers keeps its own cause");
  assert.notEqual(PROB.causeName("sendjob", false), PROB.causeName("job", false));
  // eslint-disable-next-line no-new-func
  const WN = new Function(`return { ${method("grp").trim()} };`)();
  assert.equal(WN.grp("p:sendjob"), "posting");
  assert.equal(WN.grp("p:job"), "making");
});

test("a pin with no pin link cannot be checked: never 'not found', so it does not turn red 6 hours later", () => {
  assert.equal(pinIdOf({ url: "https://www.pinterest.com/pin-creation-tool/", remote_id: null }), null);
  assert.equal(pinIdOf({ url: "https://www.pinterest.com/pin/550494754478797558/" }), "550494754478797558");
  assert.equal(pinIdOf({ url: "", remote_id: "550494754478797558" }), "550494754478797558");
  const helper = readFileSync(new URL("../server/helper.mjs", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const at = helper.indexOf("async function readPinterest(");
  const read = helper.slice(at, helper.indexOf("\n}", at));
  assert.match(read, /if \(!id\) \{ out\.push\(\{ \.\.\.it, state: "unreadable"/);
  assert.doesNotMatch(read.slice(0, read.indexOf("try {")), /state: "missing"/);
  // review.mjs marks only "missing" rows missing (live.missing); "unreadable" is left alone.
  const server = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8");
  assert.match(server, /if \(r\.state === "missing"\) await ask\(\{ cmd: "live", action: "missing"/);
});

test("TikTok: a tag the editor dropped is found as a whole word, and put back before the text is judged", () => {
  assert.deepEqual(missingTags("山の上でも\n\n#キャンプ #ワーケーション", ["#cafekumo", "#キャンプ", "#ワーケーション"]), ["#cafekumo"]);
  assert.deepEqual(missingTags("text #cafekumo", ["#cafe"]), ["#cafe"], "inside a longer tag does not count");
  assert.deepEqual(missingTags("text​ #cafekumo​", ["#cafekumo"]), [], "zero-width marks from the editor are ignored");
  const helper = readFileSync(new URL("../server/helper.mjs", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const at = helper.indexOf("async function scheduleTikTok(");
  const fn = helper.slice(at, helper.indexOf('step(`setting ${want.date}', at));
  assert.match(fn, /const lost = missingTags\(await editor\.innerText\(\)\.catch\(\(\) => ""\), tags\);/);
  assert.ok(fn.indexOf("const lost = missingTags") < fn.indexOf("const missing = missingTags(typed, tags)"), "repaired before judged");
  assert.match(fn, /editor\.click\(\{ timeout: 8000 \}\)/, "a pop-up over the box no longer holds the job for 30 s");
});
