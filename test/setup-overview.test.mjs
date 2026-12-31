/**
 * FILE: test/setup-overview.test.mjs
 * PURPOSE: Settings › Overview says the same numbers as the pages its cards open, and never cuts a project's name inside
 *   a word (25 Dec 2026: "9 of 11 networks ready" and "5 keys saved" beside "10 ready" and "6 of 6"; "Bean&Brea / d").
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const body = (name) => { const at = html.indexOf(`function ${name}(`); assert.ok(at > 0, name); return html.slice(at, html.indexOf("\n}", at) + 2); };

test("the overview counts a network as ready by Accounts' own rule, one posted by hand too", () => {
  const nets = { youtube: {}, x: { upload: "https://x.com", chromeNever: true }, tiktok: {}, threads: { off: true }, facebook: {} };
  const env = { POST_NETS: Object.keys(nets), chanOf: (n) => nets[n], channelsSpec: { channels: nets }, profilesKit: {}, yt: { connected: true }, postsLog: [], isBooked: () => false,
    connections: { x: { connected: false, error: null }, facebook: { connected: false }, "instagram-story": { connected: true } }, helperView: { signins: { tiktok: true } }, helperMay: (n) => n === "tiktok", lsGet: (_, d) => d, signedByPosts: () => 0 };
  const inUse = html.match(/^const netsInUse = .*$/m)[0];
  const byHand = html.match(/^const handUntil = .*$/m)[0];
  const run = (kit) => new Function(...Object.keys(env), `${inUse}\n${byHand}\n${body("netState")}\n${body("suNets")}\nreturn suNets();`)(...Object.values({ ...env, profilesKit: kit }));
  const r = run({});
  assert.deepEqual(r.all, ["youtube", "x", "tiktok", "facebook"]);
  assert.deepEqual([...r.ready], ["youtube", "x", "tiktok"]);
  assert.equal(run(undefined).known, false, "no number before Accounts' facts are in");
  assert.match(html, /nets\.map\(\(n\) => \[n, netState\(n\)\]\)/, "Accounts asks the same rule");
});

test("the keys are counted in one place", () => {
  assert.match(body("suCards"), /keyCount\(\)/);
  assert.match(body("renderKeys"), /keyCount\(\)/);
});

test("the longest word of a project's name sets its size", () => {
  const suFit = new Function(`${html.match(/^const suFit = .*$/m)[0]}\nreturn suFit;`)();
  assert.equal(Number(suFit("Cafe")), 15);
  assert.ok(Number(suFit("Kumo Bean&Bread")) * 0.86 * 10 <= 98.1);
  assert.equal(suFit("Kumo Bean&Bread"), suFit("雲のBean&Bread"), "Japanese beside it may wrap anywhere");
  assert.equal(Number(suFit("")), 15);
  assert.doesNotMatch(html.match(/\.su-name \{[^}]*\}/)[0], /anywhere/);
});
