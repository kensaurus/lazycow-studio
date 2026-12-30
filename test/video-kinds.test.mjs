/**
 * FILE: test/video-kinds.test.mjs
 * PURPOSE: The broad kinds of video are one list everywhere: the file, the agent tools, the API page, the pictures of the
 *          setup page, and the stories each one starts from. The setup chat asks for them first and saves them as a setting.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createSetup } from "../server/setup.mjs";
import { createSetupChat, SCRIPT } from "../server/setup-chat.mjs";

const read = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const { kinds, groups } = JSON.parse(read("shared/video-kinds.json")), ids = kinds.map((k) => k.id);
const dir = mkdtempSync(join(tmpdir(), "lazycow-kinds-"));
after(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
function chat() {
  const store = { "project.name": "", "project.about": "", "drafts.kinds": [], networks: [], "project.noPrices": false, "project.timezone": "Asia/Tokyo", "goals.make": null, "goals.post": null };
  const story = (id, own) => ({ id, what: id, name: { en: `Story ${id}`, ja: id }, hook: { en: id, ja: id }, ...(own ? { own: { en: own, ja: own } } : {}) });
  const facts = async () => structuredClone({ now: store, fixed: [], kinds, networks: [{ id: "youtube", name: "YouTube" }], presets: [story("cafe", "Cafe"), ...["day-here", "how-made", "come-visit", "before", "take", "myth"].map((id) => story(id))], themes: {}, folders: [], today: "2026-12-29" });
  const setup = createSetup({ file: join(dir, `${++n}.json`), facts, write: async (set, to) => { store[set] = to; return {}; }, remove: async () => {} });
  const c = createSetupChat({ setup, launch: () => { throw new Error("none"); }, zone: "Europe/Paris" });
  const rows = () => Object.fromEntries(setup.state().waiting.rows.map((r) => [r.set, r.to]));
  return { c, setup, store, rows };
}

test("the same kinds stand in the agent tools, on the API page and among the pictures", () => {
  const inMcp = /const VIDEO_KINDS = (\[[^\]]+\])/.exec(read("server/mcp.mjs"));
  assert.deepEqual(JSON.parse(inMcp[1]), ids);
  assert.ok(read("docs/openapi.yaml").includes(`enum: [auto, none, ${ids.join(", ")}]`));
  const drawn = read("server/ui/js/67-canvas-scenes.js");
  for (const id of ids) assert.match(drawn, new RegExp(`^  "?${id}"?: "`, "m"), id);
  const stories = [...JSON.parse(read("shared/starter-stories.json")).stories, ...JSON.parse(read("shared/genre-presets.json")).presets].map((x) => x.id);
  for (const k of kinds) { assert.ok(stories.includes(k.story), `${k.id} starts from ${k.story}`); new RegExp(k.words, "i"); }
});

test("four groups of six, each kind in one of them", () => {
  assert.equal(groups.length, 4);
  for (const g of groups) assert.equal(kinds.filter((k) => k.group === g.id).length, 6, g.id);
  assert.equal(new Set(ids).size, 24); assert.equal(chat().c.state().groups.length, 4, "the setup page gets them too");
  for (const f of ["server/mcp.mjs", "packages/lazycow/lib/mcp.mjs", "docs/mcp.md"]) for (const id of ids) assert.match(read(f), new RegExp(`\\b${id}\\b`), `${f}: ${id}`);
  const own = read("server/ui/js/70-kinds.js"); for (const k of kinds.filter((x) => x.page)) assert.equal(own.split(`"vk.go.${k.id}"`).length + own.split(`"vk.own.${k.id}"`).length, 6, `${k.id} has its link in both languages`);
});

test("the chat asks for the kind first, and the press saves it as a setting", async () => {
  const s = chat();
  await s.c.open("en");
  assert.equal(SCRIPT[0].sets[0], "drafts.kinds");
  assert.deepEqual(s.c.state().hello.choices, kinds.map((k) => k.name.en)); assert.equal(s.c.state().hello.many, true);
  await s.c.hear("Vlog, Travel", "en");
  assert.deepEqual(s.rows(), { "drafts.kinds": ["vlog", "travel"] });
  assert.match(s.setup.state().waiting.questions[0].ask, /about/i);
  await s.c.hear("A cafe", "en");
  assert.equal(s.rows()["theme.preset"], "cafe"); assert.match(s.setup.state().waiting.questions[0].ask, /called/i);
  const w = s.setup.state().waiting; await s.setup.apply(w.id, w.rows.map((r) => r.key));
  assert.deepEqual(s.store["drafts.kinds"], ["vlog", "travel"]);
});

test("one sentence says the kind, what it is about and its name", async () => {
  const s = chat();
  await s.c.hear("Viral videos and tutorials for my guitar lessons, called Six Strings", "en");
  const r = s.rows();
  assert.deepEqual(r["drafts.kinds"], ["viral", "teaching"]); assert.equal(r["project.name"], "Six Strings"); assert.ok(r["project.about"]);
});

test("a kind in the person's own words, in Japanese too, and at most three", async () => {
  for (const [say, want] of [["background music", ["music"]], ["DJ sets and travel", ["dj", "travel"]], ["旅行、BGM", ["travel", "music"]], ["広告・宣伝", ["advert"]], ["Vlog, Travel, Events, Advert", ["vlog", "travel", "event"]]]) {
    const s = chat(); await s.c.hear(say, /[ぁ-ん一-龠]/.test(say) ? "ja" : "en"); assert.deepEqual(s.rows()["drafts.kinds"], want, say); assert.equal(s.rows()["project.about"], undefined, say);
  }
});

test("the rest is left to the studio: the first story follows from the kind", async () => {
  const s = chat();
  await s.c.hear("Background music", "en"); await s.c.hear("Skip this", "en"); await s.c.hear("Fill in the rest for me", "en");
  assert.equal(s.rows()["drafts.kinds"][0], "music"); assert.ok(s.rows()["theme.preset"]);
});
