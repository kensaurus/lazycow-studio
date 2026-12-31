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
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { STYLES, lineBox, storyLayout, inside, uprightUnits } from "../shared/story-layout.mjs";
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

test("a short number in a line set top to bottom stands upright; a long one stays as it was", () => {
  // 31 Dec 2026: "21日で、ここまで変わる。" stood with its 21 lying on its side. The first mend also stood every digit of
  // 標高1,444m up, one under the other, with its comma lying down: `up` is said here, for the whole number, and never asked again.
  const shows = (line, vertical = true) => uprightUnits(line, vertical).map((u) => (u.up ? `[${u.t}]` : u.t)).join("");
  for (const [line, want] of [["21日で", "[21]日で"], ["朝5時", "朝[5]時"], ["14:45", "[14]:[45]"], ["12月10日〜30日", "[12]月[10]日〜[30]日"]]) assert.equal(shows(line), want);
  for (const line of ["標高1444m", "標高1,444mで。", "100Mbps", "2025年", "14.9", "5km", "Wi-Fi6E", "２１日", "", "👩‍🌾と"]) {
    assert.equal(shows(line), line, `${line} is not touched`);
    assert.deepEqual(uprightUnits(line, true).map((u) => u.t), [...line]);
  }
  assert.equal(shows("21日で", false), "21日で", "nothing changes in a line from left to right");
  const at = (line) => storyLayout(1080, 1920, [line], "split").hook.h / storyLayout(1080, 1920, [line], "split").hook.font;
  assert.ok(Math.abs(at("21日でここまで変わる。") - at("春日でここまで変わる。")) < 1.2, "the two digits take one place");
});

test("what is drawn: a short number in a place of its own, a long one as plain letters", async () => {
  const own = createRequire(import.meta.url), { build } = createRequire(own.resolve("@remotion/bundler"))("esbuild");
  const { createElement } = own("react"), { renderToStaticMarkup } = own("react-dom/server");
  const out = await build({ entryPoints: [fileURLToPath(new URL("../src/upright.tsx", import.meta.url))], bundle: true, write: false, format: "cjs", platform: "node", external: ["react", "react/jsx-runtime"], jsx: "automatic", logLevel: "silent" });
  const mod = { exports: /** @type {any} */ ({}) };
  new Function("require", "module", "exports", out.outputFiles[0].text)(own, mod, mod.exports);
  const draw = (line) => uprightUnits(line, true).map((u) => renderToStaticMarkup(createElement(mod.exports.Unit, { u }))).join("");
  for (const line of ["標高1,444mで。", "標高1444m", "100Mbps", "2025年", "春日で"]) assert.equal(draw(line), line, "as it was before 31 Dec 2026");
  assert.match(draw("21日で"), /^<span[^>]*>\u3000<span[^>]*horizontal-tb[^>]*>21<\/span><\/span>日で$/);
  assert.equal(draw("朝5時").match(/horizontal-tb/g)?.length, 1);
});
