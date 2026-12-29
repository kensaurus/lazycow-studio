/**
 * FILE: test/button-kinds.test.mjs
 * PURPOSE: Every action button says its kind (docs/button-kinds.md; owner, 7 Dec 2026: "every button is in same color and
 *   same style"). A new button that does or opens something needs data-kind; the few older ones without it are a
 *   ceiling that only goes down. The kinds' colours stay readable, apart from each other (also for protan and deutan
 *   eyes) and apart from the colours that mean a state or a video type.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const css = readFileSync(new URL("../server/ui/css/11-kinds.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const DOING = ["do", "make", "send", "ai", "bring", "drop"], KINDS = [...DOING, "open", "quiet"];
const BS = String.fromCharCode(92);

/** Every <button> and .btn in the page's markup and templates: its attributes, read past ${…} and quotes. */
function buttons(s) {
  const out = [], re = /<(button|a|label)\b(?=[\s>])/g;
  for (let m; (m = re.exec(s));) {
    const stack = [], from = re.lastIndex; let i = from;
    for (; i < s.length; i++) {
      const c = s[i], top = stack.at(-1);
      if (top === "{") { if ("`\"'".includes(c)) stack.push(c === "`" ? "`" : "js" + c); else if (c === "{") stack.push("{"); else if (c === "}") stack.pop(); continue; }
      if (top?.startsWith("js")) { if (c === BS) i++; else if (c === top[2]) stack.pop(); continue; }
      if (top === "`") { if (c === BS) i++; else if (c === "`") stack.pop(); else if (c === "$" && s[i + 1] === "{") { stack.push("{"); i++; } continue; }
      if (c === "$" && s[i + 1] === "{") { stack.push("{"); i++; continue; }
      if (top === '"') { if (c === '"') stack.pop(); continue; }
      if (c === '"') stack.push('"'); else if (c === ">" || c === "`") break;
    }
    const attrs = s.slice(from, i);
    if (s[i] === ">" && (m[1] === "button" || /\bbtn\b/.test(attrs))) out.push({ attrs, line: s.slice(0, m.index).split("\n").length });
  }
  return out;
}
/* Not actions: they pick, switch, fold or page, or are a tool in the editor's bars. A picked one is the ink cell with
   the yellow line (button.on), which a colour per kind would hide. */
const PICKS = [
  /\bdata-pvkit=|\bdata-pfat=|\bdata-sthit=|\bdata-stsel=|\bdata-vchear=/,  // App videos: the app, a frame of its film, a spot on a picture, a scene, a voice to hear
  /\bdata-plq=/,  // a new script: a question from the list goes into the first line
  /\bdata-gd(tip|off|on|open|tippage|step)=/,  // the guide: another tip, put the cow away or call her, a stop on the map
  /\bdata-gm(size|day|idea|wear|cow|pal|shut)=/,  // the pasture: a smaller or larger goal, a day, an idea, a hat, the animals
  /role="(tab|radio|switch|option|menuitem)"/,
  /class="[^"]*\b(icon|toggle|chip|mp|seg|step|linkbtn|linkish|aip-link|kl-toggle|checkbtn|langbtn|palbtn|wschip|helpbtn|ver|grip|foldbtn|w9btn|startbtn|netsum|sw|pkc|acoff)\b/,
  /class="[^"]*\b(rg-head|rg-more|td-row|td-more|td-r|tpill|rvq|rvposter|qplay|qclose|vlplay|cell|cchip|tray-r|snode|ftile|geo-x|fm-g|incard|mk-sc|vxpick|side|pv-kitbtn|pv-playrec|pv-seg|wl-pic|ex-row|exsum|exadd|expick-it|sk-chip|rj-chip|pgchip|c-land|iss-m|tc-bell-ib|tc-ib-chip|wn-more|wfc-btn|ly-sort|hid|cn-row)\b/,
  /class="\$\{[^"]*"on" ?:|\? "on" : ""|\? " on" : ""/,
  /data-(page|ltab|aspect|calm|lnweek|lpage|ppage|tclist|geozoom|plzoom|palmode|chmine|fsgo|pop[a-z]*|wzlang|uilang)=/,
  /id="(prev|play|next|loop|safeBtn|coverBtn|soundBtn|layerKind|drawWords)"/,
  // Small tools inside a form or a list, and one-glyph buttons: they stay quiet.
  /data-(ex(mark|pick|pickclose|list|factdel|factadd|format)|wfvoice|theme|dressroll|unplan|posted|sysx)=/,
  /^ class="on"$/,
];
const CEILING = 0;

test("every button that does or opens something has a kind", () => {
  const all = buttons(html), kinded = all.filter((b) => /\bdata-kind=/.test(b.attrs));
  assert.ok(kinded.length > 390, `${kinded.length} buttons with a kind`);
  for (const b of kinded) for (const k of /data-kind="([^$"]+)"/.exec(b.attrs)?.slice(1) || []) assert.ok(KINDS.includes(k), `line ${b.line}: "${k}" is not a kind`);
  const bare = all.filter((b) => !/\bdata-kind=/.test(b.attrs) && !PICKS.some((rx) => rx.test(b.attrs)));
  assert.ok(bare.length <= CEILING, `${bare.length} action buttons have no data-kind (at most ${CEILING}; see docs/button-kinds.md):\n${bare.map((b) => `${b.line}: ${b.attrs.trim().replace(/\s+/g, " ").slice(0, 110)}`).join("\n")}`);
});

const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const lum = (x) => { const [r, g, b] = rgb(x); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p); return (hi + 0.05) / (lo + 0.05); };
/* Viénot-style severity-1 matrices (Machado 2009). */
const EYES = { protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]] };
const oklab = (x, eye) => {
  let c = rgb(x); if (eye) c = EYES[eye].map((m) => Math.min(1, Math.max(0, m[0] * c[0] + m[1] * c[1] + m[2] * c[2])));
  const [r, g, b] = c, l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const apart = (a, b, eye) => Math.hypot(...oklab(a, eye).map((v, i) => v - oklab(b, eye)[i]));

const pair = (kind, name) => { const m = new RegExp(`\\[data-kind="${kind}"\\] \\{[^}]*--${name}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\)`).exec(css); return m && [m[1], m[2]]; };
const token = (name, n = 0) => [...html.matchAll(new RegExp(`--${name}: (#[0-9a-f]{6})`, "g"))][n]?.[1];
const dark = html.slice(html.indexOf(':root[data-theme="dark"] {'));
const darkToken = (name) => new RegExp(`--${name}: (#[0-9a-f]{6})`).exec(dark)[1];
const SAME = ["sky", "larch", "meadow", "ember", "fire", "vx-reel", "vx-explainer", "vx-walk", "vx-long", "vx-vlog", "vx-photo"];

for (const [i, theme, pages] of [[0, "light", ["#faf8f1", "#fdfcf7", "#f3f1e8"]], [1, "dark", ["#13140f", "#1a1c16", "#22251d", "#1d1e19", "#262820"]]]) {
  test(`${theme}: each kind is readable, and no two look alike`, () => {
    for (const k of DOING) {
      const solid = pair(k, "k")[i], edge = (pair(k, "k-edge") || pair(k, "k"))[i];
      assert.ok(contrast(solid, pair(k, "k-on")[i]) >= 4.5, `${k}: words on its fill`);
      for (const p of pages) assert.ok(contrast(edge, p) >= 3, `${k}: its edge on ${p}`);
      for (const o of DOING) if (o < k) {
        assert.ok(apart(solid, pair(o, "k")[i]) >= 0.12, `${k} and ${o}`);
        for (const eye of ["protan", "deutan"]) assert.ok(apart(solid, pair(o, "k")[i], eye) >= 0.05, `${k} and ${o}, ${eye}`);
      }
    }
  });
  test(`${theme}: no kind borrows a state's or a video type's colour (delete keeps the app's red)`, () => {
    const used = Object.fromEntries([...SAME.map((n) => [n, token(n)]), ...["moss", "warn", "verm"].map((n) => [n, i ? darkToken(n) : /Console grammar[\s\S]*?:root \{([\s\S]*?)\}/.exec(html)[1].match(new RegExp(`--${n}: (#[0-9a-f]{6})`))[1]])]);
    for (const k of DOING.filter((x) => x !== "drop")) for (const [n, c] of Object.entries(used)) { assert.ok(c, n); assert.ok(apart(pair(k, "k")[i], c) >= 0.085, `${k} is too close to --${n} (${apart(pair(k, "k")[i], c).toFixed(3)})`); }
  });
}

test("the press motion is short, plays once and stops with the studio's motion switch", () => {
  const plays = [...css.matchAll(/^\s*(html.*\.kp[^{]*)\{([^}]*)\}/gm)];
  assert.ok(plays.length >= 8);
  for (const [, sel, body] of plays) { assert.match(sel, /^html:not\(\.mo-calm\) /); assert.doesNotMatch(body, /infinite/); for (const [, ms] of body.matchAll(/(\d+)ms/g)) assert.ok(+ms >= 120 && +ms <= 250, sel); }
  for (const [, body] of css.matchAll(/@keyframes kp-\w+ \{(.*)\}/g)) assert.doesNotMatch(body, /(opacity|width|height|left|top|margin|color):/, "transforms only");
});
