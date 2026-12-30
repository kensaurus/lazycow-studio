/**
 * FILE: test/pull.test.mjs
 * PURPOSE: A script that starts from a question: the routes (server/routes/pulls.mjs) pass on only what they should, and the
 *   page part (server/ui/js/68-pull.js) has words in both languages for every recipe and mark in shared/pulls.json.
 *   What the marks find is py/tests/test_pull.py.
 * USAGE: npm test
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { pullsRoutes } from "../server/routes/pulls.mjs";
import { assemblePage } from "../server/ui.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const pulls = JSON.parse(read("../shared/pulls.json"));
const part = read("../server/ui/js/68-pull.js");
const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));

/** One request through the routes: what Python was asked, and what the page got. */
async function call(method, path, b = {}, ask = async () => ({ fine: true })) {
  const asked = [], out = {};
  const handle = pullsRoutes({ ask: async (q) => { asked.push(q); return ask(q); }, body: async () => b, send: (_res, status, data) => { out.status = status; out.data = data; } });
  out.answered = await handle({ method }, {}, new URL(path, "http://127.0.0.1"));
  return { ...out, asked };
}

test("the routes answer their own paths and leave every other one alone", async () => {
  assert.equal((await call("GET", "/api/pulls?lang=ja")).asked[0].lang, "ja");
  assert.equal((await call("GET", "/api/pulls?lang=xx")).asked[0].lang, "en");
  for (const [m, p] of [["GET", "/api/pulls/script"], ["POST", "/api/pulls"], ["GET", "/api/explainers"]]) {
    const r = await call(m, p);
    assert.equal(r.answered, false, `${m} ${p}`);
    assert.equal(r.asked.length, 0);
  }
});

test("a script is asked for with lines and taught words, cut to their length, and nothing else", async () => {
  const { asked, status } = await call("POST", "/api/pulls/script", { recipe: "myth", lang: "ja", look: 7, learn: "th", fields: { question: "a".repeat(500), answer: ["x"], "../evil": "x", __proto__x: "x",
    w1: { t: "มา", read: "maa", ja: "b".repeat(90), tones: ["mid", 7, ...Array(20).fill("low")], evil: "x" } } });
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(asked[0].fields), ["question", "answer", "w1"]);
  assert.deepEqual(Object.keys(asked[0].fields.w1), ["t", "read", "ja", "tones"]);
  assert.deepEqual([asked[0].fields.w1.t, asked[0].fields.w1.ja.length, asked[0].fields.w1.tones.length, asked[0].fields.w1.tones[1], asked[0].learn], ["มา", 60, 8, "", "th"]);
  assert.equal(asked[0].fields.question.length, 120);
  assert.equal(asked[0].fields.answer, "");
  assert.equal(asked[0].look, "");
});

test("a question is taken off only when that is said, and an error reads as a sentence", async () => {
  assert.equal((await call("POST", "/api/pulls/question", { q: "Open on Sunday?" })).asked[0].action, "keep");
  assert.equal((await call("POST", "/api/pulls/question", { q: "Open on Sunday?", remove: "yes" })).asked[0].action, "keep");
  assert.equal((await call("POST", "/api/pulls/question", { q: "Open on Sunday?", remove: true })).asked[0].action, "drop");
  const bad = await call("POST", "/api/pulls/question", { q: "" }, async () => { throw new Error("ValueError: Write the question first. (pull.py:12)"); });
  assert.deepEqual([bad.status, bad.data.error], [400, "Write the question first."]);
});

test("every recipe and mark has its words in both languages, an icon that exists, and a name on the page", () => {
  for (const r of pulls.recipes) {
    for (const w of [r.name, r.about, ...Object.values(r.fields).flatMap((f) => [f.label, f.hint])]) assert.ok(w.en && w.ja, `${r.id}: ${JSON.stringify(w)}`);
    assert.ok(html.includes(`id="i-${r.icon}"`), `${r.id}: no icon ${r.icon}`);
  }
  for (const [id, m] of Object.entries(pulls.marks)) {
    for (const k of ["ok", "look", "why"]) assert.ok(m[k].en && m[k].ja, `${id}.${k}`);
    assert.equal(part.split(`"pl.m.${id}":`).length - 1, 2, `pl.m.${id} in English and Japanese`);
  }
});
