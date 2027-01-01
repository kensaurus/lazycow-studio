/**
 * FILE: test/looks.test.mjs
 * PURPOSE: The looks and recipes (src/looks.tsx) keep their words in the safe zone and off each other,
 *          and their pure helpers do what the composition relies on.
 * DEPENDENCIES: shared/story-layout.mjs, shared/looks.mjs, shared/reels.json
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { STYLES, abBoxes, checklistBox, chipBoxes, inside, kickerBox, lineBox, meterBox, numeralBox, overlaps, railBox, revealBox, routeBand, splitChips, stampBoxes, storyLayout } from "../shared/story-layout.mjs";
import { REVEAL_SEC, STRIKE_SEC, checklistAt, parseMeter, quizReveal, routePath, routePoints, splitGroups, strikeAt } from "../shared/looks.mjs";

// A neutral sample always; the ranch's real reels too where the ranch overlay is (the owner's checkout).
const read = (u) => JSON.parse(readFileSync(u, "utf8"));
const TABLE = read(new URL("../shared/looks.json", import.meta.url));
const LOOKS = Object.keys(TABLE.looks), RECIPES = Object.keys(TABLE.recipes);
const OWN = new URL("../shared/reels.json", import.meta.url);
const reels = [...read(new URL("./fixtures/reels.sample.json", import.meta.url)), ...(existsSync(OWN) ? read(OWN) : [])];
const canvases = [[1080, 1920], [1080, 1350], [1920, 1080]];
const hooks = [...new Set(reels.map((r) => r.beats.find((b) => b.kind === "hook").ja)), "山で働く。\n冬でも、夜通しでも。", "標高1,444m。"];

test("looks and recipes are the ones the composition draws", () => {
  assert.deepEqual(LOOKS, ["film", "punch", "split", "ember", "whip", "zoom", "ridge", "slats", "iris", "jump", "mono", "pulse", "mix", "spin", "cube", "glitch", "burn", "bars", "window", "print", "steps", "hold", "mirror", "impact", "letters"]);
  assert.deepEqual(RECIPES, ["countdown", "timeline", "pov", "altitude", "report", "myth", "packing", "route", "quiz"]);
  // Each recipe is drawn: Story.tsx branches on its name, and src/looks.tsx's Recipe type lists it.
  const story = readFileSync(new URL("../src/Story.tsx", import.meta.url), "utf8");
  const looks = readFileSync(new URL("../src/looks.tsx", import.meta.url), "utf8");
  const union = /export type Recipe = ([^;]+);/.exec(looks)[1];
  for (const r of RECIPES) {
    assert.match(story, new RegExp(`recipe === "${r}"`), `Story.tsx draws ${r}`);
    assert.match(union, new RegExp(`"${r}"`), `Recipe type has ${r}`);
  }
});

test("kicker, countdown number, rail, meter and chips stay in the safe zone on every canvas and style", () => {
  for (const ja of hooks) {
    for (const [w, h] of canvases) {
      for (const style of STYLES) {
        const L = storyLayout(w, h, ja.split("\n"), style);
        const boxes = { kicker: kickerBox(L), rail: railBox(L), meter: meterBox(L) };
        for (const side of [undefined, "left", "right"]) boxes[`numeral-${side}`] = numeralBox(L, side);
        chipBoxes(L, w, h).forEach((b, i) => { boxes[`chip${i}`] = b; });
        for (const [name, b] of Object.entries(boxes)) assert.ok(inside(b, L.safe), `${w}x${h} ${style} ${name} ${JSON.stringify(b)} (${ja})`);
      }
    }
  }
});

test("the kicker never covers the headline, and the number and rail never cover a line", () => {
  for (const ja of hooks) {
    for (const [w, h] of canvases) {
      for (const style of STYLES) {
        const L = storyLayout(w, h, ja.split("\n"), style);
        const K = kickerBox(L);
        assert.ok(!overlaps(K, L.hook) && !overlaps(K, L.hookEn), `${w}x${h} ${style} kicker on the hook (${ja})`);
        for (const side of [undefined, "left", "right"]) {
          assert.ok(!overlaps(numeralBox(L, side), lineBox(L, side)), `${w}x${h} ${style} ${side} number on its line`);
          assert.ok(!overlaps(railBox(L), lineBox(L, side)), `${w}x${h} ${style} ${side} rail on a line`);
        }
      }
    }
  }
});

test("the altitude counter reads its number from the approved line", () => {
  assert.deepEqual(parseMeter("標高1,444m。"), { label: "標高", value: 1444, unit: "m" });
  assert.deepEqual(parseMeter("標高1,444m、\n100Mbpsの光回線。"), { label: "標高", value: 1444, unit: "m" });
  assert.equal(parseMeter("不便だからこそ、\n景色がいい。"), null);
});

test("split pairs every shot once and leaves the last alone under the end card", () => {
  assert.deepEqual(splitGroups(9), [[0, 1], [2, 3], [4, 5], [6, 7], [8]]);
  assert.deepEqual(splitGroups(6), [[0, 1], [2, 3], [4], [5]]);
  assert.deepEqual(splitGroups(1), [[0]]);
  for (const n of [4, 5, 7, 8, 9, 14]) assert.deepEqual(splitGroups(n).flat(), [...Array(n).keys()]);
});

/* ---- the genre recipes of 29 Nov 2026 (report, myth, packing, route, quiz) ---- */

const ITEMS = ["寝るのは、\n自分の車かテント。", "夜のフィールドには、\n照明がひとつもない。", "駐車場は、\n1晩に5台まで。", "来る前に、\n買い物を。", "いらないもの：\nポケットWi-Fi。"];

test("the report stamp, the checklist, the A/B badges and the reveal stay in the safe zone and off the words", () => {
  for (const ja of hooks) {
    for (const [w, h] of canvases) {
      for (const style of STYLES) {
        const L = storyLayout(w, h, ja.split("\n"), style);
        const at = `${w}x${h} ${style} (${ja})`;
        const S = stampBoxes(L);
        assert.ok(inside(S.hook, L.safe) && inside(S.lines, L.safe), `${at} stamp outside the safe zone`);
        assert.ok(!overlaps(S.hook, L.hook) && !overlaps(S.hook, L.hookEn), `${at} stamp on the headline`);
        for (const side of [undefined, "left", "right"]) assert.ok(!overlaps(S.lines, lineBox(L, side)), `${at} stamp on a ${side} line`);
        for (const n of [2, 3, 4, 5]) assert.ok(inside(checklistBox(L, ITEMS.slice(0, n)), L.safe), `${at} checklist of ${n}`);
        const ab = abBoxes(L, w, h), chips = chipBoxes(L, w, h), R = revealBox(L, w, h);
        assert.ok(inside(R, L.safe), `${at} reveal`);
        for (const b of ab) {
          assert.ok(inside(b, L.safe), `${at} badge ${JSON.stringify(b)}`);
          assert.ok(!chips.some((c) => overlaps(b, c)) && !overlaps(b, R), `${at} badge on a chip or the reveal`);
        }
        assert.ok(!chips.some((c) => overlaps(c, R)), `${at} chip on the reveal`);
      }
    }
  }
});

test("the split look's chips never double a field report's stamp, and never sit on the headline or on rows that stay", () => {
  const rows = ["レストランも\n店員もいません。", "近くにコンビニはない。\n買い物は来る前に。", "ライトを忘れずに。"];
  let waited = 0, hidden = 0;
  for (const ja of hooks) for (const [w, h] of canvases) for (const style of STYLES) {
    const L = storyLayout(w, h, ja.split("\n"), style), chips = chipBoxes(L, w, h), at = `${w}x${h} ${style} (${ja})`;
    assert.equal(splitChips(L, w, h, { recipe: "report" }).show, false, `${at}: the report's stamp already says the date`);
    const plain = splitChips(L, w, h), stacked = splitChips(L, w, h, { rows });
    assert.equal(plain.show, true, at);
    assert.equal(plain.afterHook, chips.some((c) => overlaps(c, L.hook)), `${at} waits for the headline`);
    assert.equal(stacked.show, !chips.some((c) => overlaps(c, checklistBox(L, rows))), `${at} rows`);
    waited += plain.afterHook; hidden += !stacked.show;
  }
  assert.ok(waited > 0 && hidden > 0, "the cases this guards do happen");
});

test("a long checklist shrinks its type to fit instead of leaving the safe zone", () => {
  const L = storyLayout(1920, 1080, ["山奥は、", "ネットが遅い？"], "centre");
  const two = checklistBox(L, ITEMS.slice(0, 2));
  const five = checklistBox(L, ITEMS);
  assert.ok(five.font <= two.font && five.font >= 30, JSON.stringify({ two: two.font, five: five.font }));
  assert.ok(five.h <= (L.safe.bottom - L.safe.y) * 0.66 + 1 && inside(five, L.safe));
  assert.ok(five.flat.every(Boolean), "on a wide canvas each line reads across on one row");
});

test("the myth strikes its headline at 2.5 s, never after it has left (same rule as py/studio/staging.py strike_at)", () => {
  assert.equal(STRIKE_SEC, 2.5);
  assert.equal(strikeAt({ startSec: 0, endSec: 3.4 }), 2.5);
  assert.equal(strikeAt({ startSec: 0, endSec: 2.0 }), 1.2);
  assert.equal(strikeAt({ startSec: 0.5, endSec: 0.9 }), 0.5);
});

test("which-one reveals in the last two seconds before the end card; the checklist keeps every line until it", () => {
  const beats = [{ kind: "hook", startSec: 0 }, { kind: "line", startSec: 3.7 }, { kind: "line", startSec: 7.3 }, { kind: "end", startSec: 15.6 }];
  assert.equal(REVEAL_SEC, 2);
  assert.deepEqual(quizReveal(beats, 18.6), { from: 13.6, to: 15.6 });
  assert.deepEqual(quizReveal([{ kind: "hook", startSec: 0 }], 10), { from: 8, to: 10 });
  assert.equal(checklistAt(beats, 2).length, 0);
  assert.equal(checklistAt(beats, 4).length, 1);
  assert.equal(checklistAt(beats, 15).length, 2);  // the first line stays after the second arrives
  assert.equal(checklistAt(beats, 15.6).length, 0);  // the end card has the frame
});

test("the route line climbs through the part of the frame the lines leave free, the same each render", () => {
  for (const [w, h] of canvases) {
    for (const style of STYLES) {
      const L = storyLayout(w, h, ["標高1,444m。"], style);
      const band = routeBand(L);
      const pts = routePoints(band, "clips/a.mp4");
      assert.deepEqual(pts, routePoints(band, "clips/a.mp4"));
      assert.notDeepEqual(pts, routePoints(band, "clips/b.mp4"));
      const at = `${w}x${h} ${style}`;
      assert.ok(band.bottom - band.top >= (L.safe.bottom - L.safe.y) * 0.3, `${at}: room to climb ${JSON.stringify(band)}`);
      for (const p of pts) {
        assert.ok(inside({ x: p.x, y: p.y, w: 1, h: 1 }, L.safe), `${at} ${JSON.stringify(p)}`);
        for (const side of [undefined, "left", "right"]) assert.ok(!overlaps({ x: p.x - 6, y: p.y - 6, w: 12, h: 12 }, lineBox(L, side)), `${at}: on a line`);
      }
      assert.ok(pts[0].y > pts[pts.length - 1].y, `${at}: it climbs`);
      assert.match(routePath(pts), /^M [\d.]+ [\d.]+( C [-\d. ]+)+$/);
    }
  }
});

test("a video left without a push still gets its look's speed ramp, and a print of it lies still (BL-073)", () => {
  const looks = readFileSync(new URL("../src/looks.tsx", import.meta.url), "utf8");
  const src = /const ramps = \(shot: Shot, frames: number\) => (.*);/.exec(looks)?.[1];
  assert.ok(src, "ramps in src/looks.tsx");
  const ramps = new Function("shot", "frames", `return ${src};`);
  assert.equal(ramps({ push: 0, plain: "video" }, 60), true);
  assert.equal(ramps({ push: 0.04 }, 60), true, "a reel made before, unchanged");
  for (const shot of [{ push: 0 }, { push: 0.09 }, { push: 0, plain: "photo" }]) assert.equal(ramps(shot, 60), false);
  assert.equal(ramps({ push: 0, plain: "video" }, 30), false, "too short to ramp");
  assert.match(looks, /\[1, shot\.plain \? 1 : 1\.06\]/, "Print");
});
