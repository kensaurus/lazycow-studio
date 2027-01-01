/**
 * FILE: test/networks.test.mjs
 * PURPOSE: One place says what each network is: shared/channels.json, read by server/networks.mjs. The lists that were
 *          written out by hand until 28 Dec 2026 are kept here, and what comes out must be the same. One change since:
 *          X left the Chrome networks on 31 Dec 2026 (it goes through its paid API, or by hand).
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { AUTO_LIMITS, AUTO_NETS, CHROME_NETS, OPTIONAL_NETS, readyMap, fitsNetwork, switchedOff } from "../server/autoplan.mjs";
import { MAX_DAYS_AHEAD, SCHEDULERS } from "../server/helper.mjs";
import { all, channelId, netName, networkId, pageNets, SHARED, SIGNIN, usePlugins } from "../server/networks.mjs";
import { assemblePage, withNets } from "../server/ui.mjs";

const NEW = ["mastodon", "webhook"];
const old = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !NEW.includes(k)));
const page = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");

test("the server's lists are the ones from before, in the same order", () => {
  assert.deepEqual(Object.entries(MAX_DAYS_AHEAD), Object.entries({ tiktok: 10, gbp: 180, "line-oa": 180, linkedin: 90, pinterest: 9 }));
  assert.deepEqual(SCHEDULERS, ["tiktok", "gbp", "line-oa", "linkedin", "pinterest"]);
  assert.deepEqual(CHROME_NETS, SCHEDULERS);
  assert.deepEqual(Object.entries(old(AUTO_LIMITS)), Object.entries({ x: 365, tiktok: 10, gbp: 180, "line-oa": 180, linkedin: 90, pinterest: 9, facebook: 29, bluesky: 60, youtube: 60, instagram: 60 }),
    "the order too: the plan fills the networks in it");
  assert.deepEqual(AUTO_NETS, [...Object.keys(old(AUTO_LIMITS)), ...NEW], "the new ones come last");
  assert.deepEqual(OPTIONAL_NETS.filter((n) => !NEW.includes(n)).sort(), ["instagram", "x"]);
  assert.deepEqual([...SIGNIN].sort(), ["bluesky", "facebook", "x"]);
  assert.deepEqual([channelId("youtube"), channelId("x"), networkId("youtube-shorts"), networkId("gbp")], ["youtube-shorts", "x", "youtube", "gbp"]);
  const names = { youtube: "YouTube", facebook: "Facebook", bluesky: "Bluesky", x: "X", tiktok: "TikTok", linkedin: "LinkedIn", gbp: "Google Maps", "line-oa": "LINE", pinterest: "Pinterest", threads: "Threads", instagram: "Instagram" };
  assert.deepEqual(Object.fromEntries(Object.keys(names).map((n) => [n, netName(n)])), names);
  assert.equal(netName("nothing-known"), "nothing-known");
});

test("the page's lists are the ones from before, read from what the server writes into the page", () => {
  const from = page.indexOf("const NETS = "), src = page.slice(from, page.indexOf("/* NETS end */", from));
  const run = (lang) => new Function("document", "lang", `${src}\nreturn { POST_NETS, CHROME_NETS, AMC_LIMIT, HELPER_NETS, names: Object.fromEntries(NETS.map((n) => [n.id, NET_NAME[n.id]])) };`)({ getElementById: () => ({ textContent: pageNets() }) }, lang);
  const en = run("en");
  assert.deepEqual(en.POST_NETS, ["youtube", "instagram", "tiktok", "facebook", "threads", "x", "linkedin", "gbp", "line-voom", "line-oa", "pinterest", "bluesky", "xiaohongshu", ...NEW]);
  assert.deepEqual(Object.entries(en.CHROME_NETS), Object.entries({ tiktok: 10, gbp: 180, "line-oa": 180, linkedin: 90, pinterest: 9 }));
  assert.deepEqual(old(en.AMC_LIMIT), { x: 365, tiktok: 10, gbp: 180, "line-oa": 180, linkedin: 90, pinterest: 9, facebook: 29, bluesky: 60, youtube: 60, instagram: 60 });
  assert.deepEqual([...en.HELPER_NETS].sort(), ["bluesky", "facebook", "gbp", "line-oa", "line-voom", "linkedin", "pinterest", "threads", "tiktok", "x"]);
  const was = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", threads: "Threads", x: "X", linkedin: "LinkedIn", "line-oa": "LINE", pinterest: "Pinterest", bluesky: "Bluesky", xiaohongshu: "小红书" };
  const own = { en: { "line-voom": "LINE short video", "instagram-story": "Instagram Story", "photo-story": "Story (photo post)", gbp: "Google Maps" },
    ja: { "line-voom": "LINE ショート動画", "instagram-story": "Instagram ストーリーズ", "photo-story": "ストーリーズ（写真投稿）", gbp: "Google マップ" } };
  for (const lang of ["en", "ja"]) { const got = run(lang).names; for (const [n, name] of Object.entries({ ...was, ...own[lang] })) assert.equal(got[n], name, `${n} ${lang}`); }
});

test("what is written into the page stays data", () => {
  usePlugins([{ id: "town-tube", name: "</script><b>", short: "</script><b>", plugin: true, ahead: 3, optional: true, send: "studio" }]);
  try {
    const html = withNets('<script type="application/json" id="nets">[]</script>\n<script>1</script>', pageNets());
    assert.equal(html.match(/<\/script>/g).length, 2);
    assert.equal(JSON.parse(/id="nets">([\s\S]*?)<\/script>/.exec(html)[1]).at(-3).name.includes("</script>") || pageNets().includes("\\u003c/script"), true);
    assert.equal(AUTO_LIMITS["town-tube"], 3); assert.ok(AUTO_NETS.includes("town-tube") && OPTIONAL_NETS.includes("town-tube"));
  } finally { usePlugins([]); }
  assert.ok(!AUTO_NETS.includes("town-tube") && !("town-tube" in AUTO_LIMITS) && !OPTIONAL_NETS.includes("town-tube"), "and gone again when it is off");
});

test("the new networks are off, wait for nobody and are never planned until switched on", () => {
  for (const n of NEW) {
    const c = SHARED.channels.find((x) => x.id === n);
    assert.equal(c.off, true); assert.equal(c.tier, "more"); assert.equal(switchedOff(n, SHARED), true);
    assert.equal(fitsNetwork({ slug: "cafe-lunch" }, n, SHARED), false);
    assert.equal(n in readyMap({ conns: { [n]: { connected: false } }, ytConnected: true, chrome: true }), false, "not connected: nothing waits on it");
    assert.equal(readyMap({ conns: { [n]: { connected: true } } })[n], true);
  }
});

test("the self-host page names every network under who can post it: the server itself, or your Chrome or a hand", () => {
  const doc = readFileSync(new URL("../docs/self-host.md", import.meta.url), "utf8").replace(/\s+/g, " ");
  const [, needs, server] = /\*\*Posting to ([^*]+?)\.\*\*.*?approved files\. (.+?) post from the server as usual\./.exec(doc);
  const videoNets = SHARED.channels.filter((c) => c.helper || c.send === "studio");  // the rest are a person's own writing, or a phone app
  for (const c of videoNets) {
    const name = { gbp: "Google Maps", "line-oa": "LINE", "line-voom": "LINE", webhook: "webhook" }[c.id] || c.short, here = c.send === "studio";
    assert.ok((here ? server : needs).includes(name), `${name} posts ${here ? "from the server" : "through Chrome or by hand"}`);
    assert.ok(!new RegExp(`\\b${name}\\b`).test(here ? needs : server), `${name} is named on the wrong side`);
  }
});

test("every network says who sends it, and one the studio books says how far ahead", () => {
  for (const c of all()) {
    assert.ok(["studio", "chrome", "hand"].includes(c.send), c.id); assert.ok(c.short, c.id);
    if (c.send === "chrome") assert.ok(c.ahead > 0, c.id);
    if (c.connector) assert.doesNotThrow(() => readFileSync(new URL(`../py/studio/connectors/${c.connector}.py`, import.meta.url)), c.id);
  }
});
