/**
 * FILE: test/accounts-counting.test.mjs
 * PURPOSE: Settings › Accounts stays on "counting bookings…" and keeps asking /api/profiles and /api/connections
 *   when those reads return 500 (Mushi report b36d273e, 6 Dec 2026). A failed profiles read was stored as null,
 *   which is also "not loaded yet", so every paint started both reads again. The posting log, blocked behind that,
 *   never arrived, and a failed log was drawn as still counting.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const html = assemblePage(ROOT).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const body = (name) => {
  const at = script.indexOf(`function ${name}(`);
  assert.ok(at > 0, name);
  return script.slice(at, script.indexOf("\n}", at) + 2);
};
const fn = (name) => script.slice(script.indexOf(`async function ${name}(`), script.indexOf("\n}", script.indexOf(`async function ${name}(`)) + 2);

const T = {
  "am.counting": "counting bookings…", "am.booked": "{n} booked", "am.nonext": "nothing booked", "am.ready": "ready",
  "am.hub": "{n} networks", "am.title": "How posts leave", "am.label": "map", "am.hint": "hint", "am.nets": "{n} networks",
  "load.servererr": "The studio answered with a problem: {e}", "load.retry": "The studio is not answering yet. Trying again…",
};
const tr = (k, v = {}) => (T[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const esc = (s) => String(s ?? "");

function mapHtml(state) {
  const wait = script.includes("function bookingsWait(") ? body("bookingsWait") + "\n" : "";
  const AM_HOW = { studio: { cls: "k-api", icon: "send", name: "am.api", what: "am.api.d" }, helper: { cls: "k-chrome", icon: "link", name: "am.chrome", what: "am.chrome.d" }, hand: { cls: "k-hand", icon: "download", name: "am.hand", what: "am.hand.d" } };
  const env = {
    unseenNet: () => null, ncFound: () => "", ...state, tr, esc, connections: {}, NET_NAME: { youtube: "YouTube" }, chanOf: () => ({ account: "me" }), chOf: (n) => n,
    netLogo: () => "", AM_HOW, accMap: { node: null, seen: new Set(), shown: null, open: true }, ico: () => "", WORKSPACE: "Cafe",
    whenText: (s) => s, bookedAhead: () => state.postsLog.filter((p) => ["scheduled", "queued", "planned"].includes(p.status)),
    mapNode: (o) => `[${o.nums || ""}|${o.label || ""}]`,
    wireMap: (o) => o.hub + o.branches.map((b) => b.node(0) + b.kids.map((k) => k(0)).join("")).join(""),
    mapDetail: () => "", countHtml: (icon, n, tip) => `[${n}|${tip}]`, moCalm: () => true, matchMedia: () => ({ matches: false }), lang: "en", window: globalThis,
  };
  globalThis.window = globalThis;
  const names = Object.keys(env);
  const src = `${readFileSync(new URL("../server/ui/js/00-counts.js", import.meta.url), "utf8")}
${wait}${body("accMapHtml")}\nreturn accMapHtml(["youtube"], { youtube: { how: "studio", group: "ready", who: "" } }, { viaChrome: false, chromeOn: false, ws: { name: "Cafe" } });`;
  return new Function(...names, src)(...names.map((k) => env[k]));
}

test("a failed posting log is the studio's answer, not counting bookings", () => {
  const out = mapHtml({ postsLog: [], postsLogIn: false, postsFailed: true, postsError: "Python is not set up yet (nothing at /x/python)" });
  assert.match(out, /The studio answered with a problem: Python is not set up yet/);
  assert.doesNotMatch(out, /counting bookings/);
});

test("while the posting log has not been asked, the map still says it is counting", () => {
  const out = mapHtml({ postsLog: [], postsLogIn: false, postsFailed: false, postsError: "" });
  assert.match(out, /counting bookings/);
});

test("once the posting log is in, the map counts bookings", () => {
  const at = new Date(Date.now() + 86400000).toISOString();
  const out = mapHtml({ postsLog: [{ network: "youtube", status: "scheduled", at }], postsLogIn: true, postsFailed: false, postsError: "" });
  assert.match(out, /1 booked/);
  assert.doesNotMatch(out, /counting bookings/);
});

test("a failed profiles read does not ask /api/profiles and /api/connections again on the next paint", async () => {
  const src = `
    let profilesKit = null, connections = {}, helperView = null, page = "accounts";
    const atHome = () => true;
    let n = 0;
    const api = (path) => { n += 1; paths.push(path); if (n > 9) return new Promise(() => {}); return Promise.reject(new Error("Python is not set up yet")); };
    const paths = [];
    const renderHome = () => { if (profilesKit === null) { profilesKit = undefined; loadAccounts(); } };
    ${fn("loadAccounts")}
    if (profilesKit === null) { profilesKit = undefined; loadAccounts(); }
    await new Promise((r) => setTimeout(r, 40));
    return { n, profilesKit, paths };
  `;
  const got = await new Function(`return (async () => { ${src} })();`)();
  assert.deepEqual(got.paths, ["/api/connections", "/api/profiles", "/api/helper"]);
  assert.notEqual(got.profilesKit, null);
  assert.equal(typeof got.profilesKit, "object");
});

test("a network that posts but is shown to no one says so on the map, not Ready", () => {
  const seen = mapHtml({ postsLog: [], postsLogIn: true, postsFailed: false, postsError: "" });
  assert.match(seen, /YouTube\. am\.api\. ready\./);
  const unseen = mapHtml({ postsLog: [], postsLogIn: true, postsFailed: false, postsError: "", unseenNet: () => ({ measured: 6 }) });
  assert.match(unseen, /YouTube\. am\.api\. t43_acc\.unseen\./);
});

test("a problem the connection check found is said on the map too, not Ready (24 Dec)", () => {
  const line = script.match(/const ncFound = [^\n]+/)[0];
  const found = (checks) => new Function("ncView", "chOf", `${line} return ncFound("youtube");`)({ networks: [{ network: "x", checks: [{ ok: false }] }, { network: "youtube", checks }] }, (n) => n);
  assert.equal(found([{ ok: true }, { ok: null }, { ok: false }]), "bad"); assert.equal(found([{ ok: true }, { ok: null }]), "warn"); assert.equal(found([{ ok: true }]), "", "another network's problem is not this one's");
  const map = (f) => mapHtml({ postsLog: [], postsLogIn: true, postsFailed: false, postsError: "", ncFound: () => f });
  assert.match(map("bad"), /YouTube\. am\.api\. nc\.fix\./); assert.match(map("warn"), /YouTube\. am\.api\. nc\.look\./);
});
