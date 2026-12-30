/** The sample cafe (server/sample.mjs): its files, its language, and that it starts with every network off. */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { sameName } from "../server/opening.mjs";
import { clipArgs, sampleClips, sampleFiles, sampleMaker } from "../server/sample.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), FROM = join(ROOT, "examples/sample-cafe");
const photos = readdirSync(join(FROM, "photos")).filter((f) => f.endsWith(".jpg"));
const inTemp = async (/** @type {(dir: string) => unknown} */ fn) => { const d = mkdtempSync(join(tmpdir(), "sample-")); try { await fn(d); } finally { rmSync(d, { recursive: true, force: true }); } };
const made = (/** @type {string} */ data, /** @type {string} */ name) => JSON.parse(readFileSync(join(data, name), "utf8"));

test("every photo has its source and its photographer, and the page says how many clips there are", () => {
  const credits = readFileSync(join(FROM, "photos/SOURCES.md"), "utf8");
  for (const f of photos) assert.match(credits, new RegExp(`\`${f}\` \\| \\[.+\\]\\(https://commons\\.wikimedia\\.org/.+\\) \\| \\S+`), f);
  assert.equal(credits.split("\n").filter((l) => l.startsWith("| `")).length, photos.length, "no credit for a photo that is gone");
  assert.equal(photos.length, 10, "the page, the guides and the MCP tool say ten");
});
test("every network is off in the sample, and it makes one reel a day at most", () => inTemp((d) => {
  sampleFiles({ root: ROOT, data: d });
  const nets = made(d, "networks.json"), all = JSON.parse(readFileSync(join(ROOT, "shared/channels.json"), "utf8")).channels.map((/** @type {{id: string}} */ c) => c.id);
  assert.deepEqual([nets.on, nets.off, nets.chrome], [[], all, []]);
  assert.equal(made(d, "autopost.json").drafts.perDay, 1);
}));
test("the reel is written in the language of the page", () => inTemp((d) => {
  sampleFiles({ root: ROOT, data: d, lang: "en" });
  const en = made(d, "themes.json").themes.morning;
  assert.deepEqual(en.hook, { ja: "Coffee,\nmade slowly.", en: "" });
  assert.ok(en.lines.every((/** @type {{ja: string}} */ l) => /^[\x20-\x7e]+$/.test(l.ja)));
  sampleFiles({ root: ROOT, data: d, lang: "ja" });
  assert.match(made(d, "themes.json").themes.morning.hook.ja, /コーヒー/);
}));
test("the sample's three videos each have a title of their own, in both languages", () => inTemp((d) => {
  for (const lang of ["en", "ja"]) {
    sampleFiles({ root: ROOT, data: d, lang });
    const all = Object.values(made(d, "themes.json").themes);
    assert.equal(all.length, 3);
    assert.equal(new Set(all.map((t) => t.hook.ja)).size, 3);
    for (const t of all) assert.ok(t.shots.length >= 5 && t.lines.length === 3 && [t.hook, ...t.lines].every((l) => /[ぁ-ん一-龥]/.test(l.ja) === (lang === "ja")), t.title);
  }
}));
test("neighbouring clips move differently, and each lasts six seconds", () => {
  const one = clipArgs("a.jpg", "a.mp4", 0), two = clipArgs("b.jpg", "b.mp4", 1);
  assert.notEqual(one[one.indexOf("-vf") + 1], two[two.indexOf("-vf") + 1]);
  assert.equal(one[one.indexOf("-frames:v") + 1], "180");
  assert.ok(!one.join(" ").includes("on/d"), "the last frame's number is filled in");
});
test("without ffmpeg it says so", () => inTemp((d) => assert.rejects(sampleClips({ root: ROOT, ffmpeg: join(d, "none.exe"), to: join(d, "out") }), /ffmpeg\) did not start/)));

/* The project is made by the server's own createWorkspace (cut from review.mjs), with clips that need no ffmpeg. */
const server = readFileSync(join(ROOT, "server/review.mjs"), "utf8").replace(/\r\n/g, "\n");
function studio(/** @type {string} */ home, over = {}) {
  const cut = (/** @type {string} */ name) => { const at = server.indexOf(`function ${name}(`); return server.slice(at, server.indexOf("\n}", at) + 2); };
  const src = ["readWorkspaces", "createWorkspace", "forgetWorkspace"].map(cut).join("\n"), file = join(home, "workspaces.json");
  const list = () => { try { return JSON.parse(readFileSync(file, "utf8")).list; } catch { return []; } };
  const env = { cleanName: (/** @type {string} */ s) => s, sameName, workspacesView: () => ({ list: list() ?? [] }), WS_FILE: file, writeWorkspaces: (/** @type {any} */ w) => writeFileSync(file, JSON.stringify(w)), HOME_DIR: home, ROOT, join, resolve,
    existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, AUDIENCE_TZ: "Asia/Tokyo", NET_RX: /./, tierOf: () => "common", WS_COLORS: ["#a16207"], PY: "", TOOLS_DIR: "" };
  const { create, forget } = new Function(...Object.keys(env), `${src}\nreturn { create: createWorkspace, forget: forgetWorkspace };`)(...Object.values(env));
  const clips = async (/** @type {{to: string}} */ { to }) => { mkdirSync(to, { recursive: true }); for (const n of ["a", "b"]) writeFileSync(join(to, `${n}.mp4`), n); return 2; };
  return { create, list, forget, make: sampleMaker({ root: ROOT, ffmpeg: "", home, projects: list, create, clips, ...over }) };
}
test("two presses make one sample, and a later press opens the same one", () => inTemp(async (d) => {
  const s = studio(d), [a, b] = await Promise.all([s.make(), s.make()]);
  assert.equal(a.made, b.made);
  assert.deepEqual([s.list().length, s.list()[0].sample, (await s.make()).fresh], [1, true, false]);
  assert.deepEqual(readdirSync(s.list()[0].env.STUDIO_SOURCE), ["a.mp4", "b.mp4"]);
  assert.ok(!existsSync(join(d, "sample-clips.part")));
}));
test("beside a Sample Cafe of the person's own, the sample takes a free name", () => inTemp(async (d) => {
  const s = studio(d); s.create({ name: "Sample Cafe" });
  assert.equal((await s.make()).name, "Sample Cafe 2");
}));
test("a project taken off the list keeps its files when a new one has its name", () => inTemp(async (d) => {
  const s = studio(d), mine = s.create({ name: "Sample Cafe" }), brand = join(mine.env.STUDIO_DATA, "brand.json");
  writeFileSync(brand, '"my real cafe"');
  s.forget(mine.id);
  assert.notEqual((await s.make()).made, mine.id);
  assert.equal(readFileSync(brand, "utf8"), '"my real cafe"');
}));
test("a project added again by its name comes back as it was, with its own footage folder", () => inTemp((d) => {
  const s = studio(d), shot = join(d, "my videos"); mkdirSync(shot);
  const mine = s.create({ name: "My Shop", networks: ["x"], source: shot, tz: "Europe/Paris" }, null, { back: true }), nets = join(mine.env.STUDIO_DATA, "networks.json");
  writeFileSync(nets, '"as I set them"');
  s.forget(mine.id);
  const { back, ...again } = s.create({ name: "My Shop", networks: ["facebook"] }, null, { back: true });
  assert.deepEqual([back, again, s.list()], [true, mine, [mine]]);
  assert.equal(readFileSync(nets, "utf8"), '"as I set them"');
  assert.throws(() => s.create({ name: "my shop" }, null, { back: true }), (/** @type {any} */ e) => e.code === "name_taken" && e.status === 409, "while it is on the list, a second one of its name is refused");
}));
test("a new project never opens another one's folder, whatever its name is written in", () => inTemp((d) => {
  const s = studio(d), a = s.create({ name: "喫茶こぐま", networks: ["facebook"] }, null, { back: true });
  s.forget(a.id);
  const b = s.create({ name: "旅館やまと", networks: ["x"] }, null, { back: true });
  assert.notEqual(b.env.STUDIO_DATA, a.env.STUDIO_DATA);
  assert.deepEqual([b.back, JSON.parse(readFileSync(join(b.env.STUDIO_DATA, "networks.json"), "utf8")).on], [undefined, ["x"]]);
  assert.equal(s.create({ name: "喫茶こぐま" }, null, { back: true }).id, a.id);
}));
test("a failure part-way leaves no project and no folder, and the next press works", () => inTemp(async (d) => {
  const s = studio(d);
  assert.throws(() => s.create({ name: "Sample Cafe" }, () => { throw new Error("EPERM"); }), /EPERM/);
  assert.deepEqual([s.list(), existsSync(join(d, "projects/sample-cafe"))], [[], false]);
  let first = true;
  const flaky = studio(d, { clips: async (/** @type {{to: string}} */ { to }) => { if (first) { first = false; throw new Error("EBUSY"); } mkdirSync(to, { recursive: true }); writeFileSync(join(to, "a.mp4"), "a"); return 1; } });
  await assert.rejects(flaky.make(), /EBUSY/);
  assert.equal((await flaky.make()).fresh, true);
}));
test("a sample whose clips were deleted gets them back", () => inTemp(async (d) => {
  const s = studio(d), { made } = await s.make(), dir = s.list()[0].env.STUDIO_SOURCE;
  rmSync(dir, { recursive: true });
  assert.deepEqual([(await s.make()).made, readdirSync(dir).length, s.list().length], [made, 2, 1]);
}));
test("a project named Sample does not take the word an agent uses for the sample cafe", () => inTemp((d) => {
  assert.equal(studio(d).create({ name: "Sample" }).id, "sample-2");
}));
test("every new server file is watched for a restart", () => {
  const served = /const SERVED = \[SELF, \.\.\.\[([^\]]+)\]/.exec(server)?.[1] || "";
  for (const f of ["sample.mjs", "counts.mjs", ...readdirSync(join(ROOT, "server/routes")).map((x) => `routes/${x}`)]) assert.ok(served.includes(`"${f}"`), f);
});
