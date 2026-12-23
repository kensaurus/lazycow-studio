/**
 * FILE: test/lessons.test.mjs
 * PURPOSE: Home names the newest change the loop applied and why (30 Nov 2026), not "N lessons applied this week":
 *          server/lessons.mjs newestLesson reads <data>/lessons.jsonl, /api/loop sends it as `lesson`, and the strip shows
 *          one sentence (server/ui/js/24-pace.js paceLessonHtml). The four stages read Film, Make & approve, See and Next (named by what each tile shows).
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { newestLesson } from "../server/lessons.mjs";
import { serverSource } from "./fixtures/server-source.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const line = (o) => JSON.stringify(o);

test("the newest applied change is the last good line; explore turns and junk are passed over", () => {
  const text = [
    line({ at: "2026-11-27T10:00:00+09:00", kind: "retired", ja: "山で働く。", kind_of: "hook" }),
    line({ at: "2026-11-28T10:00:00+09:00", kind: "reel", slug: "office-1128", mode: "learned", why: "Learned: the Punch look did about 1.4× a typical post (12 posts).", whyJa: "学習：Punch の見た目は約1.4倍（12件）。", picks: { look: "punch" }, by: "auto" }),
    line({ at: "2026-11-29T10:00:00+09:00", kind: "reel", slug: "night-1129", mode: "explore", why: "Trying something new." }),
    "{not json",
    line({ at: "not a time", kind: "reel", mode: "learned" }),
    "",
  ].join("\n");
  assert.deepEqual(newestLesson(text), { at: "2026-11-28T10:00:00+09:00", kind: "reel", slug: "office-1128", mode: "learned",
    why: "Learned: the Punch look did about 1.4× a typical post (12 posts).", whyJa: "学習：Punch の見た目は約1.4倍（12件）。", picks: { look: "punch" } });
  const hour = line({ at: "2026-11-30T09:00:00Z", kind: "test-hour", slug: "fire-1130", network: "youtube", when: "2026-12-02T12:00:00Z", usual: "19:00" });
  assert.equal(newestLesson(text + "\n" + hour).kind, "test-hour");
  assert.equal(newestLesson(""), null);
  assert.equal(newestLesson(line({ at: "2026-11-29T10:00:00Z", kind: "reel", mode: "random" })), null, "a random reel is no lesson");
});

test("Home shows one sentence, not a count, and the stages are renamed in English and Japanese", () => {
  const server = serverSource(), strip = read("../server/ui/js/03-loop-reels.js"), pace = read("../server/ui/js/24-pace.js");
  assert.match(server, /lesson: lastLesson\(\)/);
  assert.doesNotMatch(server, /lessonsWeek/);
  assert.match(strip, /paceLessonText\(LPA\.loop\?\.lesson\)/);
  assert.doesNotMatch(strip, /lpa_a\.a\.lessons/);
  assert.match(pace, /"lpa_a\.plan": "Film", "lpa_a\.do": "Make & approve", "lpa_a\.check": "See", "lpa_a\.act": "Next"/);
  assert.match(pace, /"lpa_a\.plan": "撮る", "lpa_a\.do": "作って承認", "lpa_a\.check": "見る", "lpa_a\.act": "次へ"/);
});
