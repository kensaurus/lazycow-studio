/**
 * FILE: test/story-formats.test.mjs
 * PURPOSE: Story formats (BL-185, shared/story-formats.json): every format has its look in src/Post.tsx (drawn as
 *          "story-<id>", one 1080x1920 frame a panel, fonts loaded), each sticker format leaves its zone empty, the API
 *          refuses an unknown format and serves the sticker guides, and docs/openapi.yaml lists the same formats.
 *          The words and the cutting are checked in py/tests/test_story_formats.py.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { serverSource } from "./fixtures/server-source.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const { formats, zone } = JSON.parse(read("shared/story-formats.json"));
const post = read("src/Post.tsx");
const server = serverSource();
const spec = read("docs/openapi.yaml");

test("every Story format has its look in Post.tsx, with its fonts, and a sticker format marks its empty zone", () => {
  const looks = post.slice(post.indexOf("const LOOKS: Record<string, React.FC<PostProps>> = {"));
  for (const f of formats) {
    const m = new RegExp(`"story-${f.id}": (Story[A-Za-z]+)`).exec(looks);
    assert.ok(m, `${f.id}: a look in LOOKS`);
    assert.match(post, new RegExp(`\\n  "story-${f.id}": \\[`), `${f.id}: its fonts in USES`);
    const body = post.slice(post.indexOf(`const ${m[1]}: React.FC<PostProps>`), post.indexOf("\n};\n", post.indexOf(`const ${m[1]}: React.FC<PostProps>`)));
    if (f.sticker) assert.match(body, new RegExp(`<Zone p=\\{p\\} kind="${f.sticker.kind}" />`), `${f.id}: its sticker zone is kept`);
    else assert.doesNotMatch(body, /<Zone /, `${f.id}: no empty space for a sticker it does not have`);
  }
  assert.match(post, /const ZONE = \{ x: 140, y: 980, w: 800, h: 260 \};/);
  assert.deepEqual(zone, { x: 140, y: 980, w: 800, h: 260 }, "the drawing's fallback zone is the table's");
});

test("POST /api/stills/make takes a known format only, and the file route serves the sticker guides", () => {
  assert.match(server, /const STORY_FORMATS = \(\(\) => \{ try \{ return JSON\.parse\(readFileSync\(join\(ROOT, "shared", "story-formats\.json"\), "utf8"\)\)\.formats\.map\(\(f\) => f\.id\);/);
  assert.match(server, /if \(!STORY_FORMATS\.includes\(b\.format\)\) return send\(res, 400, \{ error: `format: one of \$\{STORY_FORMATS\.join\(", "\)\}` \}\);\s*args\.push\("--format", b\.format\);/);
  assert.match(server, /\/\^\(\(slide-\\d\{2\}\|guide-\\d\{2\}\|xiaohongshu-\\d\{2\}\|nap-camp-\\d\{2\}\|strip\|story\)\\\.jpg\|story\\\.mp4\|\(xiaohongshu\|nap-camp\)\\\.zip\)\$\/\.test\(f\)/);
});

test("Photo posts: a Format select makes Stories in that format, and a format set shows its Story, frames and sticker note", async () => {
  const { assemblePage } = await import("../server/ui.mjs");
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
  assert.match(html, /<select data-phformat aria-label="\$\{esc\(tr\("sf\.format"\)\)\}"[^>]*>\$\{opt\("", tr\("sf\.carousel"\), phFormat\)\}\$\{\(tpl\?\.formats \|\| \[\]\)\.map/);
  assert.match(html, /\? \{ n: 3, format: phFormat, \.\.\.\(phTheme \? \{ theme: phTheme \} : \{\}\) \}/, "the make button sends the format");
  assert.match(html, /if \(s\.format && !SF_TABS\.includes\(phTab\)\) phTab = "story";/);
  assert.match(html, /\$\{s\.format \? sfNote\(s\) : /);
  assert.match(html, /\(s\.guides \|\| \[\]\)\.map\(\(g\) => `<a class="btn sm" download href="\$\{phFile\(s, g\)\}" data-kind="send">/, "the guides can be downloaded");
  for (const key of ["sf.format", "sf.carousel", "sf.formattip", "sf.make", "sf.frames", "sf.auto"]) {
    assert.equal([...html.matchAll(new RegExp(`"${key.replace(".", "\\.")}": "`, "g"))].length, 2, `${key} in English and Japanese`);
  }
});

test("the MCP server's inlined formats are the table's (the npm package has no shared/)", () => {
  const mcp = read("server/mcp.mjs");
  const m = /const STORY_FORMATS = (\[[^\]]*\]);/.exec(mcp);
  assert.ok(m, "STORY_FORMATS in server/mcp.mjs");
  assert.deepEqual(JSON.parse(m[1]), formats.map((f) => f.id));
  assert.match(mcp, /storyFormat: \{ type: "string", enum: STORY_FORMATS,/);
});

test("docs/openapi.yaml lists exactly the formats of the table", () => {
  const m = /format:\n\s+type: string\n\s+enum: \[([^\]]+)\]/.exec(spec);
  assert.ok(m, "the format field of POST /api/stills/make");
  assert.deepEqual(m[1].split(",").map((s) => s.trim()), formats.map((f) => f.id));
});
