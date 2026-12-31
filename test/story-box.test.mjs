/**
 * FILE: test/story-box.test.mjs
 * PURPOSE: Story boxes in the server and on the page (docs/story-boxes.md): the box that comes with the studio is offered as the file
 *          it is, looking saves nothing, and a refusal is a plain 400 with a code the page has words for.
 * OVERVIEW: The route with a stand-in for Python, then the page's own words against py/studio/storybox.py. The window itself is in
 *           test/browser-story-box.test.mjs, what a box may hold in py/tests/test_storybox.py.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { wordsRoutes } from "../server/routes/words.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const WINTER = readFileSync(new URL("../shared/story-boxes/winter-cafe.json", import.meta.url), "utf8");
const PAGE = readFileSync(new URL("../server/ui/js/75-story-box.js", import.meta.url), "utf8");

/** Asks the route; `asked` is what reached Python. */
async function call(method, path, sent, answer = {}) {
  const asked = [], out = {};
  const handle = wordsRoutes({ ROOT, ask: async (r) => { asked.push(r); return answer; }, body: async () => sent, send: (_res, status, json) => { Object.assign(out, { status, json }); return true; } });
  assert.equal(await handle({ method, headers: {} }, {}, new URL(path, "http://127.0.0.1")), true);
  return { ...out, asked };
}

test("the box that comes with the studio is offered as the file it is", async () => {
  const { status, json } = await call("GET", "/api/themes/box");
  assert.equal(status, 200);
  const winter = json.boxes.find((b) => b.id === "winter-cafe");
  assert.equal(winter.stories, 8); assert.equal(winter.text, WINTER); assert.ok(winter.name.en && winter.name.ja);
});

test("without ticks a box is only looked at; with ticks it is added; no other field reaches Python", async () => {
  const look = await call("POST", "/api/themes/box", { text: WINTER, lang: "ja", dir: "C:/x" }, { stories: [] });
  assert.deepEqual(look.asked, [{ cmd: "box_look", text: WINTER, lang: "ja" }]);
  const add = await call("POST", "/api/themes/box", { text: WINTER, picks: [0, 2], lang: "fr" }, { added: [], left: [] });
  assert.deepEqual(add.asked, [{ cmd: "box_add", text: WINTER, picks: [0, 2], lang: "en" }]);
  const save = await call("POST", "/api/themes/box/save", { keys: ["soup"], name: "Soup" }, { stories: 1 });
  assert.deepEqual(save.asked, [{ cmd: "box_save", keys: ["soup"], name: "Soup", place: "", season: "" }]);
});

test("a box this studio cannot open is a 400 with its reason", async () => {
  const { status, json } = await call("POST", "/api/themes/box", { text: "x" }, { refused: { code: "newer", says: "Update Lazycow." } });
  assert.equal(status, 400); assert.equal(json.code, "newer"); assert.equal(json.error, "Update Lazycow.");
});

test("the drawings are one small file, and a box has no place for a picture", () => {
  const png = readFileSync(new URL("../server/brand/story-shots.png", import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [8 * 45, 5 * 75]);
  assert.ok(png.length < 12_000, `${png.length} bytes`);
  assert.doesNotMatch(WINTER, /png|svg|drawn|data:|https?:/i);
});

test("the page has its own words, in both languages, for every reason a box or a story is refused", () => {
  const py = readFileSync(new URL("../py/studio/storybox.py", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const keys = (name) => [...py.slice(py.indexOf(`\n${name} = {`)).split("\n}")[0].split(/\n\n/)[0].matchAll(/"([a-z_]+)": f?"/g)].map((m) => m[1]);
  const codes = keys("SAYS"), fields = keys("FIELDS");
  assert.ok(codes.length >= 20 && fields.length === 6, `${codes.length} codes, ${fields.length} fields`);
  for (const k of [...codes.map((c) => `bx.no.${c}`), ...fields.map((f) => `bx.f.${f}`)]) assert.equal(PAGE.split(`"${k}": "`).length - 1, 2, k);
});
