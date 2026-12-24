/**
 * FILE: test/story.test.mjs
 * PURPOSE: Story words stay in the Instagram-safe box on every canvas, and the
 *          reel copy passes the fact guard.
 * DEPENDENCIES: shared/story-layout.mjs, shared/guard.mjs, py/studio/reels.json
 * USAGE: npm test
 * NOTES: reels.json is written by `python -m studio reels --plan`.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { STYLES, lineBox, storyLayout, inside } from "../shared/story-layout.mjs";
import { copyProblems } from "../shared/guard.mjs";

// A neutral sample always; the ranch's real reels too where the ranch overlay is (the owner's checkout).
const read = (u) => JSON.parse(readFileSync(u, "utf8"));
const OWN = new URL("../shared/reels.json", import.meta.url);
const reels = [...read(new URL("./fixtures/reels.sample.json", import.meta.url)), ...(existsSync(OWN) ? read(OWN) : [])];
const canvases = [[1080, 1920], [1080, 1350], [1920, 1080]];

test("hook, line and end card sit in the safe zone for every reel, canvas, style and side", () => {
  for (const reel of reels) {
    const hook = reel.beats.find((b) => b.kind === "hook");
    for (const [w, h] of canvases) {
      for (const style of STYLES) {
        const L = storyLayout(w, h, hook.ja.split("\n"), style);
        for (const name of ["hook", "hookEn", "line", "end"]) {
          assert.ok(inside(L[name], L.safe), `${reel.slug} ${w}x${h} ${style} ${name} ${JSON.stringify(L[name])}`);
        }
        for (const side of [undefined, "left", "right"]) {
          assert.ok(inside(lineBox(L, side), L.safe), `${reel.slug} ${w}x${h} ${style} line ${side}`);
        }
      }
    }
  }
});

test("a headline in Latin letters is set in rows, large, inside the safe zone, and never top to bottom", () => {
  // 22 Dec 2026: the sample cafe opened on a tiny line of turned letters, "Coffee,madeslowly.".
  for (const rows of [["Coffee,", "made slowly."], ["Coffee, made slowly."], ["WOMEN MAKE WAVES"], ["Une journée ici."], ["1"]]) {
    for (const [w, h] of canvases) {
      for (const style of STYLES) {
        const L = storyLayout(w, h, rows, style), at = `${rows.join("/")} ${w}x${h} ${style}`;
        assert.equal(L.vertical, false, at);
        for (const name of ["hook", "hookEn", "line"]) assert.ok(inside(L[name], L.safe), `${at} ${name} ${JSON.stringify(L[name])}`);
      }
    }
  }
  assert.ok(storyLayout(1080, 1920, ["Coffee,", "made slowly."], "split").hook.font >= 92);
  assert.equal(storyLayout(1080, 1920, ["コーヒーは、", "ゆっくり淹れる。"], "split").vertical, true, "Japanese keeps its columns");
  assert.equal(storyLayout(1080, 1920, ["Wi-Fiも、", "ある。"], "column").vertical, true, "and so does a mix");
  assert.match(readFileSync(new URL("../src/Story.tsx", import.meta.url), "utf8"), /whiteSpace: "pre"/, "a space keeps its width");
});

test("a long Japanese line breaks between phrases, never inside a word (24 Dec: コンクリー/ト)", () => {
  const line = readFileSync(new URL("../src/Story.tsx", import.meta.url), "utf8").split('<SpokenText text={beat.ja}')[0].slice(-700);
  assert.match(line, /lang="ja"/);
  assert.match(line, /wordBreak: "auto-phrase"/);
});

test("styles really move the words", () => {
  const spots = new Set(STYLES.map((s) => { const L = storyLayout(1080, 1920, ["不便だからこそ、", "景色がいい。"], s); return `${L.hook.x},${L.hook.y},${L.line.y}`; }));
  assert.equal(spots.size, STYLES.length);
  const L = storyLayout(1080, 1920, undefined, "column");
  assert.ok(lineBox(L, "right").x > lineBox(L, "left").x);
});

test("every on-screen and post line passes the fact guard", () => {
  for (const reel of reels) {
    for (const beat of reel.beats) {
      assert.deepEqual(copyProblems(beat.ja), [], `${reel.slug} ${beat.ja}`);
      assert.deepEqual(copyProblems(beat.en), [], `${reel.slug} ${beat.en}`);
    }
  }
});
