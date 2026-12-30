/** docs/use-cases.md and its Japanese page: the sentence each one tells people to write fills in what the page says, without
 *  Claude, and every button it names is on a button of the studio. (server/setup-chat.mjs, server/ui/js) */
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createSetup } from "../server/setup.mjs";
import { createSetupChat } from "../server/setup-chat.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"), S = (f) => JSON.parse(read(`shared/${f}.json`));
const PAGES = { en: read("docs/use-cases.md"), ja: read("docs/use-cases.ja.md") }, dir = mkdtempSync(join(tmpdir(), "use-cases-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const CH = S("channels").channels.map((c) => ({ id: c.id, name: c.name, short: c.short })), K = S("video-kinds"), T = S("templates"), ST = S("starter-stories").stories;
const P = ST.map((p) => ({ id: p.id, what: p.about.en, name: p.theme.title, hook: p.theme.hook, own: p.kind }));
let made = 0;

/** What a new studio fills in from one sentence. */
async function fills(say, lang) {
  const setup = createSetup({ file: join(dir, `${++made}.json`), facts: async () => ({ now: { networks: [] }, fixed: [], networks: CH, presets: P, themes: {}, folders: [], kinds: K.kinds, others: [] }), write: async () => {}, remove: async () => {} });
  const chat = createSetupChat({ setup, launch: () => { throw new Error("no Claude here"); } });
  await chat.open(lang); await chat.hear(say, lang);
  return Object.fromEntries(setup.state().waiting.rows.map((r) => [r.set, r.to]));
}

// heading number on the page: the name, the networks, how many a week, and the clock when the sentence names a town.
const SAYS = {
  en: [["Blue Door", ["instagram", "tiktok"], 2, "Europe/Lisbon"], ["Harbour Rest", ["facebook", "youtube-shorts"], 2, "Europe/Oslo"], ["Mango Thai", ["tiktok", "youtube-shorts"], 3], ["Slow Trains", ["instagram", "youtube-shorts"], 2], ["Low Tide", ["instagram", "tiktok"], 2, "Europe/Berlin"]],
  ja: [["青い扉", ["instagram", "tiktok"], 2], ["みなと宿", ["facebook", "youtube-shorts"], 2, "Asia/Tokyo"], ["マンゴータイ語", ["tiktok", "youtube-shorts"], 3], ["各駅の旅", ["instagram", "youtube-shorts"], 2], ["ロータイド", ["instagram", "tiktok"], 2, "Asia/Tokyo"]],
};
for (const lang of ["en", "ja"]) test(`each sentence fills in what the page says (${lang})`, async () => {
  const lines = [...PAGES[lang].matchAll(/^> (.+)$/gm)].map((m) => m[1]);
  assert.equal(lines.length, SAYS[lang].length + 2, "five people who write to the studio, and two lines for an agent");
  for (const [i, [name, nets, n, zone]] of SAYS[lang].entries()) {
    const r = await fills(lines[i], lang);
    assert.deepEqual([r["project.name"], [...(r.networks || [])].sort(), r["goals.make"], r["goals.post"]], [name, nets, n, n], lines[i]);
    if (zone) assert.equal(r["project.timezone"], zone, lines[i]);
    if (/no prices|値段は出さないで/.test(lines[i])) assert.equal(r["project.noPrices"], true, lines[i]);
  }
});

for (const lang of ["en", "ja"]) test(`every button the page names is there (${lang})`, () => {
  const js = readdirSync(new URL("../server/ui/js/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => read(`server/ui/js/${f}`)).join("\n");
  const has = new Set([...js.matchAll(/"[\w.-]+": "((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]));
  for (const g of [...K.groups, ...K.kinds, ...T.groups, ...T.recipes]) has.add(g.name[lang]);
  for (const s of ST) for (const own of js.matchAll(/"fj_c\.own\.go": "([^"]*(?:\\"[^"]*)*)"/g)) has.add(own[1].replace("{t}", s.theme.title[lang]));
  for (const go of js.matchAll(/"sp\.gon": "([^"]*)"/g)) has.add(go[1].replace("{n}", "○")).add(go[1].split(":")[0]);  // "Set it up: 9 changes"
  has.add("⋯");
  const plain = (s) => s.replace(/\\"/g, '"').replace(/[“”"「」]/g, "").trim(), known = new Set([...has].map(plain));
  const rows = PAGES[lang].split("\n").filter((l) => l.startsWith("| **")), gone = [];
  for (const row of rows) for (const m of row.split("|").slice(2).join("|").matchAll(/\*\*(.+?)\*\*/g)) for (const part of m[1].split(" › ")) if (!known.has(plain(part))) gone.push(part);
  assert.deepEqual(gone, []);
});
