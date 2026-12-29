/**
 * FILE: test/setup-chat.test.mjs
 * PURPOSE: The chat of one prompt setup: every answer adds to one plan, each finished line of the agent lands at once, a line
 *          that is not allowed goes back to the agent, and without an agent the built-in questions do the same.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { after, test } from "node:test";
import { createSetup, SetupError } from "../server/setup.mjs";
import { whyBad } from "../server/assistant.mjs";
import { chatBrief, createSetupChat, pricesOut, SCRIPT, weekly, WORDS } from "../server/setup-chat.mjs";

const dir = mkdtempSync(join(tmpdir(), "lazycow-chat-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const VIDEO = JSON.parse(readFileSync(new URL("../shared/video-kinds.json", import.meta.url), "utf8")).kinds;
let count = 0;
function studio(agent = null, restMs = undefined, fixed = /** @type {string[]} */ ([]), more = {}) {
  const store = { "project.name": "", "project.about": "", "project.noPrices": false, "drafts.kinds": [], "project.timezone": "Asia/Tokyo", networks: ["youtube"], "goals.make": null, "goals.post": null, "plan.hour": 9 }, themes = {};
  const facts = async () => structuredClone({ kinds: VIDEO, now: store, fixed, networks: [{ id: "youtube", name: "YouTube" }, { id: "tiktok", name: "TikTok" }], presets: [{ id: "cafe", what: "Coffee", name: { en: "Coffee, made slowly", ja: "コーヒー" }, hook: { en: "Coffee", ja: "コーヒー" }, own: { en: "A cafe", ja: "カフェ" } }], themes, folders: [], today: "2026-12-29" });
  const setup = createSetup({ file: join(dir, `${++count}.json`), facts, write: async (set, to) => { if (set.startsWith("theme.")) { themes[to.key || to] = {}; return { key: to.key || to }; } store[set] = to; }, remove: async () => {}, ...more });
  const heard = [], killed = [];
  /* A Claude Code that answers each message with the next text of `agent`, in pieces that cut lines in two. */
  let started = 0;
  const launch = () => {
    started++;
    if (!agent) throw Object.assign(new Error("Claude Code is not installed."), { code: "missing" });
    const p = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill() { killed.push(1); this.emit("close"); } });
    p.stdin.on("data", (d) => {
      heard.push(JSON.parse(d).message.content);
      const text = agent.shift() ?? "", out = (e) => p.stdout.write(JSON.stringify(e) + "\n");
      if (text === "crash") return p.kill();
      if (text.startsWith("bad:")) return out({ type: "result", subtype: "error", is_error: true, result: text.slice(4) });
      for (const part of text.match(/[\s\S]{1,17}/g) || []) out({ type: "stream_event", event: { delta: { text: part } } });
      out({ type: "result", subtype: "success", is_error: false });
    });
    return p;
  };
  return { setup, store, heard, killed, started: () => started, chat: createSetupChat({ setup, launch, zone: "Europe/Paris", restMs, whyBad }) };
}
const lines = (...x) => x.map((l) => JSON.stringify(l)).join("\n");

test("each answer adds to the plan; nothing is set before the press", async () => {
  const s = studio([lines({ say: "Lovely." }, { set: "project.name", to: "Petit Four", why: "Its name" }, { ask: "Where do you post?", choices: ["TikTok"] }),
    lines({ say: "Got it." }, { set: "networks", to: ["tiktok"] }, { set: "project.name", to: "Petit Four Lyon" }, { done: true }), lines({ set: "project.timezone", to: "Asia/Tokyo" }, { done: true })]);
  await s.chat.open("en");
  assert.equal(s.setup.state().waiting, null, "opening it plans nothing");
  await s.chat.hear("A bakery called Petit Four", "en");
  let w = s.setup.state().waiting;
  assert.deepEqual(w.rows.map((r) => [r.set, r.to]), [["project.name", "Petit Four"]]);
  assert.deepEqual(w.talk.map((t) => t.who), ["you", "agent", "agent"]);
  assert.deepEqual(w.questions, [{ ask: "Where do you post?", choices: ["TikTok"] }]);
  await s.chat.hear("TikTok, and it is Petit Four Lyon", "en");
  w = s.setup.state().waiting;
  assert.deepEqual(w.rows.map((r) => [r.set, r.to]), [["project.name", "Petit Four Lyon"], ["networks", ["tiktok"]]], "a second value takes the place of the first");
  assert.match(w.questions[0].ask, /clock/, "the agent does not know this computer's clock: the page asks, once"); assert.equal(w.ready, false);
  await s.chat.hear("Asia/Tokyo", "en"); w = s.setup.state().waiting;
  assert.equal(w.ready, true); assert.deepEqual(w.questions, []); assert.equal(w.rows.length, 2); assert.equal(w.had[0].set, "project.timezone", "right already: shown, no change");
  assert.equal(s.store["project.name"], "");
  assert.match(w.wish, /bakery[\s\S]*Lyon/);
  await s.setup.apply(w.id, w.rows.map((r) => r.key));
  assert.equal(s.store["project.name"], "Petit Four Lyon");
});

test("a press sets only what the person saw", async () => {
  const s = studio([lines({ set: "project.name", to: "One" }), lines({ set: "project.name", to: "Two" }, { set: "plan.hour", to: 7 })]);
  await s.chat.hear("One", "en");
  const seen = s.setup.state().waiting;
  await s.chat.hear("Two", "en");
  await assert.rejects(s.setup.apply(seen.id, seen.rows.map((r) => r.key)), (e) => e instanceof SetupError && /changed/.test(e.message));
  assert.deepEqual(s.store["project.name"], ""); assert.ok(s.setup.state().waiting);
});

test("a question stays open when more comes after it in the same answer", async () => {
  // 30 Dec 2026, filmed: asked, then a setting and "done" in one breath. The question was wiped and the list came instead.
  const s = studio([lines({ say: "Lovely." }, { ask: "Where do you post?", choices: ["TikTok"], sets: "networks" }, { set: "project.name", to: "Slow Rails" }, { done: true }),
    lines({ ask: "What is it called?", sets: "project.name" }, { set: "project.name", to: "Slow Rails 2" }, { ask: "How often?", choices: ["2 a week"], sets: "goals.post" })]);
  await s.chat.hear("Train trips, called Slow Rails", "en");
  let w = s.setup.state().waiting;
  assert.deepEqual([w.questions.map((q) => q.ask), w.ready, w.rows.map((r) => r.to)], [["Where do you post?"], false, ["Slow Rails"]]);
  assert.equal(w.talk.filter((t) => t.say === "Where do you post?").length, 1, "said once");
  await s.chat.hear("TikTok", "en"); w = s.setup.state().waiting;
  assert.deepEqual([w.questions.map((q) => q.ask), w.ready], [["How often?"], false], "one that is answered in the same breath goes, the last one asked stays");
});

test("a line that is not allowed goes back once, and the others stay", async () => {
  const s = studio([lines({ say: "Sure." }, { set: "plan.hour", to: 30 }, { set: "keys.openai", to: "x" }, { set: "project.name", to: "Kumo" }) + "\nnot json\n", lines({ set: "plan.hour", to: 20 }, { say: "Sorry." })]);
  await s.chat.hear("Kumo, in the evening", "en");
  assert.deepEqual(s.setup.state().waiting.rows.map((r) => [r.set, r.to]), [["project.name", "Kumo"], ["plan.hour", 20]]);
  assert.equal(s.heard.length, 2); assert.match(s.heard[1], /plan\.hour.*23[\s\S]*keys\.openai/);
  assert.equal(s.setup.state().waiting.talk.filter((t) => t.who === "agent" && !/clock/.test(t.say)).length, 1, "the mending is not part of the chat");
});

test("back to how it is now, or taken out: the piece goes", async () => {
  const s = studio([lines({ set: "plan.hour", to: 20 }, { set: "project.noPrices", to: true }), lines({ set: "plan.hour", to: 9 }, { out: "project.noPrices" }, { set: "project.name", to: "K" })]);
  await s.chat.hear("a", "en"); await s.chat.hear("b", "en");
  assert.deepEqual(s.setup.state().waiting.rows.map((r) => r.set), ["project.name"]);
});

test("what is so already is shown, and is no change", async () => {
  const s = studio([lines({ say: "Good." }, { set: "plan.hour", to: 9 }), lines({ set: "plan.hour", to: 20 })]);
  await s.chat.hear("at nine", "en");
  let w = s.setup.state().waiting;
  assert.deepEqual([w.rows.length, w.had.map((h) => [h.set, h.to, h.group])], [0, [["plan.hour", 9, "post"]]]);
  await s.chat.hear("no, in the evening", "en"); w = s.setup.state().waiting;
  assert.deepEqual([w.rows.map((r) => r.to), w.had], [[20], []]);
});

test("the same words sent again are a second try, not a second answer", async () => {
  const s = studio(["crash", lines({ set: "project.name", to: "K" })]);
  await s.chat.hear("K", "en"); await s.chat.hear("K", "en");
  const w = s.setup.state().waiting;
  assert.equal(w.talk.filter((t) => t.who === "you").length, 1); assert.equal(w.wish, "K"); assert.equal(w.rows.length, 1);
});

test("an agent that stops says why, and the next answer starts it again with what was said", async () => {
  const s = studio([lines({ set: "project.name", to: "K" }), "crash", lines({ set: "plan.hour", to: 8 })]);
  await s.chat.hear("K", "en"); await s.chat.hear("mornings", "en");
  assert.equal(s.chat.state().why, "failed"); assert.equal(s.chat.state().busy, false);
  await s.chat.hear("mornings please", "en");
  assert.equal(s.chat.state().why, ""); assert.match(s.heard.at(-1), /K[\s\S]*mornings please/);
  assert.equal(s.setup.state().waiting.rows.length, 2);
});

test("opened and left: the program is let go, and comes back for the next answer", async () => {
  const s = studio([lines({ set: "project.name", to: "K" })], 30);
  await s.chat.open("en"); await new Promise((r) => setTimeout(r, 90));
  assert.equal(s.killed.length, 1);
  await s.chat.hear("K", "en"); assert.equal(s.setup.state().waiting.rows.length, 1); s.chat.close();
});

test("what looks like a key is refused before any agent sees it", async () => {
  const s = studio([lines({ say: "x" })]);
  await assert.rejects(s.chat.hear("my key is sk-ant-api03-abcdefghijklmnop", "en"), /key/);
  assert.equal(s.heard.length, 0);
});

test("without an agent the built-in questions build the same plan", async () => {
  const s = studio();
  await s.chat.open("en");
  assert.equal(s.chat.state().mode, "script");
  for (const [say, asks] of [["Vlog, Advert", /about/i], ["A cafe", /called/i], ["Petit Four", /where/i], ["YouTube, TikTok", /how many/i], ["2", /prices/i], ["No prices", /clock/i], ["Europe/Paris", null]]) {
    await s.chat.hear(say, "en");
    const w = s.setup.state().waiting;
    if (asks) assert.match(w.questions[0].ask, asks, say); else assert.equal(w.ready, true);
  }
  assert.deepEqual(Object.fromEntries(s.setup.state().waiting.rows.map((r) => [r.set, r.to])), { "drafts.kinds": ["vlog", "advert"], "project.about": "A cafe", "project.name": "Petit Four", "theme.preset": "cafe", networks: ["youtube", "tiktok"], "goals.make": 2, "goals.post": 2, "project.noPrices": true, "project.timezone": "Europe/Paris" });
});

test("two tabs that open at once share one program, and it is let go", async () => {
  const s = studio([]);
  await Promise.all([s.chat.open("en"), s.chat.open("en"), s.chat.open("en")]);
  assert.equal(s.started(), 1);
  s.chat.close(); assert.equal(s.killed.length, 1);
});

test("signed out, or at the plan's limit: the chat says so and goes on with the built-in questions", async () => {
  for (const [result, says] of [["Not logged in · Please run /login", /not signed in/], ["Claude usage limit reached", /limit/]]) {
    const s = studio([lines({ set: "networks", to: ["tiktok"] }, { set: "project.timezone", to: "Asia/Tokyo" }), `bad:${result}`]);
    await s.chat.hear("On TikTok", "en"); await s.chat.hear("A cafe", "en");
    let w = s.setup.state().waiting;
    assert.deepEqual([s.chat.state().mode, s.chat.state().why], ["script", ""], result);
    assert.ok(w.talk.some((t) => says.test(t.say)), result);
    assert.equal(w.rows.find((r) => r.set === "project.about").to, "A cafe", "what was said when it signed out counts");
    assert.match(w.questions[0].ask, /what kind of videos suit it/i, "the kind was not said yet"); await s.chat.hear("Vlog", "en"); w = s.setup.state().waiting;
    assert.match(w.questions[0].ask, /called/); await s.chat.hear("Petit Four", "en"); w = s.setup.state().waiting;
    assert.match(w.questions[0].ask, /how many/i, "where to post is in the plan already");
    assert.equal(w.rows.find((r) => r.set === "project.name").to, "Petit Four");
    await s.chat.hear("2", "en"); await s.chat.hear("No prices", "en");
    assert.equal(s.setup.state().waiting.ready, true, "the time zone was said before, and is so already");
  }
});

test("a built-in question about a setting that is fixed here is not asked", async () => {
  const s = studio(null, undefined, ["project.timezone", "project.name"]);
  assert.match((await s.chat.open("en")).hello.ask, /what kind of videos/i);
  for (const say of ["Vlog", "A cafe", "YouTube, TikTok", "2", "No prices"]) await s.chat.hear(say, "en");
  const w = s.setup.state().waiting;
  assert.equal(w.ready, true); assert.deepEqual(w.questions, []); assert.equal(w.rows.length, 7);
});

test("a network and a kind of place are understood as people type them", async () => {
  const f = { fixed: [], networks: [["instagram", "Instagram Reels"], ["youtube-shorts", "YouTube Shorts"], ["tiktok", "TikTok"], ["x", "X"], ["bluesky", "Bluesky"], ["gbp", "Google Business Profile"]].map(([id, name]) => ({ id, name })), presets: [{ id: "cafe", own: { en: "Cafe", ja: "カフェ" } }] };
  const read = (id, t) => SCRIPT.find((s) => s.id === id).read(t, f)?.changes ?? null;
  for (const [t, to] of [["YouTube, Bluesky", ["youtube-shorts", "bluesky"]], ["TikTok and YouTube", ["tiktok", "youtube-shorts"]], ["Instagram stories.", ["instagram"]], ["TikTokとX", ["tiktok", "x"]], ["google", ["gbp"]], ["Google Maps, Twitter", ["gbp", "x"]]]) assert.deepEqual(read("networks", t), [{ set: "networks", to }], t);
  for (const t of ["2", "everywhere", "YouTube, my blog"]) assert.equal(read("networks", t), null, t);
  for (const t of ["A cafe", "cafe.", "Cafe", "カフェ"]) assert.deepEqual(read("kind", t), [{ set: "theme.preset", to: "cafe" }, { set: "project.about", to: t }], t);
  assert.deepEqual(read("kind", "A bakery"), [{ set: "project.about", to: "A bakery" }, { set: "theme.preset", to: "cafe" }]);
  assert.deepEqual(read("kind", "Old maps"), [{ set: "project.about", to: "Old maps" }], "nothing is guessed");
});

const rowsOf = (s) => Object.fromEntries((s.setup.state().waiting?.rows || []).map((r) => [r.set, r.to]));

test("one sentence answers several questions, and none of them is asked again", async () => {
  const s = studio(); await s.chat.open("en");
  await s.chat.hear("A bakery in Leeds called Mill & Moon, only TikTok, three videos a week, never show prices", "en");
  assert.deepEqual(rowsOf(s), { "project.about": "A bakery in Leeds", "theme.preset": "cafe", "project.name": "Mill & Moon", networks: ["tiktok"], "goals.make": 3, "goals.post": 3, "project.noPrices": true });
  assert.match(s.setup.state().waiting.questions[0].ask, /what kind of videos suit it/i); await s.chat.hear("Behind the scenes", "en");
  assert.match(s.setup.state().waiting.questions[0].ask, /clock/);
  const j = studio(); await j.chat.open("ja"); await j.chat.hear("北の小さなパン屋「こむぎ」です。週に二本", "ja");
  assert.deepEqual(rowsOf(j), { "project.about": "北の小さなパン屋", "theme.preset": "cafe", "project.name": "こむぎ", "goals.make": 2, "goals.post": 2 });
});

test("choose for me, skip this and fill in the rest", async () => {
  const s = studio(); const hello = (await s.chat.open("en")), quick = hello.quick;
  assert.ok(hello.hello.why && hello.hello.hint, "a question says what it is for and gives an example");
  await s.chat.hear(quick.choose, "en"); assert.deepEqual(rowsOf(s)["drafts.kinds"], ["viral", "behind"], "a choice is made, not left out");
  await s.chat.hear(quick.choose, "en"); assert.equal(rowsOf(s)["theme.preset"], "cafe");
  await s.chat.hear(quick.skip, "en"); assert.equal(rowsOf(s)["project.name"], undefined);
  const q = s.setup.state().waiting.questions[0]; assert.match(q.ask, /where/i); assert.ok(q.because); assert.ok(q.best.every((b) => q.choices.includes(b)));
  await s.chat.hear(quick.rest, "en"); const w = s.setup.state().waiting;
  assert.equal(w.ready, true); assert.deepEqual(w.questions, []); assert.equal(rowsOf(s)["project.noPrices"], true); assert.equal(rowsOf(s)["project.timezone"], "Europe/Paris");
});

test("everything skipped is never called ready with nothing in it", async () => {
  const s = studio(); const { quick } = await s.chat.open("en");
  for (let i = 0; i < 9; i++) { await s.chat.hear(quick.skip, "en"); const w = s.setup.state().waiting; assert.ok(!(w?.ready && !w.rows.length && !w.questions.length), `after ${i + 1}`); }
});

test("words that name no kind of place still end with a first video", async () => {
  const s = studio(); const { quick } = await s.chat.open("en"); await s.chat.hear("Old maps", "en");
  await s.chat.hear("Mostly maps", "en"); assert.equal(rowsOf(s)["project.about"], "Old maps", "what it is about stays"); assert.match(s.setup.state().waiting.questions[0].ask, /what kind of videos suit it/i);
  for (let i = 0; i < 6; i++) await s.chat.hear(quick.skip, "en");
  assert.match(s.setup.state().waiting.questions[0].ask, /first video/i);
});

test("a password in plain words goes nowhere; talk about one in a video does", async () => {
  const s = studio();
  for (const t of ["my instagram password is Hunter2!x9", "password: moomoo99", "パスワードは moo12345 です", "PIN is 4821"]) await assert.rejects(s.chat.hear(t, "en"), (e) => e.code === "secret", t);
  assert.equal(s.setup.state().waiting, null);
  await s.chat.hear("We teach people to choose a good password", "en"); assert.ok(s.setup.state().waiting);
});

test("a press on a part of the page asks about that part", async () => {
  const s = studio(); await s.chat.open("en"); await s.chat.hear("A cafe called Kumo", "en"); await s.chat.ask("name", "en");
  assert.match(s.setup.state().waiting.questions[0].ask, /called/); await s.chat.hear("Kumo Coffee", "en"); assert.equal(rowsOf(s)["project.name"], "Kumo Coffee");
});

test("a plan that was thrown away comes back", async () => {
  const s = studio(); await s.chat.hear("A cafe called Kumo", "en"); const id = s.setup.state().waiting.id;
  s.setup.drop(id); assert.equal(s.setup.state().waiting, null); assert.ok(s.setup.state().away);
  s.setup.back(id); assert.equal(rowsOf(s)["project.name"], "Kumo");
});

test("every kind of place that words can point to has a story and a drawing", () => {
  const stories = JSON.parse(readFileSync(new URL("../shared/starter-stories.json", import.meta.url), "utf8")).stories.map((x) => x.id), drawn = readFileSync(new URL("../server/ui/js/67-canvas-scenes.js", import.meta.url), "utf8");
  assert.deepEqual(WORDS.map(([id]) => id).sort(), [...stories].sort());
  for (const [id, words] of WORDS) { assert.doesNotThrow(() => new RegExp(words, "i")); assert.match(drawn, new RegExp(`\\n  "?${id}"?: "`), id); }
});

/* What a review found before the release of 0.63.0 (29 Dec 2026). */
test("no to prices is never taken for yes, and what says neither is asked again", async () => {
  for (const t of ["Never", "Don't show prices", "Please no", "Nope", "Not really", "No prices", "載せないで", "だめです", "見せません", "出さない"]) assert.equal(pricesOut(t), true, t);
  for (const t of ["Yes, that is fine", "yes", "Sure", "I don't mind", "No problem", "出してよい", "はい"]) assert.equal(pricesOut(t), false, t);
  for (const t of ["Not sure", "sometimes", "大丈夫です", "hm"]) assert.equal(pricesOut(t), null, t);
  const s = studio(); for (const t of ["A cafe", "Vlog", "Petit Four", "TikTok", "2", "hm"]) await s.chat.hear(t, "en");
  const w = s.setup.state().waiting; assert.match(w.questions[0].ask, /prices/); assert.ok(!w.rows.some((r) => r.set === "project.noPrices"));
});

test("how many a week, in words", () => {
  for (const [t, n] of [["two", 2], ["twice a week", 2], ["週二本", 2], ["3", 3], ["３本", 3], ["every day", 7], ["once", 1], ["one every two weeks", 0], ["a lot", 0]]) assert.equal(weekly(t, true), n, t);
  assert.equal(weekly("We have two dogs and 3 cats"), 0, "a number that is not about the week");
});

test("a whole sentence: greetings, St. Ives, a network they do not want, and yarn threads", () => {
  const f = { fixed: [], networks: [["instagram", "Instagram Reels"], ["tiktok", "TikTok"], ["threads", "Threads"]].map(([id, name]) => ({ id, name })), presets: [{ id: "cafe", own: { en: "Cafe", ja: "カフェ" } }] };
  const read = (t) => Object.fromEntries(SCRIPT[0].read(t, f).changes.map((c) => [c.set, c.to]));
  assert.deepEqual(read("Hi, I run a small bakery in Lyon called Petit Four"), { "project.about": "A small bakery in Lyon", "theme.preset": "cafe", "project.name": "Petit Four" });
  assert.equal(read("A pottery studio in St. Ives")["project.about"], "A pottery studio in St. Ives");
  assert.deepEqual(read("Videos on Instagram, but not TikTok").networks, ["instagram"]);
  assert.equal(read("I sell threads and yarn for knitting").networks, undefined);
  assert.deepEqual(read("A cafe, on Instagram and Threads").networks, ["instagram", "threads"]);
  const long = read(`A place ${"with many small rooms ".repeat(12)}called Mill Lane`); assert.equal(long["project.name"], "Mill Lane"); assert.ok(long["project.about"].length <= 160);
  const one = (id, t) => SCRIPT.find((s) => s.id === id).read(t, f)?.changes[0].to;
  assert.deepEqual([one("networks", "On Instagram and TikTok"), one("networks", "Just Instagram")], [["instagram", "tiktok"], ["instagram"]]);
  assert.deepEqual(["London", "New York", "Europe/Paris", "東京"].map((t) => one("zone", t)), ["Europe/London", "America/New_York", "Europe/Paris", "Asia/Tokyo"]);
  assert.deepEqual(["It's called Mud & Moon", "「こむぎ」です", "Mud & Moon", "Called to the Bar"].map((t) => one("name", t)), ["Mud & Moon", "こむぎ", "Mud & Moon", "to the Bar"]);
});

test("who does not know gets the suggested answer, never their own words as the name", async () => {
  const s = studio(); await s.chat.hear("A cafe", "en"); await s.chat.hear("I don't know", "en"); assert.deepEqual(rowsOf(s)["drafts.kinds"], ["viral", "behind"]); await s.chat.hear("I don't know yet", "en");
  const w = s.setup.state().waiting; assert.ok(!w.rows.some((r) => r.set === "project.name")); assert.match(w.questions[0].ask, /where/i);
});

test("an answer to a question that is not open any more is refused, not put in the wrong place", async () => {
  const s = studio(); for (const t of ["A cafe", "Vlog", "Petit Four", "TikTok"]) await s.chat.hear(t, "en");
  await s.chat.ask("name");
  await assert.rejects(s.chat.hear("2 a week", "en", "goals.make"), (e) => e.status === 409 && e.code === "conflict");
  assert.equal(s.setup.state().waiting.rows.find((r) => r.set === "project.name").to, "Petit Four");
  await s.chat.hear("Mill Lane", "en", "project.name"); assert.equal(s.setup.state().waiting.rows.find((r) => r.set === "project.name").to, "Mill Lane");
  const both = await Promise.allSettled([s.chat.ask("pace"), s.chat.hear("5", "en")]); assert.equal(both[1].status, "rejected", "while the question changes nothing is taken");
});

test("an agent outside: its question is answered there, the person can go on here, and their own plan is not replaced", async () => {
  const s = studio(); await s.setup.propose({ wish: "a cafe", changes: [{ set: "goals.make", to: 2 }], questions: [{ ask: "Which mood?", choices: ["Calm", "Lively"] }] }, "Codex");
  await s.chat.open("en"); await s.chat.hear("Calm", "en");
  let w = s.setup.state().waiting; assert.equal(w.by, "Codex"); assert.deepEqual(w.talk.at(-1), { who: "you", say: "Calm" }); assert.equal(w.rows.length, 1, "nobody else read it");
  await s.chat.here("en"); w = s.setup.state().waiting;
  assert.equal(w.by, "chat"); assert.match(w.questions[0].ask, /what kind of videos/i); assert.deepEqual(w.rows.map((r) => r.set), ["goals.make"], "a press is no answer");
  await assert.rejects(s.setup.propose({ wish: "x", changes: [{ set: "goals.make", to: 5 }] }, "Codex"), /add: true/);
  await s.setup.propose({ add: true, changes: [{ set: "goals.make", to: 5 }] }, "Codex"); assert.equal(s.setup.state().waiting.rows[0].to, 5);
});

test("a plan that is put away while an answer is worked in ends in plain words", async () => {
  const s = studio([lines({ done: true })]); await s.chat.open("en"); const p = s.chat.hear("A cafe", "en");
  s.setup.drop(s.setup.state().waiting.id); s.chat.close();
  await assert.rejects(p, (e) => e instanceof SetupError && e.code === "conflict"); assert.equal(s.chat.state().busy, false);
});

test("a name another project has is asked again, and the rest of the sentence stays", async () => {
  const check = async (set, to) => { if (set === "project.name" && to === "Petit Four") throw Object.assign(new Error("There is already a project called Petit Four."), { code: "name_taken", status: 409 }); return to; };
  const s = studio(null, undefined, [], { check });
  await s.chat.open("en"); await s.chat.hear("A cafe called Petit Four, on TikTok, 3 a week", "en");
  let w = s.setup.state().waiting;
  assert.ok(!w.rows.some((r) => r.set === "project.name"), "never two of one name");
  assert.deepEqual(w.rows.find((r) => r.set === "networks")?.to, ["tiktok"], "what else they said is kept");
  assert.match(w.talk.at(-2).say, /has that name already/); assert.equal(w.questions[0].ask, "What is it called?");
  await s.chat.hear("Petit Four Lyon", "en"); w = s.setup.state().waiting;
  assert.equal(w.rows.find((r) => r.set === "project.name").to, "Petit Four Lyon");
  const brief = chatBrief({ settings: [{ id: "project.name", type: "text", does: "", taken: ["Petit Four"] }] });
  assert.match(brief, /cannot have too: \["Petit Four"\]/, "Claude knows the taken names before it praises one"); assert.doesNotMatch(chatBrief({ settings: [] }), /other projects, which/);
  await assert.rejects(s.setup.propose({ add: true, changes: [{ set: "project.name", to: "Petit Four" }] }), (e) => e.code === "name_taken" && e.status === 409, "an agent hears it too");
});
