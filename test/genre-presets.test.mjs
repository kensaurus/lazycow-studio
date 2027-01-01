/**
 * FILE: test/genre-presets.test.mjs
 * PURPOSE: Genre presets any project can use (BL-195, shared/genre-presets.json): complete in English and Japanese,
 *          within the theme editor's limits, free of the owner's business (the public export's own word scan) and
 *          shipped with the public repository; served by GET /api/themes/presets and saved by POST
 *          /api/themes/presets/apply; documented in docs/openapi.yaml. The real theme check and the copy guard:
 *          py/tests/test_genre_presets.py.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";
import { serverSource } from "./fixtures/server-source.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const text = read("shared/genre-presets.json");
const { presets } = JSON.parse(text);
const server = serverSource();
const spec = read("docs/openapi.yaml");
const JA = /[\u3040-\u30ff\u3400-\u9fff]/;

test("six genres, each a theme the editor would save, in English and Japanese", () => {
  assert.deepEqual(presets.map((p) => p.id), ["myth", "before", "which", "sound", "take", "note"]);
  for (const p of presets) {
    const t = p.theme, where = p.id;
    assert.match(p.id, /^[a-z][a-z0-9-]{0,23}$/);
    for (const f of ["kind", "about"]) assert.ok(p[f]?.en && JA.test(p[f]?.ja || "") && !JA.test(p[f].en), `${where}: ${f}`);
    for (const lang of ["en", "ja"]) {
      assert.ok(t.title?.[lang] && t.title[lang].length <= 60, `${where}: title.${lang}`);
      assert.ok(t.hook?.[lang] && t.hook[lang].length <= 80, `${where}: hook.${lang}`);
    }
    assert.ok(JA.test(t.hook.ja) && !JA.test(t.hook.en), `${where}: hook languages`);
    assert.ok(t.lines.length >= 1 && t.lines.length <= 6, `${where}: lines`);
    for (const l of t.lines) for (const lang of ["en", "ja"]) assert.ok(l[lang] && l[lang].length <= 80, `${where}: "${l[lang]}"`);
    assert.ok(t.shots.length >= 4 && t.shots.length <= 12 && t.shotsJa.length === t.shots.length, `${where}: shots`);
    assert.ok(t.shots.every((x) => !JA.test(x)) && t.shotsJa.every((x) => JA.test(x)), `${where}: shot languages`);
    for (const x of t.tags) assert.match(x, /^#\S+$/);
    assert.ok(["column", "centre", "lower", "split"].includes(t.style), `${where}: style`);
    assert.ok(read("server/editor.html").includes(`<symbol id="i-${p.icon}"`), `${where}: the page draws the icon ${p.icon}`);
  }
  const make = Object.fromEntries(presets.map((p) => [p.id, p.make]));
  assert.equal(make.sound.music, "off", "just the sound plays no music");
  assert.equal(make.take.cut, "take", "one take is the one-take cut");
  assert.equal(make.note.typeKit, "journal", "the owner's note is handwritten");
});

test("the presets name no one's business, no price and no ranch word, and go out with the public repository", async () => {
  assert.doesNotMatch(text, /[¥$€£]\s?\d|\d\s?(円|yen)\b/i, "no prices");
  const manifest = new URL("../scripts/public-export.json", import.meta.url);
  if (!existsSync(manifest)) return;  // the public repository itself has no export manifest
  // The export's own forbidden-word rules (the owner's business by name, places, ids), not a copy of them here.
  const { loadManifest, scanText } = await import("../scripts/public-export.mjs");
  assert.deepEqual(scanText(text, loadManifest(), "shared/genre-presets.json"), [], "passes the export's word scan");
  const { exclude } = JSON.parse(readFileSync(manifest, "utf8"));
  const globRe = (g) => new RegExp(`^${g.split("**").map((p) => p.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")).join(".*")}$`);
  assert.deepEqual(exclude.filter((g) => globRe(g).test("shared/genre-presets.json")), [], "not excluded from the export");
  // The scan is live for this file: the ranch's own markers (its private overlay, read here so this test never spells
  // one) are not in the presets, and the scan flags them when they are in a preset's words.
  const ranch = new URL("../shared/ranch/brand.json", import.meta.url);
  const markers = existsSync(ranch) ? JSON.parse(readFileSync(ranch, "utf8")).markers || [] : [];
  for (const w of markers) assert.ok(!text.toLowerCase().includes(String(w).toLowerCase()), "no ranch marker in the presets");
  const flagged = markers.filter((w) => scanText(JSON.stringify({ presets: [{ theme: { hook: { ja: `${w}の朝`, en: `${w} today` } } }] }), loadManifest(), "shared/genre-presets.json").length);
  if (markers.length) assert.ok(flagged.length > 0, "the scan flags the ranch's words in this file");
});

test("GET /api/themes/presets reads the file; POST /api/themes/presets/apply checks the id and key before Python", () => {
  assert.match(server, /url\.pathname === "\/api\/themes\/presets"\) \{\s*try \{ return send\(res, 200, \{ presets: JSON\.parse\(readFileSync\(join\(ROOT, "shared", "genre-presets\.json"\), "utf8"\)\)\.presets \|\| \[\] \}\); \}/);
  const apply = server.slice(server.indexOf('url.pathname === "/api/themes/presets/apply"'), server.indexOf('url.pathname === "/api/themes/presets/apply"') + 900);
  assert.match(apply, /if \(!\/\^\[a-z\]\[a-z0-9-\]\{0,23\}\$\/\.test\(String\(b\.id \|\| ""\)\)\) return send\(res, 400/);
  assert.match(apply, /ask\(\{ cmd: "genre_apply", id: b\.id, key: b\.key \|\| null, lang: b\.lang === "ja" \? "ja" : "en" \}\)/);
});

test("Make reels: Start from a story has a Genres tab; one press saves the genre as a theme and makes its first reel", () => {
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
  assert.match(html, /MK\.genresP = api\("\/api\/themes\/presets"\)/);
  assert.match(html, /const cards = genres \? mkGenreCards\(L\) : /, "the gallery's second tab, in the same space (the page does not grow)");
  assert.match(html, /data-mkgenre="\$\{esc\(g\.id\)\}"/);
  const use = /\nasync function mkUseGenre\(id\) \{[\s\S]*?\n\}\n/.exec(html)?.[0] || "";
  assert.ok(use, "mkUseGenre is in the page");
  assert.match(use, /await post\("\/api\/themes\/presets\/apply", \{ id, lang: lang === "ja" \? "ja" : "en" \}\);[\s\S]*await mkTheme\(key\);/);
  const theme = /\nasync function mkTheme\(key\) \{[\s\S]*?\n\}\n/.exec(html)?.[0] || "";
  assert.match(theme, /themes = await api\("\/api\/themes"\);\s*themesChanged\(\);/);
  assert.match(theme, /autoThemes\.add\(key\);[\s\S]{0,400}autopilot\(\[key\]\)/, "ticked, and its first reel made when enough clips fit");
  for (const key of ["sf.tabs", "sf.tab.stories", "sf.tab.genres", "sf.use", "sf.genreslead"]) {
    assert.equal([...html.matchAll(new RegExp(`"${key.replace(/\./g, "\\.")}": "`, "g"))].length, 2, `${key} in English and Japanese`);
  }
});

test("the MCP server's inlined preset ids are the file's (the npm package has no shared/)", () => {
  const mcp = read("server/mcp.mjs");
  const m = /const GENRE_PRESETS = (\[[^\]]*\]);/.exec(mcp);
  assert.ok(m, "GENRE_PRESETS in server/mcp.mjs");
  assert.deepEqual(JSON.parse(m[1]), presets.map((p) => p.id));
  assert.match(mcp, /preset: \{ type: "string", enum: \[\.\.\.STARTER_STORIES, \.\.\.GENRE_PRESETS\],/);
  const st = /const STARTER_STORIES = (\[[^\]]*\]);/.exec(mcp);
  assert.deepEqual(JSON.parse(st[1]), JSON.parse(read("shared/starter-stories.json")).stories.map((s) => s.id), "the starter stories too");
  assert.match(mcp, /studio\("GET", "\/api\/themes\/presets"\)/, "list_themes lists them");
});

test("docs/openapi.yaml documents both routes with the presets' ids", () => {
  for (const op of ["listGenrePresets", "applyGenrePreset"]) assert.match(spec, new RegExp(`operationId: ${op}\\n`));
  const ids = [...spec.matchAll(/id: \{ type: string, enum: \[([^\]]+)\] \}/g)].map((m) => m[1].split(",").map((s) => s.trim())).filter((list) => list.includes(presets[0].id));  // other lists of ids are in there too
  assert.ok(ids.length >= 2);
  for (const list of ids) assert.deepEqual(list, presets.map((p) => p.id));
});
