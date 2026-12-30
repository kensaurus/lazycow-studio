/**
 * FILE: test/previous.test.mjs
 * PURPOSE: The old copy of an approved video that is made again (server/previous.mjs): kept, shown only beside a newer one, bounded.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { keepPrevious, previousOf } from "../server/previous.mjs";

const yes = async () => true;
function studio(t) {
  const data = mkdtempSync(join(tmpdir(), "lazycow-prev-")); t.after(() => rmSync(data, { recursive: true, force: true }));
  const film = (slug, text) => { const d = join(data, "renders", `story-${slug}`); mkdirSync(d, { recursive: true }); writeFileSync(join(d, `${slug}_9x16.mp4`), text); writeFileSync(join(d, "hook.jpg"), `p-${text}`); };
  return { data, film };
}

test("the approved video stays as the old one, and is shown once a new one is made", async (t) => {
  const { data, film } = studio(t); film("a", "first");
  assert.equal(await keepPrevious(data, "a", yes), true);
  assert.equal(previousOf(data, "a"), null, "the video did not change yet");
  film("a", "second one");
  assert.equal(readFileSync(previousOf(data, "a").path, "utf8"), "first"); assert.equal(readFileSync(previousOf(data, "a").hook, "utf8"), "p-first");
  assert.equal(await keepPrevious(data, "a", async () => false), false, "made again before a yes: the approved one stays the old one");
  film("a", "a third one"); assert.equal(readFileSync(previousOf(data, "a").path, "utf8"), "first");
});

test("a copy the render overtook is dropped, a reel without a video keeps nothing", async (t) => {
  const { data, film } = studio(t); film("a", "first");
  assert.equal(await keepPrevious(data, "a", async () => { film("a", "new already"); return true; }), false);
  assert.equal(existsSync(join(data, "previous", "a", "part.mp4")), false); assert.equal(previousOf(data, "a"), null);
  assert.equal(await keepPrevious(data, "none", yes), false);
});

test("only so many reels keep an old copy: the oldest go", async (t) => {
  const { data, film } = studio(t);
  for (const s of ["a", "b", "c"]) { film(s, s); await keepPrevious(data, s, yes, 2); await new Promise((r) => setTimeout(r, 5)); }
  assert.deepEqual(readdirSync(join(data, "previous")).sort(), ["b", "c"]);
});
