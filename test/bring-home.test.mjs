/*
 * FILE: test/bring-home.test.mjs
 * PURPOSE: An install from before 0.70 keeps its first project's reels: they move from beside the code to the data folder.
 * OVERVIEW: What is surely the studio's moves, once; the program's own files stay; nothing is overwritten. A second studio, or a
 *           test, started from the same folder with another data folder never takes them.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { bringHome, bringHomeAtStart } from "../server/bring-home.mjs";

/** @param {(at: {root: string, to: Parameters<typeof bringHome>[1], put: (f: string, text?: string) => void}) => void} run */
function inFolder(run) {
  const root = mkdtempSync(join(tmpdir(), "lazycow-home-")), data = join(root, "data");
  const put = (/** @type {string} */ f, text = "x") => { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), text); };
  try {
    run({ root, put, to: { projects: join(data, "projects"), drafts: join(data, "drafts"), ready: join(data, "ready"), words: join(data, "words.json"), renders: join(data, "renders"), networks: ["instagram", "tiktok"] } });
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("reels, words, drafts and approved films move to the data folder, once; the program's own files stay", () => inFolder(({ root, to, put }) => {
  put("package.json", '{"name":"lazycow-studio"}'); put("tsconfig.json", "{ // a comment\n}"); put("glama.json", "[]");
  put("my-first.json", '{"slug":"my-first","beats":[]}'); put("words.json", '{"hooks":["mine"]}');
  put("my-first/instagram/post.txt", "hello"); put("20261201_my-first/tiktok/a.mp4");
  put("docs/instagram.md"); put("server/review.mjs"); put("copied.json", '{"slug":"another-name"}');
  assert.deepEqual(bringHome(root, to).sort(), ["20261201_my-first", "my-first", "my-first.json", "words.json"]);
  assert.equal(readFileSync(join(to.projects, "my-first.json"), "utf8"), '{"slug":"my-first","beats":[]}');
  assert.equal(readFileSync(join(to.drafts, "my-first", "instagram", "post.txt"), "utf8"), "hello");
  assert.ok(existsSync(join(to.ready, "20261201_my-first", "tiktok", "a.mp4")) && existsSync(to.words));
  assert.deepEqual(readdirSync(root).sort(), ["copied.json", "data", "docs", "glama.json", "package.json", "server", "tsconfig.json"]);
  assert.deepEqual(bringHome(root, to), [], "a second start finds nothing");
}));

test("nothing is overwritten, and a folder with anything else in it is not taken for a draft", () => inFolder(({ root, to, put }) => {
  put("cafe.json", '{"slug":"cafe","old":1}'); put("data/projects/cafe.json", '{"slug":"cafe","new":1}');
  put("cafe/instagram/post.txt"); put("cafe/notes.txt", "the person's own");
  put("holiday/instagram/post.txt");  // no reel of that name
  assert.deepEqual(bringHome(root, to), []);
  assert.match(readFileSync(join(to.projects, "cafe.json"), "utf8"), /new/);
  assert.match(readFileSync(join(root, "cafe.json"), "utf8"), /old/);
}));

test("a folder the person chose in .env is left as it is", () => inFolder(({ root, to, put }) => {
  put("my-first.json", '{"slug":"my-first"}'); put("20261201_my-first/tiktok/a.mp4");
  assert.deepEqual(bringHome(root, { ...to, projects: "", drafts: "", ready: "", words: "" }), []);
}));

/** An older install, as `npm run setup` left it: the folders empty in .env, a reel, a draft and an approved film beside the code. */
const older = (/** @type {(f: string, text?: string) => void} */ put) => {
  put("shared/channels.json", '{"channels":[{"id":"instagram"},{"id":"tiktok"}]}');
  put("my-first.json", '{"slug":"my-first"}'); put("words.json", "{}"); put("my-first/instagram/post.txt"); put("20261201_my-first/tiktok/a.mp4");
};

test("a normal start brings them to the data folder that .env names, or to ./data", () => {
  for (const named of ["films", ""]) inFolder(({ root, put }) => {
    older(put);
    const data = join(root, named || "data"), file = { STUDIO_DATA: named && data, STUDIO_PROJECTS: "", STUDIO_DRAFTS: "", STUDIO_READY: "" };
    assert.equal(bringHomeAtStart(root, {}, file).moved.length, 4);
    for (const f of ["projects/my-first.json", "words.json", "drafts/my-first/instagram/post.txt", "ready/20261201_my-first/tiktok/a.mp4"]) assert.ok(existsSync(join(data, f)), f);
  });
});

test("a studio started with another data folder leaves the first project's films where they are", () => inFolder(({ root, put }) => {
  older(put);
  const file = { STUDIO_DATA: join(root, "real"), STUDIO_PROJECTS: "", STUDIO_DRAFTS: "", STUDIO_READY: "" }, before = readdirSync(root).sort();
  assert.deepEqual(bringHomeAtStart(root, { STUDIO_DATA: join(root, "throwaway") }, file).moved, [], "a second studio, or npm test");
  assert.deepEqual(bringHomeAtStart(root, { STUDIO_DATA: join(root, "throwaway") }, {}).moved, [], "the same without a .env, as in Docker");
  assert.deepEqual(readdirSync(root).sort(), before);
  assert.equal(bringHomeAtStart(root, { STUDIO_DATA: file.STUDIO_DATA }, file).moved.length, 4, "the same folder said twice is the first project's");
}));

test("the server moves files only by that rule", () => {
  const server = readFileSync("server/review.mjs", "utf8");
  assert.match(server, /if \(!QUIET && !OVERLAY && !process\.env\.STUDIO_OWN_DIR\)[^\n]*\n?[^\n]*bringHomeAtStart\(ROOT, SHELL_ENV, FILE_ENV_BASE\)/);
  assert.doesNotMatch(server, /bringHome\(/);
});
