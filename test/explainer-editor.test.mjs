/**
 * FILE: test/explainer-editor.test.mjs
 * PURPOSE: The explainer editor (server/ui/js/23-explainer.js, GAP 6 of the console pass, 27 Nov 2026): how words fit
 *   their place (the same widths and rooms as py/studio/explainer.py), the checker's sentences landing on their scene
 *   and field, the film's times, library references, cited facts, the Read script, reordering, the Code view's line
 *   marks and colour, and the page's shape (five tabs, one script text, the keys).
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { assemblePage } from "../server/ui.mjs";
import { serverSource } from "./fixtures/server-source.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const html = assemblePage(ROOT).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const body = (name) => { const at = script.indexOf(`function ${name}(`); assert.ok(at > 0, name); return script.slice(at, script.indexOf("\n}", at) + 2); };
const NAMES = ["exeEm", "exeFit", "exeRoom", "exeMsgs", "exeTimes", "exeLib", "exeCited", "exeReadLines", "exeMove", "exeJsonLines", "exeHighlight"];
const consts = script.slice(script.indexOf("var EXE_ROOM ="), script.indexOf("\n", script.indexOf("var EXE_ROOM =")));
// eslint-disable-next-line no-new-func
const kit = new Function("lang", `${consts}\nconst exeClock = ${/const exeClock = ([^\n]+);/.exec(script)[1]};\n${NAMES.map(body).join("\n")}\nreturn { ${NAMES.join(", ")} };`), ex = kit("en");
const python = readFileSync(new URL("../py/studio/explainer.py", import.meta.url), "utf8");

test("a line's width is counted as the renderer counts it: Japanese 1, a space 0.3, the rest 0.56, marks free", () => {
  assert.ok(Math.abs(ex.exeEm("標高1,444m") - (2 + 6 * 0.56)) < 1e-9);
  assert.equal(ex.exeEm("*何度*寒い"), 4);
  assert.ok(Math.abs(ex.exeEm("10℃") - (2 * 0.56 + 1)) < 1e-9, "℃ is one full-width letter: counted as 0.56, a heading left one letter alone on its second line");
  assert.ok(Math.abs(ex.exeEm("a b") - (0.56 * 2 + 0.3)) < 1e-9);
  assert.equal(ex.exeEm("ม้า"), ex.exeEm("มา"), "a tone mark stands over its letter"); assert.equal(ex.exeEm("안녕"), 2);
  assert.match(python, /out \+= 1\.0 if \(0x3000 <= o <= 0x9FFF or 0xFF00 <= o <= 0xFFEF or 0x2100 <= o <= 0x214F or 0xAC00 <= o <= 0xD7A3\) else 0\.3 if c == " " else 0\.56/, "the same rule as explainer.py text_em");
});

test("the fit meter: too many lines or a line too wide is red, with the numbers to fix it", () => {
  assert.deepEqual(ex.exeFit("標高1,444mは\n*何度寒い*？", [13.3, 3]).ok, true);
  const wide = ex.exeFit("あいうえおかきくけこさしすせそたち", [15.6, 2]);
  assert.equal(wide.ok, false); assert.equal(wide.lines[0].over, true); assert.equal(wide.widest, 17);
  const many = ex.exeFit("一\n二\n三", [15.6, 2]);
  assert.equal(many.tooMany, true); assert.equal(many.ok, false);
});

test("each field's room is explainer.py's: the scene's words, list items, labels, the route's ends", () => {
  assert.deepEqual(ex.exeRoom("cover", "ja"), [13.3, 3]);
  assert.deepEqual(ex.exeRoom("checklist", "ja"), [17.3, 2]);
  assert.deepEqual(ex.exeRoom("checklist", "items.0.ja", { items: [{}] }), [18, 1]);
  assert.deepEqual(ex.exeRoom("icons", "items.0.ja", { items: [{}, {}, {}, {}] }), [15, 2]);
  assert.deepEqual(ex.exeRoom("icons", "items.0.ja", { items: [{}, {}, {}] }), [9.8, 2]);
  assert.deepEqual(ex.exeRoom("bars", "bars.1.ja", { bars: [{}, {}, {}] }), [10, 2]);
  assert.deepEqual(ex.exeRoom("route", "from.ja"), [9, 1]);
  assert.deepEqual(ex.exeRoom("thermo", "label.ja", { compare: {} }), [12, 2]);
  assert.equal(ex.exeRoom("checklist", "items.0.en", { items: [{}] }), null, "English has no width limit here");
  for (const [k, room] of [["cover", "13.3, 3"], ["number", "15.6, 2"], ["quote", "13.4, 4"], ["end", "16.0, 2"]])
    assert.match(python, new RegExp(`"${k}": \\{[^\\n]*"room": \\(${room.replace(".", "\\.")}\\)`), `${k}'s room matches SCENES`);
});

test("the checker's sentences land on their scene and field; the rest stay whole-script", () => {
  const m = ex.exeMsgs({ errors: ["scene 3 (number) ja: 「あいう」 is too long for one line here", "title: missing (the video title on YouTube)", "scene 2 (icons) items[2]: {\"icon\": one of tent}"],
    warnings: ["scene 1 (opener): the same first words as 2 other explainer(s)", "facts: none cited"] });
  assert.deepEqual(m.map((x) => [x.lv, x.scene, x.field]), [["err", 2, "ja"], ["err", null, "title"], ["err", 1, "items[2]"], ["warn", 0, ""], ["warn", null, "facts"]]);
  assert.equal(m[0].text, "「あいう」 is too long for one line here");
  const both = { warnings: ["facts: none cited"], warningsJa: ["facts: 事実の指定がありません"] };
  assert.deepEqual([ex.exeMsgs(both)[0].text, kit("ja").exeMsgs(both)[0].text, kit("ja").exeMsgs({ warnings: ["facts: none cited"] })[0].text], ["facts: none cited", "facts: 事実の指定がありません", "facts: none cited"], "warnings in the page's language");
  assert.deepEqual(ex.exeMsgs(null), []);
});

test("the film's times, library references and the facts a script cites", () => {
  assert.deepEqual(ex.exeTimes([{ sec: 3.5 }, { sec: 5 }, {}]), [{ a: 0, b: 3.5, d: 3.5 }, { a: 3.5, b: 8.5, d: 5 }, { a: 8.5, b: 8.5, d: 0 }]);
  assert.deepEqual(ex.exeLib("lib:1711@90+8"), { id: 1711, start: 90, len: 8 });
  assert.deepEqual(ex.exeLib("lib:42"), { id: 42 });
  assert.equal(ex.exeLib("C:/x.jpg"), null);
  assert.deepEqual(ex.exeCited({ facts: ["a", "b"], scenes: [{ facts: ["b", "c"] }, {}, { facts: "x" }] }), ["a", "b", "c"]);
});

test("Read: one line a scene with its time, kind, picture and words; lists as bullets; facts as notes", () => {
  const doc = { facts: ["elev"], scenes: [
    { kind: "cover", sec: 3.5, src: "lib:1711@90+8", kicker: "解説", ja: "標高*1,444m*", en: "At 1,444 m" },
    { kind: "checklist", sec: 5, ja: "持ち物", en: "Bring", items: [{ ja: "寝袋", en: "Sleeping bag" }], facts: ["elev"] }] };
  const lines = ex.exeReadLines(doc, { elev: { ja: "標高1,444m", source: { publisher: "Ranch", url: "https://example.org/" } } });
  assert.equal(lines[0], "0:00–0:03.5  COVER · 解説 · library 1711 @1:30 +8s · 「標高1,444m」 / At 1,444 m");
  assert.equal(lines[1], "0:03.5–0:08.5  CHECKLIST · 「持ち物」 / Bring [1]");
  assert.equal(lines[2], "    • 「寝袋」 / Sleeping bag");
  assert.equal(lines.at(-1), "[1] 標高1,444m — Ranch https://example.org/");
  assert.equal(ex.exeReadLines(doc, null).at(-1), "[1] elev", "no registry: the id alone, never a claim it is missing");
});

test("dragging a scene moves it before the one it is dropped on", () => {
  assert.deepEqual(ex.exeMove(["a", "b", "c", "d"], 0, 3), ["b", "c", "a", "d"]);
  assert.deepEqual(ex.exeMove(["a", "b", "c", "d"], 3, 1), ["a", "d", "b", "c"]);
  assert.deepEqual(ex.exeMove(["a", "b"], 1, 1), ["a", "b"]);
});

test("Code: each scene's first line and each key's line for the margin marks, and the colour is escaped", () => {
  const text = JSON.stringify({ slug: "x", title: "t", scenes: [{ kind: "cover" }, { kind: "end" }] }, null, 1);
  const at = ex.exeJsonLines(text);
  assert.equal(text.split("\n")[at.scenes[0]].trim(), "{");
  assert.equal(at.scenes.length, 2);
  assert.equal(text.split("\n")[at.keys.title].trim(), '"title": "t",');
  const h = ex.exeHighlight('{"a": "<b>", "n": 1.5, "t": true}');
  assert.match(h, /<span class="jk">"a"<\/span>:/);
  assert.match(h, /<span class="js">"&lt;b&gt;"<\/span>/, "a string never becomes markup");
  assert.match(h, /<span class="jn">1\.5<\/span>/);
  assert.match(h, /<span class="jl">true<\/span>/);
});

test("the page: five tabs over one script text, the checker after each change, marks without replacing the field typed in, the keys", () => {
  assert.match(script, /var EX_TABS = \[\["board", "exe\.t\.board", "film"\], \["read", "exe\.t\.read", "list"\], \["captions", "exe\.t\.captions", "chat"\], \["facts", "exe\.t\.facts", "shield"\], \["code", "exe\.t\.code", "layers"\]\];/);
  assert.match(body("exCommit"), /EX\.text = JSON\.stringify\(doc, null, 1\)/, "every form edit writes the one script text");
  assert.match(body("exAutoCheck"), /post\("\/api\/explainers\/check"/);
  assert.doesNotMatch(body("exPaintMarks"), /\[data-exf\][^;]*outerHTML/, "a field being typed in is never replaced");
  assert.match(script, /e\.key\.toLowerCase\(\) === "s"\) \{ e\.preventDefault\(\); document\.querySelector\("#home \[data-exsave\]:not\(\[disabled\]\)"\)\?\.click\(\)/);
  assert.match(script, /\["ArrowLeft", "ArrowRight"\]\.includes\(e\.key\)/);
  assert.match(body("renderExplainer"), /exListHtml\(rows\)/);
  assert.doesNotMatch(script.slice(script.indexOf("/* ---------- The explainer editor")), /approve\(|\/api\/approve|\/api\/publish/, "nothing in the editor approves or posts");
  const server = serverSource();
  assert.match(server, /url\.pathname === "\/api\/explainers\/facts"\) \{\s*\/\/[^\n]*\n\s*try \{ return send\(res, 200, await ask\(\{ cmd: "explainer_facts" \}\)\);/, "the registry is read only");
});

test("the sample script a new explainer opens with is in the page's language and names no missing picture", () => {
  const src = readFileSync(new URL("../server/ui/js/22-console.js", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("var EX_TEMPLATES = "), src.indexOf("/** The script a new explainer opens with"));
  const t = new Function(`${body}; return EX_TEMPLATES;`)();
  assert.deepEqual(Object.keys(t), ["en", "ja"]);
  assert.doesNotMatch(JSON.stringify(t.en), /[ぁ-んァ-ヶ一-龠]/);
  for (const s of Object.values(t)) {
    assert.ok(!s.scenes.some((x) => "src" in x));
    const sec = s.scenes.reduce((n, x) => n + x.sec, 0);
    assert.ok(sec >= 15 && sec <= 60, String(sec));
  }
  // Each line that stands where the person's own words go is on the list that keeps a script from going out by itself.
  const py = readFileSync(new URL("../py/studio/explainer.py", import.meta.url), "utf8");
  const held = new Set([...py.slice(py.indexOf("SAMPLE_LINES = frozenset(("), py.indexOf("def sample_lines")).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(m[0])));
  for (const s of Object.values(t)) {
    const [cover, steps, myth, end] = s.scenes;
    for (const line of [cover.ja, ...steps.steps.map((x) => x.ja), myth.myth.ja, myth.fact.ja, ...end.lines, s.yt, s.ig]) assert.ok(held.has(line), line);
  }
  const product = readFileSync(new URL("../server/ui/js/22-product.js", import.meta.url), "utf8");
  for (const m of product.matchAll(/"pv_a\.exline": ("[^"]*")/g)) assert.ok(held.has(JSON.parse(m[1])), m[1]);
});

test("a new explainer takes a name no other one has", () => {
  const src = readFileSync(new URL("../server/ui/js/22-console.js", import.meta.url), "utf8");
  const free = new Function("EX", `${src.slice(src.indexOf("function exFree("), src.indexOf("function exStartFor("))}; return exFree;`)({ list: { scripts: [{ slug: "my-explainer" }, { slug: "my-explainer-2" }] } });
  assert.equal(free("my-explainer"), "my-explainer-3");
  assert.equal(free("cheezu-explained"), "cheezu-explained");
});

test("a save that comes back late leaves the script now on the page alone", () => {
  // 29 Dec 2026: a new script opened while another was being saved was replaced by it, and its words were gone.
  assert.match(body("exOpen"), /EX\.sel = sel; EX\.at = \{\};/);
  const from = script.indexOf("const at = EX.at, still"), save = script.slice(from, from + 1900);
  assert.match(save, /still = \(\) => EX\.at === at;/);
  assert.match(save, /if \(still\(\) && EX\.sel !== r\.slug\)/);
  assert.match(save, /if \(still\(\)\) EX\.res = \{ ok: true/);
  assert.match(script, /'\[data-exsel="new"\]'\) \|\| EX\.sel !== "new" \|\| EX\.busy !== "save"\) return;\n  EX\.sel = null; exOpen\("new"\)/, "New script during a save opens a fresh one");
});

test("the preview of a script not saved yet shows, and only after it was made", () => {
  const sheet = new Function("EX", "slug", `${body("exSheet")}\nreturn exSheet(slug);`);
  const EX = { sel: "new", sheetSlug: null, sheetAt: 0, list: { sheets: [], scripts: [] } };
  assert.equal(sheet(EX, "new"), null);
  assert.match(body("exSheet"), /sel === "new" \? EX\.sheetSlug : sel/);
});

test("\"people may be in the picture\" is one line for all its scenes, the other remarks keep their own", () => {
  const run = new Function("list", `const tr = (k, v) => k + (v ? JSON.stringify(v) : ""), esc = (x) => x, ico = () => "";\n${body("exMsgListHtml")}\nreturn exMsgListHtml(list);`);
  const people = (scene) => ({ lv: "warn", scene, field: "src", text: "library id 22 may show people (person 0.66, faces 0)", raw: "" });
  const html2 = run([people(0), people(3), { lv: "err", scene: 1, field: "ja", text: "too long", raw: "" }]);
  assert.equal(html2.match(/<li/g).length, 2);
  assert.match(html2, /exe\.peoplein\{"n":"1, 4"\}/);
  assert.match(html2, /too long/);
});

test("the guide's bar has its name, not the name's key", () => {
  assert.ok(script.lastIndexOf(`[data-tl="gd.label"]`) > script.indexOf(`"gd.label": "The guide"`));
});
