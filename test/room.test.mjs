/**
 * FILE: test/room.test.mjs
 * PURPOSE: The rules of docs/room.md that a test can hold: every step has its colour, what moves stands still when asked,
 *          and a question before something final is the studio's own window, never the browser's.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8").replace(/\r\n/g, "\n");
const room = read("server/ui/css/21-room.css"), alive = read("server/ui/css/22-alive.css"), js = read("server/ui/js/54-alive.js");

test("every step of the menu is a room with a colour, and no two are the same", () => {
  const steps = [...read("server/editor.html").matchAll(/<button[^>]*data-page="\w+" data-sec="(\w+)"/g)].map((m) => m[1]).filter((s) => s !== "settings");
  assert.ok(steps.length >= 6);
  const token = Object.fromEntries(steps.map((s) => [s, new RegExp(`data-sec="${s}"\\] \\{ --sec: var\\((--\\w+)\\)`).exec(room)?.[1]]));
  for (const s of steps) assert.ok(token[s], `${s} has no colour`);
  const hex = steps.map((s) => new RegExp(`${token[s]}: (#\\w+)`).exec(room)?.[1]);
  assert.equal(new Set(hex).size, steps.length, hex.join(" "));
});

test("a rule that moves something is still when the motion switch is on Reduced", () => {
  // Everything that animates in the motion sheet stands in the one block for people who have not asked for less motion.
  const start = alive.indexOf("\nhtml:not(.mo-calm) {"), end = alive.indexOf("\n}\n", start);
  assert.ok(start > 0 && end > start);
  const outside = (alive.slice(0, start) + alive.slice(end)).replace(/@starting-style \{.*\}\n/g, "").replace(/@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})+[^{}]*\}/g, "");
  const moving = outside.split("\n").flatMap((l) => l.match(/[^{}]+\{[^{}]*\banimation: (?!none)[^{}]*\}/g) || []).filter((r) => !/^\s*\.al-bye/.test(r));  // the script makes .al-bye only when motion is on
  assert.deepEqual(moving, []);
  // The cow of the room sheet: each part that moves by itself is named in its own "still" rule.
  const still = /html\.mo-calm :is\(([^)]*)\) \{ animation: none !important; \}/.exec(room)?.[1] || "";
  for (const part of [".ear", ".chew", ".zz path", ".rp-cow", ".rp-phone"]) assert.ok(still.includes(part), `${part} goes on moving`);
  for (const f of ["aliveMark", "aliveFly", "aliveBye", "aliveCount"]) {
    const body = js.slice(js.indexOf(`function ${f}(`), js.indexOf("\n}", js.indexOf(`function ${f}(`)));
    assert.match(body.split("\n").slice(0, 3).join("\n"), /moCalm\(\)/, `${f} asks the switch first`);
  }
});

test("the cutting room: each track has its own colour, and its motion obeys the switch too", () => {
  const cut = read("server/ui/css/23-cutting-room.css");
  const kinds = ["words", "top", "pic", "music", "fx", "mix"], used = kinds.map((k) => new RegExp(`--t-${k}: var\\((--\\w+)\\)`).exec(cut)?.[1]);
  assert.equal(new Set(used.filter(Boolean)).size, kinds.length, used.join(" "));
  const moving = cut.split("\n").flatMap((l) => l.replace(/@keyframes .*$/, "").match(/[^{}]+\{[^{}]*\banimation: (?!none)[^{}]*\}/g) || []).filter((r) => !r.trim().startsWith("html:not(.mo-calm)"));
  assert.deepEqual(moving, []);
});

test("the page asks with its own window: no confirm(), prompt() or alert()", () => {
  const dir = new URL("server/ui/js/", ROOT);
  const found = readdirSync(dir).flatMap((f) => read(`server/ui/js/${f}`).split("\n").map((l, i) => [f, i + 1, l.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "")]))
    .filter(([, , l]) => /(?:^|[^\w.$"'])(?:window\.)?(?:confirm|prompt|alert)\(/.test(l) && !/^\s*(?:\*|will do first)/.test(l)).map(([f, n]) => `${f}:${n}`);
  assert.deepEqual(found, []);
});

test("askYes says no unless the yes key was pressed", async () => {
  const run = async (returnValue) => {
    const on = {};
    const dialog = { dataset: {}, setAttribute() {}, addEventListener: (k, f) => { on[k] = f; }, querySelector: () => null, showModal() {}, remove() {}, returnValue };
    const env = { document: { createElement: () => dialog, body: { appendChild() {} }, addEventListener() {} }, window: { addEventListener() {} }, tr: (k) => k, esc: String, roomFace: () => "", setTimeout: () => 0 };
    const src = js.slice(js.indexOf("let pressed = null"), js.indexOf("/** The same for something"));
    const ask = new Function(...Object.keys(env), `${src}\nreturn askYes;`)(...Object.values(env));
    const answer = ask("Remove this? It stays on the disk."); on.close();
    assert.match(dialog.innerHTML, /<h2 id="askT">Remove this\?<\/h2><p>It stays on the disk\.<\/p>/);
    return answer;
  };
  assert.equal(await run("yes"), true); assert.equal(await run("no"), false); assert.equal(await run(""), false);
});
