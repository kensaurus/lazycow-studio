/**
 * FILE: test/lines.test.mjs
 * PURPOSE: On-screen words break between phrases into even lines, and never inside a word.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { inLines, phrasesOf } from "../src/lines.mjs";

const em = (s) => [...s.replace(/\*/g, "")].reduce((t, c) => t + (c > "\u2fff" ? 1 : c === " " ? 0.3 : 0.56), 0);

test("words that fit stay on their line, as they were written", () => {
  for (const s of ["ゆでてください。", "山では、いつもよりすこし長めに、", "いつもの時間なのに、\n*まだゆるい*？", "Wait a little."]) assert.equal(inLines(s, 16.6, em), s);
});

test("a long line ends between phrases, and the lines are about even", () => {
  for (const s of ["はく息の水分がテントの内側で冷えて、細かい氷の粒になります。", "Your breath freezes on the inside of the tent and falls down as snow."]) {
    const got = inLines(s, 16.6, em).split("\n"), pieces = phrasesOf(s);
    assert.equal(got.join("").replace(/ /g, ""), s.replace(/ /g, ""), "no letter is lost");
    assert.ok(got.length > 1 && got.length <= Math.ceil(em(s) / 16.6) + 1);
    const ends = new Set(pieces.map((_, i) => pieces.slice(0, i + 1).join("").replace(/ /g, "").length));
    let at = 0; for (const line of got) { assert.ok(em(line) <= 16.6, line); at += line.replace(/ /g, "").length; assert.ok(ends.has(at), `${line} ends inside a word`); }
    assert.ok(Math.min(...got.map(em)) > 4, "no word alone on a line");
  }
});

test("the marks around a word are not counted, and stay", () => {
  const got = inLines("テントの中の*小さな雪*は、朝いちばんに落ちてきます", 12, em);
  assert.equal(got.replace(/\n/g, ""), "テントの中の*小さな雪*は、朝いちばんに落ちてきます"); assert.match(got, /\n/);
});

test("Thai has no spaces: a line ends between words, and a small ending stays with its word", () => {
  assert.deepEqual(phrasesOf("ขอบคุณค่ะวันนี้อากาศดี"), ["ขอบคุณค่ะ", "วันนี้", "อากาศ", "ดี"]);
  const got = inLines("ขอบคุณค่ะวันนี้อากาศดีมาก", 8, (s) => [...s].filter((c) => !/\p{M}/u.test(c)).length * 0.56).split("\n");
  assert.equal(got.join(""), "ขอบคุณค่ะวันนี้อากาศดีมาก"); assert.equal(got.length, 2);
});
