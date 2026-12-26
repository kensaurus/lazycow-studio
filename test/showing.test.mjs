import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../server/ui/js/55-showing.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const pick = (name) => { const a = src.indexOf(`function ${name}(`); return src.slice(a, src.indexOf("\n}\n", a) + 3); };
const { shGroups, shPages, shRoom } = new Function("innerWidth", "innerHeight", `const winH = () => innerHeight;\n${pick("shGroups")}${pick("shPages")}${pick("shRoom")} return { shGroups, shPages, shRoom };`)(1280, 1230);

test("one video at one time is one tile, whatever it goes to", () => {
  const at = "2026-12-26T19:00+09:00";
  const g = shGroups([{ slug: "a", network: "instagram", at }, { slug: "a", network: "youtube", at }, { slug: "b", network: "x", at }, { slug: "a", network: "x", at: "2026-12-27T19:00+09:00" }]);
  assert.deepEqual(g.map((x) => [x.slug, x.posts.length]), [["a", 2], ["b", 1], ["a", 1]]);
  assert.deepEqual(shGroups([{ slug: "a", at }, { slug: "a", at: "x" }], () => "").map((x) => x.posts.length), [2], "Sent: a video is one tile for good");
});

test("no post is lost between pages, a page never holds more than the window, and a day's leaf is never alone", () => {
  for (const leaf of [0, 1]) for (const cap of [2, 3, 5, 10]) {
    const days = [["d1", [1]], ["d2", [2, 3, 4, 5, 6, 7, 8]], ["d3", [9, 10]], ["d4", [11]]], pages = shPages(days, cap, leaf);
    assert.deepEqual(pages.flat().flatMap((d) => d.tiles), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], `cap ${cap}`);
    for (const p of pages) {
      assert.ok(p.reduce((n, d) => n + leaf + d.tiles.length, 0) <= cap, `cap ${cap}`);
      assert.ok(p.every((d) => d.tiles.length), "a leaf with nothing after it");
    }
  }
  assert.deepEqual(shPages([], 10), []);
});

test("the wall is cut to the window", () => {
  assert.deepEqual(shRoom(), { phone: false, cols: 5, rows: 2 });
  assert.equal(shRoom(390, 844).cols, 2);
  assert.equal(shRoom(1440, 900).rows, 1);
  assert.ok(shRoom(2560, 1300).cols > 9);
});

test("a stage without videos shows the cow, and never an empty wall", () => {
  const make = (reels, read = true) => new Function("overviewLoaded", "overview", "thumb", "esc", "roomCowHtml", "fwNextPosts", `${pick("stageHtml")} return stageHtml;`)(read, { reels }, (p) => p, String, () => "COW", () => []);
  const none = make([])({ say: "Nothing" }), full = make(Array.from({ length: 9 }, (_, i) => ({ hook: `h${i}`, updated: i })))({ say: "Nothing" });
  assert.doesNotMatch(make([], false)({ say: "Nothing" }), /COW/, "not before the videos are read");
  assert.match(none, /COW/); assert.doesNotMatch(none, /st-wall/); assert.match(none, /class="st bare/);
  assert.match(full, /st-wall/); assert.equal(full.match(/<img /g).length, 24); assert.doesNotMatch(full, /COW/);
});
