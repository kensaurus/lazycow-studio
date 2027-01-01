/**
 * FILE: test/x-account.test.mjs
 * PURPOSE: X is posted by hand until it is connected, then by the studio, and never by Chrome; the page counts and shows a
 *          post the way the connector sends it (py/studio/connectors/x.py).
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CHROME_NETS, chromeOn, mayRead, OPTIONAL_NETS, READ_NETS, readOn, readyMap, withChrome, withReads } from "../server/autoplan.mjs";
import { PERF_NETWORKS, RECIPES, SCHEDULERS, SIGNIN as CHROME_SIGNIN } from "../server/helper.mjs";
import { SIGNIN } from "../server/networks.mjs";
import { silentProblems } from "../server/problems.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const src = read("server/ui/js/78-x-account.js");
const page = (env = {}) => new Function("I18N", "chanOf", "connections", "tr", `${src}\nreturn { handUntil, xWords, xCount, xPrice };`)(
  { en: {}, ja: {} }, env.chanOf || (() => ({ chromeNever: true })), env.connections || {}, (k, v) => `${k}${v?.p ? ` ${v.p}` : ""}`);

test("Chrome never posts on X, connected or not", () => {
  assert.ok(!CHROME_NETS.includes("x") && !SCHEDULERS.includes("x"));
  assert.equal(chromeOn("x", { chrome: ["x"] }, true), false);
  assert.deepEqual(withChrome({}, "x", true, false).chrome, []);
  const s = read("server/review.mjs"), fn = s.slice(s.indexOf("function chromeRefusal"), s.indexOf("function setNetwork"));
  const refuse = new Function("channelsView", "NO_CHROME", "CHROME_NETS", "chromeNets", `${fn}\nreturn chromeRefusal;`)(() => ({ channels: [{ id: "x", name: "X" }] }), ["x"], CHROME_NETS, () => []);
  assert.match(refuse("x"), /forbids posting by a script/); assert.equal(refuse("bluesky"), "");
});

test("your Chrome never opens X, not even to read a number", () => {
  for (const list of [PERF_NETWORKS, READ_NETS, Object.keys(RECIPES), Object.keys(CHROME_SIGNIN)]) assert.ok(!list.includes("x"));
  assert.doesNotMatch(read("server/helper.mjs"), /https?:\/\/(?:www\.)?(?:x|twitter)\.com/);
  assert.equal(readOn("x", { reads: ["x"] }), false);
  assert.deepEqual(withReads({}, "x", true).reads, []);
  assert.deepEqual(mayRead([{ id: "x", chrome: false }]), []);
});

test("view counts are read in Chrome only where a person turned that on, also in an older project", () => {
  assert.equal(readOn("tiktok", {}), false); assert.equal(readOn("tiktok", { chrome: ["tiktok"] }), false, "posting there is another choice");
  const on = withReads({ chrome: ["linkedin"] }, "tiktok", true);
  assert.deepEqual([on.reads, on.chrome], [["tiktok"], ["linkedin"]]); assert.ok(readOn("tiktok", on));
  assert.deepEqual(withReads(withReads(on, "gbp", true), "tiktok", false).reads, ["gbp"]);
  const nets = [{ id: "tiktok", chrome: true, reads: false }, { id: "pinterest", chrome: false, reads: true }, { id: "gbp", reads: true, off: true }, { id: "line-oa", chrome: true }];
  assert.deepEqual(mayRead(nets), ["pinterest", "line-oa"], "LINE follows its posting switch: its list only says a booking was sent");
  assert.deepEqual(mayRead([{ id: "line-oa", chrome: false }]), []);
  const s = read("server/review.mjs"), job = s.slice(s.indexOf("function startPerfBrowser"), s.indexOf("function startPerfBrowser") + 2000);
  assert.match(job, /may\.includes\(n\.network\)/, "the job itself keeps to the switch, whoever starts it");
});

test("a booking past its time is not 'nothing goes out' where nobody reads the network", () => {
  const now = Date.parse("2027-01-20T12:00:00Z"), at = (d) => `2027-01-${d}T10:00:00Z`;
  const rows = [["02", "posted"], ["03", "posted"], ["04", "posted"], ["18", "scheduled"]].map(([d, status], i) => ({ id: i, slug: `r${i}`, network: "tiktok", at: at(d), status }));
  assert.deepEqual(silentProblems(rows, { nets: { tiktok: {} }, plan: { on: true, networks: ["tiktok"] } }, now), []);
});

test("the plan books X only while it is connected, and nothing waits on it before", () => {
  assert.ok(OPTIONAL_NETS.includes("x") && SIGNIN.includes("x"));
  assert.equal("x" in readyMap({ conns: { x: { connected: false } }, chrome: true }), false);
  assert.equal(readyMap({ conns: { x: { connected: true } } }).x, true);
});

test("by hand until it is connected; a sign-in that ended asks for it again", () => {
  assert.equal(page().handUntil("x"), true);
  assert.equal(page({ connections: { x: { connected: false, error: null } } }).handUntil("x"), true);
  assert.equal(page({ connections: { x: { connected: true } } }).handUntil("x"), false);
  assert.equal(page({ connections: { x: { connected: false, error: "ended" } } }).handUntil("x"), false);
  assert.equal(page({ chanOf: () => ({}) }).handUntil("bluesky"), false);
});

test("the empty row says X can be connected, and only for X", () => {
  const now = Date.parse("2026-12-31T00:00:00Z"), rows = [1, 2, 3].flatMap((d) => ["x", "linkedin"].map((network) => ({ network, status: "posted", at: `2026-11-0${d}T10:00:00Z` })));
  const out = silentProblems(rows, { nets: { x: { hand: true, api: true }, linkedin: { hand: true } }, plan: { on: true, networks: [] } }, now);
  const by = Object.fromEntries(out.map((p) => [p.net, p]));
  assert.match(by.x.detail, /paid service/); assert.equal(by.x.fix.href, "#/accounts"); assert.doesNotMatch(by.linkedin.detail, /paid service/);
});

test("the price is the one for what goes out", () => {
  const { xPrice, xWords } = page(), cost = { post: 0.015, link: 0.2 }, text = "Morning\nhttps://cafe.example";
  assert.equal(xPrice({ cost, links: "out" }, xWords(text, "out")), "xa.price 0.015 xa.nolink");
  assert.equal(xPrice({ cost, links: "keep" }, xWords(text, "keep")), "xa.plink 0.2");
});

test("the page shows and counts a post as the connector does (the same list: py/tests/test_x.py)", () => {
  const { xWords, xCount } = page();
  for (const c of JSON.parse(read("test/fixtures/x-text.json"))) assert.deepEqual([xWords(c.text, "out"), xWords(c.text, "keep"), xCount(c.text)], [c.out, c.keep, c.count], c.text);
});
