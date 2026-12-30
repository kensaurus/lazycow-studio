/**
 * FILE: test/one-prompt.test.mjs
 * PURPOSE: One prompt setup keeps the promises of docs/one-prompt-standard.md: an agent proposes, a person presses once, one
 *          undo, and nothing that signs in, spends, approves, posts or deletes can be proposed.
 * OVERVIEW: createSetup() against settings held in memory, then its routes.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createSetup, SETTINGS, SetupError, YOURS } from "../server/setup.mjs";
import { keepTimeZone, zoneKept } from "../server/routes/settings.mjs";
import { setupRoutes } from "../server/routes/setup.mjs";

const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A studio in memory: `store` is every setting's value, `wrote` the order they were written in. */
function studio({ fail = {}, fixed = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "lazycow-op-")); dirs.push(dir);
  const store = { "project.name": "Kumo", "project.about": "", "project.link": "", "project.hashtags": [], "project.handle": "", "project.nameEn": "", "project.place": null, "project.banned": [], "project.noPrices": false,
    "project.timezone": "Asia/Tokyo", "page.level": "simple", networks: ["youtube", "tiktok"], "plan.on": true, "plan.hour": 9, "plan.aheadDays": 14, "plan.themeDays": 3, "plan.tiktokPerDay": 1,
    "drafts.on": true, "drafts.perDay": 2, "drafts.queueDays": 14, "learn.steer": true, "learn.explore": 30, "goals.on": true, "goals.film": null, "goals.make": null, "goals.post": null, "goals.filmDay": null };
  const added = { themes: { cafe: { title: "Coffee" } }, folders: ["/films/old"] }, wrote = [];
  const facts = async () => structuredClone({ now: store, fixed: fixed ? ["project.name"] : [], networks: [["youtube", "YouTube"], ["tiktok", "TikTok"], ["bluesky", "Bluesky"]].map(([id, name]) => ({ id, name })), presets: [{ id: "cafe", what: "Cafe" }, { id: "myth", what: "A common myth" }],
    themes: added.themes, folders: added.folders, today: "2026-12-29" });
  const write = async (set, to) => {
    if (fail[set]) throw new Error(fail[set]);
    wrote.push(set);
    if (set === "theme.add") { const key = to.key || "own-1"; added.themes[key] = { title: to.title }; return { key }; }
    if (set === "theme.preset") { added.themes[to] = { title: to }; return { key: to }; }
    if (set === "footage.folder") { added.folders.push(to); return { path: to }; }
    store[set] = to;
  };
  const remove = async (set, made) => { wrote.push(`-${set}`); if (set === "footage.folder") added.folders = added.folders.filter((x) => x !== made.path); else delete added.themes[made.key]; };
  const check = async (set, to) => { if (set === "footage.folder" && !to.startsWith("/films")) throw new Error("There is no folder there."); return to; };
  const make = () => createSetup({ file: join(dir, "setup.json"), facts, write, remove, check });
  return { dir, store, added, wrote, setup: make(), again: make };
}
const plan = (changes, more = {}) => ({ wish: "I run a small cafe", changes, ...more });
const no = (p, rx) => assert.rejects(p, (e) => e instanceof SetupError && rx.test(e.message));

test("nothing that signs in, spends, approves, posts or deletes can be proposed", () => {
  for (const id of Object.keys(SETTINGS)) assert.doesNotMatch(id, /key|token|password|secret|cap|budget|usd|approve|publish|delete|remove|account|chrome|share|door|credit|consent/i, id);
  assert.ok(["accounts", "keys", "review"].every((id) => YOURS.some((y) => y.id === id && y.page.startsWith("#/"))));
  for (const [id, s] of Object.entries(SETTINGS)) assert.ok(s.what.en && s.what.ja && s.does.en && s.type && s.group, id);
});

test("a proposal changes nothing until a person presses; then every row is set", async () => {
  const s = studio();
  const { plan: p } = await s.setup.propose(plan([{ set: "project.name", to: "Cafe Kumo", why: "You said so" }, { set: "goals.make", to: 2 }, { set: "theme.preset", to: "cafe" }]), "Cursor");
  assert.deepEqual(s.wrote, []);
  assert.deepEqual(p.rows.map((r) => [r.set, r.was, r.to]), [["project.name", "Kumo", "Cafe Kumo"], ["goals.make", null, 2], ["theme.preset", null, "cafe"]]);
  assert.equal(p.by, "Cursor");
  assert.equal(s.again().state().waiting.id, p.id, "it waits through a restart");
  const { last, waiting } = await s.setup.apply(p.id);
  assert.equal(waiting, null);
  assert.deepEqual(last.rows.map((r) => r.state), ["set", "set", "set"]);
  assert.equal(s.store["project.name"], "Cafe Kumo");
});

test("one bad value refuses the whole plan and names the setting", async () => {
  const s = studio();
  const good = { set: "project.name", to: "Cafe Kumo" };
  for (const [bad, rx] of [
    [{ set: "plan.hour", to: 25 }, /plan\.hour.*0.*23/], [{ set: "plan.hour", to: "nine" }, /plan\.hour/], [{ set: "ai_total_cap_usd", to: 500 }, /ai_total_cap_usd.*not/], [{ set: "__proto__", to: 1 }, /not/],
    [{ set: "networks", to: ["myspace"] }, /networks.*myspace/], [{ set: "project.link", to: "javascript:alert(1)" }, /project\.link/], [{ set: "project.timezone", to: "Mars/Base" }, /project\.timezone/],
    [{ set: "project.about", to: "sk-ant-api03-abcdefghijklmnop" }, /key/i], [{ set: "footage.folder", to: "/nowhere" }, /footage\.folder.*no folder/], [{ set: "goals.filmDay", to: { day: "2026-12-01", time: "09:00" } }, /goals\.filmDay/],
    [{ set: "theme.preset", to: "nope" }, /theme\.preset/], [{ set: "plan.on", to: "yes" }, /plan\.on/], [{ set: "project.name", to: "Two" }, /twice/],
  ]) await no(s.setup.propose(plan([good, bad])), rx);
  await no(s.setup.propose(plan([])), /changes/);
  await no(s.setup.propose({ changes: [good] }), /wish/);
  await no(s.setup.propose(plan([good], { questions: Array(4).fill({ ask: "?" }) })), /three/);
  assert.equal(s.setup.state().waiting, null);
  assert.deepEqual(s.wrote, []);
  const fixed = studio({ fixed: true });
  await no(fixed.setup.propose(plan([good])), /fixed/);
});

test("what is so already is no change, and a plan of only that says so", async () => {
  const s = studio();
  const { plan: p, same } = await s.setup.propose(plan([{ set: "plan.hour", to: 9 }, { set: "plan.aheadDays", to: 7 }, { set: "networks", to: ["tiktok", "youtube"] }]));
  assert.deepEqual(p.rows.map((r) => r.set), ["plan.aheadDays"]);
  assert.deepEqual(same, ["plan.hour", "networks"]);
  await no(s.setup.propose(plan([{ set: "plan.hour", to: 9 }])), /already/);
});

test("a row left out stays; one changed since is skipped; one that fails does not hide the others", async () => {
  const s = studio({ fail: { "plan.hour": "The file is locked." } });
  const { plan: p } = await s.setup.propose(plan([{ set: "project.name", to: "A" }, { set: "project.about", to: "B" }, { set: "plan.hour", to: 8 }, { set: "goals.post", to: 3 }]));
  s.store["project.about"] = "The person wrote this";
  const { last } = await s.setup.apply(p.id, [0, 1, 2]);
  assert.deepEqual(last.rows.map((r) => [r.state, r.problem || ""]), [["set", ""], ["changed", ""], ["failed", "The file is locked."], ["out", ""]]);
  assert.equal(s.store["project.about"], "The person wrote this");
  assert.equal(s.store["goals.post"], null);
});

test("one undo puts back what was set, newest first, and leaves what the person changed since", async () => {
  const s = studio();
  const { plan: p } = await s.setup.propose(plan([{ set: "project.name", to: "A" }, { set: "plan.hour", to: 8 }, { set: "theme.add", to: { hook: "Hi", shots: ["a", "b", "c", "d"] } }, { set: "footage.folder", to: "/films/new" }]));
  await s.setup.apply(p.id);
  assert.ok(s.added.themes["own-1"] && s.added.folders.includes("/films/new"));
  s.store["plan.hour"] = 18;
  const { last } = await s.setup.undo(p.id);
  assert.deepEqual(last.rows.map((r) => r.state), ["back", "kept", "back", "back"]);
  assert.equal(s.store["project.name"], "Kumo");
  assert.equal(s.store["plan.hour"], 18);
  assert.ok(!s.added.themes["own-1"] && !s.added.folders.includes("/films/new") && s.added.folders.includes("/films/old"));
  await no(s.setup.undo(p.id), /undone|nothing/i);
});

test("the time zone goes last, because it restarts the studio, and the result is on file before it", async () => {
  const s = studio();
  const { plan: p } = await s.setup.propose(plan([{ set: "project.timezone", to: "Europe/Paris" }, { set: "project.name", to: "A" }]));
  await s.setup.apply(p.id);
  assert.deepEqual(s.wrote, ["project.name", "project.timezone"]);
  assert.deepEqual(JSON.parse(readFileSync(join(s.dir, "setup.json"), "utf8")).past[0].rows.map((r) => r.state), ["set", "set"]);
});

test("a new plan takes the place of the one that waits; an old id does nothing; pressing twice sets once", async () => {
  const s = studio();
  const a = (await s.setup.propose(plan([{ set: "project.name", to: "A" }]))).plan, b = (await s.setup.propose(plan([{ set: "project.name", to: "B" }]))).plan;
  await no(s.setup.apply(a.id), /not.*waiting|newer/i);
  const twice = await Promise.allSettled([s.setup.apply(b.id), s.setup.apply(b.id)]);
  assert.deepEqual(twice.map((r) => r.status).sort(), ["fulfilled", "rejected"]);
  assert.deepEqual(s.wrote, ["project.name"]);
  const c = (await s.setup.propose(plan([{ set: "project.name", to: "C" }]))).plan;
  assert.equal(s.setup.drop(c.id).waiting, null);
});

test("over HTTP an agent can read and propose; the press is refused to it", async () => {
  const s = studio(), said = [];
  const handle = setupRoutes({ setup: s.setup, body: async (r) => r.body, send: (_res, code, data) => said.push([code, data]), by: (r) => r.headers["x-lazycow-client"] || "" });
  const go = async (method, body, headers = {}) => { assert.equal(await handle({ method, body, headers }, {}, new URL("http://x/api/setup")), true); return said.at(-1); };
  const agent = { "x-lazycow-client": "codex" };
  const [, view] = await go("GET", null, agent);
  assert.ok(view.settings.find((x) => x.id === "plan.hour").now === 9 && view.yours.length && view.waiting === null);
  const [code, { plan: p }] = await go("POST", { action: "propose", ...plan([{ set: "project.name", to: "A" }]) }, agent);
  assert.equal(code, 200);
  for (const action of ["apply", "undo", "drop"]) assert.deepEqual((await go("POST", { action, id: p.id }, agent)).map((x) => x.code || x), [403, "person"]);
  assert.deepEqual(s.wrote, []);
  assert.equal((await go("POST", { action: "apply", id: p.id }))[0], 200);
  assert.equal((await go("POST", { action: "everything" }))[0], 400);
});

test("a folder the studio has already is refused however it is spelled, so an undo never takes it away", async () => {
  const s = studio(); s.added.folders.push("C:\\Films\\Cafe");
  for (const to of ["/films/old/", "/films//old", "/films/x/../old", "c:/films/cafe/", "C:\\Films\\Cafe\\"]) await no(s.setup.propose(plan([{ set: "footage.folder", to }])), /has that folder already/);
  await s.setup.propose(plan([{ set: "footage.folder", to: "/films/Old" }]));  // another folder where capitals count
});

test("the account name is kept as it is saved, so it can be undone", async () => {
  const s = studio(), { plan: p } = await s.setup.propose(plan([{ set: "project.handle", to: " @cafe-kumo! " }]));
  assert.equal(p.rows[0].to, "@cafekumo");
});

test("a plan put away while more of it is checked does not come back", async () => {
  const s = studio(); let go = () => {};
  const setup = createSetup({ file: join(s.dir, "late.json"), facts: s.setup.facts, write: async () => {}, remove: async () => {}, check: (set, to) => (set === "plan.hour" ? new Promise((ok) => { go = () => ok(to); }) : Promise.resolve(to)) });
  const { plan: p } = await setup.propose(plan([{ set: "project.name", to: "Two" }]));
  const late = no(setup.propose({ add: true, changes: [{ set: "plan.hour", to: 20 }] }), /not waiting/);
  await new Promise((ok) => setTimeout(ok, 5)); setup.drop(p.id); go(); await late;
  assert.equal(setup.state().waiting, null);
});

test("a time zone that waits for the restart is the zone now, so an undo before it works", () => {
  const dir = mkdtempSync(join(tmpdir(), "lazycow-tz-")), was = process.env.STUDIO_TZ; dirs.push(dir);
  after(() => { if (was === undefined) delete process.env.STUDIO_TZ; else process.env.STUDIO_TZ = was; });
  process.env.STUDIO_TZ = "Asia/Tokyo"; keepTimeZone("Europe/Rome", { ROOT: dir, ACTIVE_WS: null, readWorkspaces: () => ({}), writeWorkspaces: () => {} });
  assert.equal(zoneKept, "", "a zone set outside the studio goes on counting"); delete process.env.STUDIO_TZ;
  keepTimeZone("Europe/Paris", { ROOT: dir, ACTIVE_WS: null, readWorkspaces: () => ({}), writeWorkspaces: () => {} });
  assert.equal(zoneKept, "Europe/Paris"); assert.match(readFileSync(join(dir, ".env"), "utf8"), /^STUDIO_TZ=Europe\/Paris$/m);
  assert.match(readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8"), /tz = zoneKept \|\| AUDIENCE_TZ/);
});

test("before and after show a value as it is; only a time zone loses its underscore", () => {
  const src = readFileSync(new URL("../server/ui/js/66-one-prompt.js", import.meta.url), "utf8").replace(/\r\n/g, "\n"), fn = /\nfunction spVal\(r, v\) \{[\s\S]*?\n\}\n/.exec(src)?.[0] || "";
  const val = new Function("esc", "tr", `${fn}; return spVal;`)((/** @type {any} */ x) => String(x), (/** @type {string} */ k) => k);
  assert.equal(val({ type: "folder", set: "footage.folder" }, "C:\\my_videos"), "<span>C:\\my_videos</span>");
  assert.equal(val({ type: "link", set: "project.link" }, "https://x.com/my_page"), "<span>https://x.com/my_page</span>");
  assert.equal(val({ type: "timezone", set: "project.timezone" }, "America/New_York"), "<span>America/New York</span>");
});

test("the plan shows a network's name, never the id of its files", () => {
  const src = readFileSync(new URL("../server/ui/js/66-one-prompt.js", import.meta.url), "utf8"), line = /const spNet = .*/.exec(src)?.[0];
  const name = new Function("NET_NAME", "NETS", "chOf", `${line}; return spNet;`)({ youtube: "YouTube Shorts", tiktok: "TikTok" }, [{ id: "tiktok" }, { id: "youtube" }], (/** @type {string} */ n) => (n === "youtube" ? "youtube-shorts" : n));
  assert.deepEqual(["youtube-shorts", "tiktok", "other"].map(name), ["YouTube Shorts", "TikTok", "other"]);
  assert.doesNotMatch(readFileSync(new URL("../server/ui/js/67-canvas.js", import.meta.url), "utf8"), /NET_NAME\[n\] \|\| n/);
});

test("the first screen says how to use your own agent: what to copy, where to paste, who presses, in both languages", () => {
  const src = readFileSync(new URL("../server/ui/js/67-canvas.js", import.meta.url), "utf8");
  assert.match(src, /<details class="cv-own">/); assert.match(src, /data-copy="cvPrompt"/); assert.match(src, /id="cvPrompt" hidden>\$\{esc\(spPrompt\(\)\)\}/);
  for (const k of ["cv.own", "cv.own1", "cv.own2b", "cv.own2", "cv.own3"]) assert.equal(src.split(`"${k}": "`).length - 1, 2, `${k} in English and Japanese`);
});

test("a studio for looking only lets the chat talk, and nothing more", async () => {
  const called = /** @type {string[]} */ ([]), said = /** @type {number[]} */ ([]), note = (/** @type {string} */ n) => () => { called.push(n); return {}; };
  const setup = /** @type {any} */ ({ state: () => ({}), ...Object.fromEntries(["apply", "undo", "drop", "back"].map((n) => [n, note(n)])) }), chat = { open: note("open"), ask: note("ask"), hear: note("say"), here: note("here"), close: note("close") };
  const handle = setupRoutes({ setup, chat, body: async (r) => r.body, send: (_res, code) => said.push(code), guard: () => { throw new SetupError("looking only", "conflict", 409); } });
  for (const action of ["open", "ask", "say", "here", "apply", "undo", "drop", "back"]) await handle({ method: "POST", headers: {}, body: { action, id: "x" } }, null, new URL("http://x/api/setup"));
  assert.deepEqual(called, ["open", "ask", "say"]); assert.deepEqual(said, [200, 200, 200, 409, 409, 409, 409, 409]);
});
