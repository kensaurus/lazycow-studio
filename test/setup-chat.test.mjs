/**
 * FILE: test/setup-chat.test.mjs
 * PURPOSE: The chat of one prompt setup: every answer adds to one plan, each finished line of the agent lands at once, a line
 *          that is not allowed goes back to the agent, and without an agent the built-in questions do the same.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { after, test } from "node:test";
import { createSetup, SetupError } from "../server/setup.mjs";
import { whyBad } from "../server/assistant.mjs";
import { createSetupChat, SCRIPT } from "../server/setup-chat.mjs";

const dir = mkdtempSync(join(tmpdir(), "lazycow-chat-"));
after(() => rmSync(dir, { recursive: true, force: true }));
let count = 0;
function studio(agent = null, restMs = undefined, fixed = /** @type {string[]} */ ([])) {
  const store = { "project.name": "", "project.about": "", "project.noPrices": false, "project.timezone": "Asia/Tokyo", networks: ["youtube"], "goals.make": null, "goals.post": null, "plan.hour": 9 }, themes = {};
  const facts = async () => structuredClone({ now: store, fixed, networks: [{ id: "youtube", name: "YouTube" }, { id: "tiktok", name: "TikTok" }], presets: [{ id: "cafe", what: "Coffee", name: { en: "Coffee, made slowly", ja: "コーヒー" }, hook: { en: "Coffee", ja: "コーヒー" }, own: { en: "A cafe", ja: "カフェ" } }], themes, folders: [], today: "2026-12-29" });
  const setup = createSetup({ file: join(dir, `${++count}.json`), facts, write: async (set, to) => { if (set.startsWith("theme.")) { themes[to.key || to] = {}; return { key: to.key || to }; } store[set] = to; }, remove: async () => {} });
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
    lines({ say: "Got it." }, { set: "networks", to: ["tiktok"] }, { set: "project.name", to: "Petit Four Lyon" }, { done: true })]);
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
  assert.equal(w.ready, true); assert.deepEqual(w.questions, []);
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

test("a line that is not allowed goes back once, and the others stay", async () => {
  const s = studio([lines({ say: "Sure." }, { set: "plan.hour", to: 30 }, { set: "keys.openai", to: "x" }, { set: "project.name", to: "Kumo" }) + "\nnot json\n", lines({ set: "plan.hour", to: 20 }, { say: "Sorry." })]);
  await s.chat.hear("Kumo, in the evening", "en");
  assert.deepEqual(s.setup.state().waiting.rows.map((r) => [r.set, r.to]), [["project.name", "Kumo"], ["plan.hour", 20]]);
  assert.equal(s.heard.length, 2); assert.match(s.heard[1], /plan\.hour.*23[\s\S]*keys\.openai/);
  assert.equal(s.setup.state().waiting.talk.filter((t) => t.who === "agent").length, 1, "the mending is not part of the chat");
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
  for (const [say, asks] of [["Petit Four", /what is it|kind/i], ["A cafe", /where/i], ["YouTube, TikTok", /how many/i], ["2", /prices/i], ["No prices", /time/i], ["Europe/Paris", null]]) {
    await s.chat.hear(say, "en");
    const w = s.setup.state().waiting;
    if (asks) assert.match(w.questions[0].ask, asks, say); else assert.equal(w.ready, true);
  }
  assert.deepEqual(Object.fromEntries(s.setup.state().waiting.rows.map((r) => [r.set, r.to])), { "project.name": "Petit Four", "theme.preset": "cafe", networks: ["youtube", "tiktok"], "goals.make": 2, "goals.post": 2, "project.noPrices": true, "project.timezone": "Europe/Paris" });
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
    await s.chat.hear("On TikTok", "en"); await s.chat.hear("A bakery called Petit Four", "en");
    let w = s.setup.state().waiting;
    assert.deepEqual([s.chat.state().mode, s.chat.state().why], ["script", ""], result);
    assert.ok(w.talk.some((t) => says.test(t.say)), result); assert.match(w.questions[0].ask, /called/);
    await s.chat.hear("Petit Four", "en"); await s.chat.hear("A cafe", "en"); w = s.setup.state().waiting;
    assert.match(w.questions[0].ask, /how many/i, "where to post is in the plan already");
    assert.equal(w.rows.find((r) => r.set === "project.name").to, "Petit Four");
    await s.chat.hear("2", "en"); await s.chat.hear("No prices", "en");
    assert.equal(s.setup.state().waiting.ready, true, "the time zone was said before, and is so already");
  }
});

test("a built-in question about a setting that is fixed here is not asked", async () => {
  const s = studio(null, undefined, ["project.timezone", "project.name"]);
  assert.match((await s.chat.open("en")).hello.ask, /what is it/i);
  for (const say of ["A cafe", "YouTube, TikTok", "2", "No prices"]) await s.chat.hear(say, "en");
  const w = s.setup.state().waiting;
  assert.equal(w.ready, true); assert.deepEqual(w.questions, []); assert.equal(w.rows.length, 5);
});

test("a network and a kind of place are understood as people type them", async () => {
  const f = { fixed: [], networks: [["instagram", "Instagram Reels"], ["youtube-shorts", "YouTube Shorts"], ["tiktok", "TikTok"], ["x", "X"], ["bluesky", "Bluesky"], ["gbp", "Google Business Profile"]].map(([id, name]) => ({ id, name })), presets: [{ id: "cafe", own: { en: "Cafe", ja: "カフェ" } }] };
  const read = (id, t) => SCRIPT.find((s) => s.id === id).read(t, f);
  for (const [t, to] of [["YouTube, Bluesky", ["youtube-shorts", "bluesky"]], ["TikTok and YouTube", ["tiktok", "youtube-shorts"]], ["Instagram stories.", ["instagram"]], ["TikTokとX", ["tiktok", "x"]], ["google", ["gbp"]], ["Google Maps, Twitter", ["gbp", "x"]]]) assert.deepEqual(read("networks", t), [{ set: "networks", to }], t);
  for (const t of ["2", "everywhere", "YouTube, my blog"]) assert.equal(read("networks", t), null, t);
  for (const t of ["A cafe", "cafe.", "Cafe", "カフェ"]) assert.deepEqual(read("kind", t), [{ set: "theme.preset", to: "cafe" }], t);
  assert.deepEqual(read("kind", "A bakery"), [{ set: "project.about", to: "A bakery" }]);
});
