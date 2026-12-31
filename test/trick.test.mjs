/**
 * FILE: test/trick.test.mjs
 * PURPOSE: Films carried by one picture idea: the routes ask for the right thing and say what is wrong, the drawing for the
 *   page can be built, and the page has words, colours and a drawing for every set in shared/tricks.json.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";
import { forgetSharedReads } from "../server/shared-reads.mjs";
import { lineEm } from "../shared/letters.mjs";
import { trickScript, tricksRoutes } from "../server/routes/tricks.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const { sets } = JSON.parse(read("../shared/tricks.json"));
const page = read("../server/ui/js/76-tricks.js");

async function call(method, path, json, ask = async () => ({ ideas: [] })) {
  forgetSharedReads();
  let sent = null; const asked = [];
  const handle = tricksRoutes({ ask: (q) => { asked.push(q); return ask(q); }, askWorker: (q) => { asked.push({ ...q, second: true }); return ask(q); }, body: async () => json || {}, send: (_, status, data) => { sent = { status, data }; } });
  const took = await handle({ method }, {}, new URL(`http://studio${path}`));
  return { took, asked, ...sent };
}

test("ideas are asked for in the page's language, with a turn inside its limits", async () => {
  assert.deepEqual((await call("GET", "/api/tricks?lang=ja&turn=2")).asked[0], { cmd: "tricks", action: "ideas", lang: "ja", turn: 2, set: "", second: true }, "the second helper looks, so no other page waits");
  for (const [turn, want] of [["-3", 0], ["999", 40], ["x", 0], ["1.9", 1]]) assert.equal((await call("GET", `/api/tricks?turn=${turn}`)).asked[0].turn, want, turn);
  const bad = await call("GET", "/api/tricks?set=../x");
  assert.deepEqual([bad.status, bad.asked.length], [400, 0]);
});

test("a script that cannot play is said in words, and other addresses are left alone", async () => {
  const no = await call("POST", "/api/tricks/rough", { script: { scenes: [] } }, async () => { throw new Error("ValueError: scenes: at least one picture (trick.py:210)"); });
  assert.deepEqual([no.status, no.data.error], [400, "scenes: at least one picture"]);
  assert.equal((await call("POST", "/api/tricks/rough", { script: [1] })).status, 400);
  for (const [m, p] of [["POST", "/api/tricks"], ["GET", "/api/tricks/rough"], ["GET", "/api/pulls"]]) assert.equal((await call(m, p)).took, false, `${m} ${p}`);
});

/* The sets drawn to plain HTML: every line that may not wrap, with its size and its typeface. */
const drawn = await (async () => {
  const own = createRequire(import.meta.url), esbuild = createRequire(own.resolve("@remotion/bundler"))("esbuild"), dir = fileURLToPath(new URL("../src/trick/", import.meta.url));
  const r = await esbuild.build({ stdin: { contents: 'export { SETS } from "./sets";', resolveDir: dir, loader: "ts" }, bundle: true, write: false, format: "cjs", platform: "node", external: ["react", "react/jsx-runtime"], jsx: "automatic", logLevel: "silent" });
  const m = { exports: /** @type {any} */ ({}) }; new Function("module", "exports", "require", r.outputFiles[0].text)(m, m.exports, own);
  const { createElement } = own("react"), { renderToStaticMarkup } = own("react-dom/server");
  return { html: (name, props) => renderToStaticMarkup(createElement(m.exports.SETS[name], props)), lines: (name, props) => [...renderToStaticMarkup(createElement(m.exports.SETS[name], props)).matchAll(/<div style="([^"]*white-space:nowrap[^"]*)">((?:[^<]|<\/?span[^>]*>)+)<\/div>/g)]
    .map(([, css, text]) => ({ text: text.replace(/<[^>]+>/g, ""), px: +/font:([\d.]+)px/.exec(css)[1], type: /font:[\d.]+px\/[\d.]+ ([^;"]+)/.exec(css)[1] })) };
})();

const LETTERS = { TDela: "dela", TMaru: "zenmaru", TKaku: "zenkaku", TMin: "shippori", TMinM: "shippori", TOld: "zenold", TKaisei: "kaisei", TKlee: "klee" };
test("no word of a picture film runs out of its place, in any typeface and without a mix", () => {
  // The room for the opening and closing words ("!") and for a part's: the box of each set less its padding.
  const room = { capsule: [744, 984], museum: [924, 712], board: [948, 948], record: [850, 850], through: [900, 900], collage: [920, 920] };
  const words = ["Morning snow", "A warm meadow", "SNOW MOUNTAIN", "WHY MAMMOTHS\nWALK HOME", "Fog", "One two\nthree four\nfive"], tricks = JSON.parse(read("../shared/mix.json")).tricks;
  let seen = 0;
  for (const name of Object.keys(sets)) for (const face of [undefined, ...tricks[name].face]) for (const place of [undefined, ...(tricks[name].place || [])]) {
    const parts = words.map((ja, i) => ({ src: "x.jpg", ja, note: "Swimming in the warm stream", from: 2 + 2 * i, sec: 2, last: i === words.length - 1 }));
    for (const say of words) {
      const p = { is: name, look: 0, lang: "en", beat: 0.5, seconds: 17, open: { ja: say.replace(/$/gm, "!"), note: "A warm winter morning", sec: 2 }, close: { ja: say.replace(/$/gm, "!"), note: "A warm winter morning", from: 14, sec: 3 }, parts, mix: face || place ? { face, place } : undefined };
      for (const t of [0, 1.5, ...parts.map((x) => x.from + 1.7), 16]) for (const l of drawn.lines(name, { ...p, t })) {
        const wide = l.px * lineEm(LETTERS[l.type.split(",")[0]], l.text, () => 1); seen++;
        assert.ok(wide <= room[name][l.text.endsWith("!") ? 0 : 1] + 0.5, `${name} ${face || "usual"} at ${t}: "${l.text}" is ${Math.round(wide)} wide in ${l.type}`);
        assert.ok(l.px >= 20, `${name}: "${l.text}" is only ${l.px}px`);
      }
    }
  }
  assert.ok(seen > 1000, `${seen} lines looked at`);
  assert.deepEqual(drawn.lines("collage", { is: "collage", look: 0, lang: "en", beat: 0.5, seconds: 3, parts: [{ src: "", ja: "One two\nthree", note: "Small", from: 0, sec: 3 }], t: 2 }).map((l) => l.text), ["One two", "three", "Small"], "the words of the cut-outs are read too");
});

test("letters stand out from their own shadow in every style and on every sheet", () => {
  const light = (/** @type {string} */ c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  let seen = 0;
  for (const craft of JSON.parse(read("../shared/mix.json")).tricks.collage.craft) for (const look of [0, 1, 2]) for (const t of [1, 3, 5, 7]) {
    const parts = [0, 1, 2].map((i) => ({ src: "x.jpg", cut: [[0, 0], [1, 0], [1, 1]], ja: "Fog", from: 2 + 2 * i, sec: 2 }));
    const html = drawn.html("collage", { is: "collage", look, lang: "en", beat: 0.5, seconds: 8, open: { ja: "Fog", sec: 2 }, parts, mix: { craft }, t }), ink = /;color:(#\w{6})"/.exec(html)[1], back = /text-shadow:([\d.]+)em [\d.]+em 0 (#\w{6})/.exec(html);
    assert.equal(!!back, ["comic", "pixel"].includes(craft)); if (!back) continue;
    const [a, b] = [light(ink), light(back[2])].sort((x, y) => y - x); seen++;
    assert.ok((a + 0.05) / (b + 0.05) >= 3 && +back[1] <= 0.06, `${craft} ${look} at ${t}: ${ink} on ${back[2]}`);
  }
  assert.equal(seen, 24);
});

test("cut-outs never cover the words, on any sheet and with any number of pictures", () => {
  const square = [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]], num = (/** @type {string} */ css, /** @type {string} */ k) => +(new RegExp(`(?:^|;)${k}:(-?[\\d.]+)`).exec(css)?.[1] || 0);
  let seen = 0;
  for (const face of JSON.parse(read("../shared/mix.json")).tricks.collage.face) for (const place of ["high", "low"]) for (const craft of JSON.parse(read("../shared/mix.json")).tricks.collage.craft) for (const n of [3, 5, 7]) for (const say of ["Fog", "Which one\nis yours?", "Which\none is\nyours?"]) for (const note of ["", "Tell us below"]) {
    const parts = Array.from({ length: n }, (_, i) => ({ src: "x.jpg", cut: square, ja: say, note, from: 2 + 2 * i, sec: 2, last: i === n - 1 })), end = 2 + 2 * n;
    const p = { is: "collage", look: 0, lang: "en", beat: 0.5, seconds: end + 3, open: { ja: say, note, sec: 2 }, close: { ja: say, note, from: end, sec: 3 }, parts, mix: { face, place, craft } };
    for (const t of [1.9, 3.8, end + 2.5]) {
      const html = drawn.html("collage", { ...p, t }), words = /<div style="([^"]*)"><div style="font:([\d.]+)px/.exec(html), top = num(words[1], "top"), foot = top + say.split("\n").length * +words[2] * 1.12 + (note ? 90 : 0);
      for (const [, css, d] of html.matchAll(/<div style="(position:absolute;left:[^"]*rotate[^"]*)"><svg.*?<path d="M([^"]+)Z"/g)) {
        const a = (+/rotate\((-?[\d.e-]+)deg/.exec(css)[1] * Math.PI) / 180, [ox, oy] = /transform-origin:(-?[\d.]+)px (-?[\d.]+)px/.exec(css).slice(1).map(Number); seen++;
        const ys = d.split("L").map((q) => { const [x, y] = q.split(" ").map(Number); return num(css, "top") + oy + (x - ox) * Math.sin(a) + (y - oy) * Math.cos(a); });
        assert.ok(Math.min(...ys) >= foot - 20 || Math.max(...ys) <= top + 20, `${craft} ${face} ${place} ${n} pictures at ${t}, "${say}" ${note}: words ${Math.round(top)} to ${Math.round(foot)}, picture from ${Math.round(Math.min(...ys))} to ${Math.round(Math.max(...ys))}`);
      }
    }
  }
  assert.ok(seen > 1000, `${seen} pictures looked at`);
});

test("the page plays the film's own drawing", async () => {
  const js = await trickScript();
  assert.match(js, /LazycowTrick/); assert.ok(js.length > 20_000);
  assert.equal(await trickScript(), js, "built once");
});

test("every set has its drawing, its colours on the page and its name in the agents' tool", () => {
  const drawn = read("../src/trick/sets.ts"), tool = read("../server/mcp.mjs");
  for (const [name, s] of Object.entries(sets)) {
    assert.match(drawn, new RegExp(`\\b${name}\\b`), name);
    const colours = new RegExp(`${name}: (\\[\\[.*?\\]\\])`).exec(page);
    assert.equal(JSON.parse(colours[1]).length, s.looks.length, `${name}: a colour mark for each look`);
    assert.match(/name: "picture_ideas"[\s\S]*?annotations/.exec(tool)[0], new RegExp(`\\b${name}\\b`), name);
  }
});

test("the page part is in the page, with the same words in both languages", () => {
  const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));
  assert.ok(html.includes("function tkBoardHtml(") && html.includes(".tk-wall {"));
  const keys = (lang) => [...page.slice(page.indexOf(`Object.assign(I18N.${lang}`)).split("\n});")[0].matchAll(/"((?:tk|ls)\.[\w.]+)":/g)].map((m) => m[1]).sort();
  assert.deepEqual(keys("en"), keys("ja"));
  for (const [, k] of page.matchAll(/tr\("(tk\.[\w.]+)"/g)) assert.ok(keys("en").includes(k), k);
});
