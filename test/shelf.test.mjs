/*
 * FILE: test/shelf.test.mjs
 * PURPOSE: Two projects of one program keep a reel's cut clips apart, also when the reels have the same name.
 * OVERVIEW: The mark is the one py/studio/config.py writes (py/tests/test_shelf.py holds the same value); the move at start
 *           takes only what is surely this project's.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { shelfPrefix, shelveOld } from "../server/shelf.mjs";

test("only the main project uses a reel's name alone, and the mark is the one the render writes", () => {
  assert.equal(shelfPrefix("e:\\Studio\\data\\", "E:/studio/data"), "");
  assert.equal(shelfPrefix("E:\\projects\\cafe\\data", "E:/studio/data"), "p82796b-");
  assert.equal(shelfPrefix("E:/projects//./cafe/data/", "E:/studio/data"), "p82796b-");
  assert.notEqual(shelfPrefix("E:/projects/inn/data", "E:/studio/data"), shelfPrefix("E:/projects/cafe/data", "E:/studio/data"));
});

test("a project's earlier clips move under its mark; a name the main project has, too, stays", () => {
  const root = mkdtempSync(join(tmpdir(), "lazycow-shelf-"));
  try {
    const main = join(root, "data"), cafe = join(root, "cafe"), mezz = join(root, "public", "mezz");
    for (const d of [join(main, "renders", "story-both"), join(cafe, "renders", "story-both"), join(cafe, "renders", "story-mine"), join(mezz, "both"), join(mezz, "mine")]) mkdirSync(d, { recursive: true });
    writeFileSync(join(mezz, "mine", "picks.json"), "{}");
    assert.equal(shelveOld(root, main, main), 0, "the main project moves nothing");
    const inn = join(root, "inn");
    mkdirSync(join(inn, "renders", "story-mine"), { recursive: true });
    assert.equal(shelveOld(root, cafe, main, [cafe, inn]), 0, "another project has that name, too");
    assert.equal(shelveOld(root, cafe, main, [cafe]), 1);
    assert.ok(existsSync(join(mezz, `${shelfPrefix(cafe, main)}mine`, "picks.json")) && !existsSync(join(mezz, "mine")) && existsSync(join(mezz, "both")));
    assert.equal(shelveOld(root, cafe, main), 0, "once");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the editor looks for a reel's clips where the render put them", () => {
  const ui = readFileSync("server/ui/js/18-editor.js", "utf8"), core = readFileSync("server/ui/js/00-core.js", "utf8");
  assert.match(core, /MEDIA_MEZZ = `\$\{cfg\.mezz\}\\\\\$\{cfg\.shelf \|\| ""\}`/);
  assert.match(ui, /file\(`\$\{MEDIA_MEZZ\}\$\{reel\.slug\}\\\\/);
});
