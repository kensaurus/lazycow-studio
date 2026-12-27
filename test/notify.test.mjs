/**
 * FILE: test/notify.test.mjs
 * PURPOSE: Alerts (server/notify.mjs, server/routes/notify.mjs): what is sent, that each thing is sent once (also after
 *          a restart), that a failing receiver harms nothing, and that no address, key, e-mail or path ever shows.
 * OVERVIEW: A small HTTP server on this computer stands in for ntfy and for a webhook. Nothing goes out to the web.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { checkAddress, clean, createAlerts, deliver, filmDay, messageOf, problemAlerts, reachable, requestOf, signature, SWITCHES } from "../server/notify.mjs";
import { findProblems } from "../server/problems.mjs";
import { notifyRoutes } from "../server/routes/notify.mjs";

const HOUR = 3600e3, T0 = Date.parse("2026-12-22T10:00:00Z");  // a Tuesday
let server, base, got, answer, data, clock, know, vaulted;
const dirs = [];

before(async () => {
  server = createServer((req, res) => {
    // Beside the whole suite another test can still ask its own, closed studio "are you up?" on this port number.
    if (req.url === "/api/health") return void res.writeHead(404).end();
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => { got.push({ url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString("utf8") }); answer(res); });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
beforeEach(() => {
  got = []; answer = (res) => res.writeHead(200).end("ok"); clock = T0; vaulted = null;
  data = mkdtempSync(join(tmpdir(), "lazycow-alerts-")); dirs.push(data);
  know = { problems: [], reels: [], posts: [], busy: [] };
});

/** The alerts of the test project; called again, it is the studio after a restart. */
const start = (more = {}) => createAlerts({ data, studio: "9.9.9", tz: "Asia/Tokyo", now: () => clock, project: () => ({ id: "cafe", name: "Café Kumo" }), known: async () => know,
  send: (r) => deliver(r, { timeoutMs: 300, waits: [5, 5] }),
  vault: async (action, input) => {
    if (action === "read") return vaulted;
    vaulted = action === "save" ? input : null;
    mkdirSync(join(data, "secrets"), { recursive: true });
    if (vaulted) writeFileSync(join(data, "secrets", "alerts.bin"), "sealed"); else rmSync(join(data, "secrets", "alerts.bin"), { force: true });
    return {};
  }, ...more });
const post = (id, status, more = {}) => ({ id, slug: `r${id}`, network: "youtube", status, at: new Date(T0 - HOUR).toISOString(), ...more });
const missed = (...posts) => findProblems({ posts, now: T0 });
const events = () => got.map((g) => JSON.parse(g.body).event);
async function on(alerts, more = {}) {
  await alerts.save({ on: true, kind: "webhook", address: `${base}/hook/very-secret-path`, ...more });
  await alerts.tick();
  return alerts;
}

test("a post that failed is one alert, once, also after a restart; what was there before is not sent", async () => {
  know.problems = missed(post(1, "failed"));
  const a = await on(start());
  assert.equal(got.length, 0, "the old problem was already on the page when alerts were switched on");
  know.problems = missed(post(1, "failed"), post(2, "failed", { note: "YouTube 403" }));
  await a.tick(); await a.tick();
  await start().tick();
  assert.equal(got.length, 1);
  const m = JSON.parse(got[0].body);
  assert.deepEqual([m.version, m.event, m.test, m.project, m.items.length], [1, "post.failed", false, { id: "cafe", name: "Café Kumo" }, 1]);
  assert.deepEqual([m.items[0].id, m.items[0].reel, m.items[0].network, m.items[0].page], ["missed:2", "r2", "youtube", "#/posting"]);
  assert.match(m.title, /^r2 did not go out on YouTube$/);
  assert.match(m.body, /YouTube 403/);
  assert.equal(m.text, `${m.title}\n${m.body}`);
});

test("a gap of one check is the same problem; one that comes back a day later is a new one", async () => {
  const a = await on(start());
  know.problems = missed(post(3, "missed"));
  await a.tick();
  for (const [hours, problems, sent] of [[1, [], 1], [2, missed(post(3, "missed")), 1], [3, [], 1], [30, missed(post(3, "missed")), 2]]) {
    clock = T0 + hours * HOUR; know.problems = problems;
    await a.tick();
    assert.equal(got.length, sent, `after ${hours} h`);
  }
  assert.deepEqual(events(), ["post.missed", "post.missed"]);
});

test("several at once are one message, and the next of its kind waits ten minutes", async () => {
  const a = await on(start());
  know.problems = missed(...Array.from({ length: 12 }, (_, i) => post(i + 1, "failed")));
  await a.tick();
  assert.equal(got.length, 1);
  const m = JSON.parse(got[0].body);
  assert.equal(m.title, "12 posts did not go out");
  assert.match(m.body, /and 2 more$/);
  assert.equal(m.items.length, 12);
  know.problems = missed(...Array.from({ length: 14 }, (_, i) => post(i + 1, "failed")));
  await a.tick();
  assert.equal(got.length, 1);
  clock += 11 * 60e3;
  await a.tick();
  assert.deepEqual(JSON.parse(got[1].body).items.map((i) => i.id).sort(), ["missed:13", "missed:14"]);
});

test("a sign-in is told when it is ending, also one that was ending already, and once more when it has ended", async () => {
  const until = (h) => ({ bluesky: { connected: true, account: "@shop.example", until: new Date(T0 + h * HOUR).toISOString() } });
  const at = (h) => findProblems({ connections: until(48), now: T0 + h * HOUR });
  know.problems = at(0);
  const a = await on(start());
  for (const h of [0, 24, 49, 50]) { clock = T0 + h * HOUR; know.problems = at(h); await a.tick(); }
  assert.deepEqual(events(), ["signin.expiring", "signin.expired"]);
});

test("a reel that waits for review, in Japanese; not one being made, approved or marked Don't post", async () => {
  const reel = (slug, more = {}) => ({ slug, title: "朝の霧", rendered: true, status: "rendered", ...more });
  const a = await on(start(), { lang: "ja" });
  know = { problems: [], busy: ["made"], posts: [{ slug: "off", status: "skipped" }], reels: [reel("fog-1"), reel("made"), reel("off"), reel("yes", { status: "approved" }), reel("sample", { house: true })] };
  await a.tick();
  const m = JSON.parse(got[0].body);
  assert.deepEqual([m.event, m.language, m.title, m.items.map((i) => i.reel)], ["reel.ready", "ja", "fog-1の確認をお願いします", ["fog-1"]]);
  know.reels = null;  // the reel list could not be read: nothing is forgotten
  clock += 20 * HOUR; await a.tick();
  know.reels = [reel("fog-1")]; await a.tick();
  assert.equal(got.length, 1);
});

test("the film-next list goes out once a week, from 9:00 of the chosen day in the audience's time", async () => {
  assert.equal(filmDay(Date.parse("2026-12-24T23:59:00Z"), 5, "Asia/Tokyo"), "2026-12-18", "Friday 08:59 in Tokyo: still last week's");
  assert.equal(filmDay(Date.parse("2026-12-25T00:00:00Z"), 5, "Asia/Tokyo"), "2026-12-25");
  assert.equal(filmDay(Date.parse("2026-12-25T00:00:00Z"), 5, "America/New_York"), "2026-12-18", "Thursday evening there");
  writeFileSync(join(data, "film-next.json"), JSON.stringify({ themes: ["fire"], data: [{ theme: "fire", title: "焚き火", need: "a campfire at night", needJa: "夜の焚き火", left: 1 }] }));
  const a = await on(start());
  assert.equal(got.length, 0, "not on the day it is switched on");
  clock = Date.parse("2026-12-26T03:00:00Z");  // the computer was off on Friday
  await a.tick(); await a.tick(); await start().tick();
  assert.equal(got.length, 1);
  const m = JSON.parse(got[0].body);
  assert.deepEqual([m.event, m.title], ["film.next", "What to film next (1)"]);
  assert.match(m.body, /a campfire at night/);
  clock += 7 * 24 * HOUR; await a.tick();
  assert.equal(got.length, 2);
});

test("a switch that is off sends nothing, and switched on again it starts from now", async () => {
  const a = await on(start(), { events: { "post.failed": false } });
  know.problems = missed(post(1, "failed"));
  await a.tick();
  await a.save({ events: { "post.failed": true } }); await a.tick();
  assert.equal(got.length, 0);
  await a.save({ on: false }); know.problems = missed(post(1, "failed"), post(2, "failed")); await a.tick();
  await a.save({ on: true }); await a.tick();
  assert.equal(got.length, 0, "what happened while it was off is on the page");
});

test("a receiver that is down: a few tries, the reason shown, nothing thrown, and the alert is kept for later", async () => {
  const a = await on(start());
  answer = (res) => res.writeHead(503).end();
  know.problems = missed(post(1, "failed"));
  await a.tick();
  assert.equal(got.length, 3, "one send and two more tries");
  assert.deepEqual([a.view().last.ok, a.view().last.error], [false, "It answered with an error (503)."]);
  answer = (res) => res.writeHead(200).end();
  await a.tick();
  assert.equal(got.length, 3, "not every tick");
  clock += 31 * 60e3; await a.tick(); await a.tick();
  assert.equal(got.length, 4);
  assert.equal(new Set(got.map((g) => g.headers["x-lazycow-delivery"])).size, 1, "the same id, so a receiver can drop a second copy");
  assert.equal(a.view().last.ok, true);
});

test("the wait ends when the cause is gone: a new key, a test that arrives, or the network back within half an hour", async () => {
  for (const fix of [(a) => a.save({ key: "the-right-one" }), (a) => a.test()]) {
    data = mkdtempSync(join(tmpdir(), "lazycow-alerts-")); dirs.push(data); got = []; clock = T0; know.problems = [];
    const a = await on(start());
    answer = (res) => res.writeHead(401).end(); know.problems = missed(post(1, "failed"));
    for (let h = 0; h < 8; h++) { await a.tick(); clock += HOUR; }
    answer = (res) => res.writeHead(200).end(); got = [];
    await fix(a); await a.tick();
    assert.deepEqual(events().filter((e) => e !== "test"), ["post.failed"]);
  }
  let online = true;
  const sent = [], b = await on(start({ send: async (r) => { sent.push(online); return online ? { ok: true, status: 200, error: null } : { ok: false, status: null, error: "offline", unsent: true }; } }));
  await b.save({ events: { "post.failed": false } }); await b.tick(); know.problems = []; await b.save({ events: { "post.failed": true } }); await b.tick();
  online = false; know.problems = missed(post(2, "failed"));
  for (let h = 0; h < 10; h++) { await b.tick(); clock += HOUR; }
  online = true; sent.length = 0; await b.tick();
  assert.deepEqual(sent, [true], "after ten hours offline it goes out at the next look, not hours later");
});

test("a receiver that takes the message but answers too late is asked less and less often; nobody there is told apart", async () => {
  const a = await on(start({ send: (r) => deliver(r, { timeoutMs: 150, waits: [] }) }));
  answer = () => {}; know.problems = missed(post(1, "failed"));  // it has the message and says nothing
  for (let i = 0; i < 48; i++) { await a.tick(); clock += HOUR / 2; }
  assert.ok(got.length >= 4 && got.length <= 8, `a day: ${got.length} times`);
  const late = await deliver({ url: `${base}/x`, headers: {}, body: "" }, { timeoutMs: 100, waits: [] });
  const nobody = await deliver({ url: "http://127.0.0.1:9/x", headers: {}, body: "" }, { waits: [], fetch: async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }); } });
  assert.deepEqual([late.unsent, nobody.unsent], [undefined, true]);
  // A machine that is asleep drops the connection without a word: the same timeout, but nothing arrived.
  const asleep = await deliver({ url: `${base}/x`, headers: {}, body: "" }, { timeoutMs: 100, waits: [], reach: async () => false });
  assert.deepEqual([asleep.unsent, asleep.error], [true, "No answer in time."]);
  assert.deepEqual([await reachable(`${base}/x`), await reachable("http://127.0.0.1:1/x")], [true, false]);
});

test("no redirect is followed, a refusal is not tried again, and silence ends", async () => {
  const send = (timeoutMs) => deliver({ url: `${base}/x`, headers: {}, body: "{}" }, { timeoutMs, waits: [5] });
  answer = (res) => res.writeHead(307, { location: `${base}/elsewhere` }).end();
  assert.match((await send()).error, /leads to another one/);
  assert.deepEqual(got.map((g) => g.url), ["/x"]);
  got = []; answer = (res) => res.writeHead(403).end("the body is never shown");
  assert.deepEqual([await send(), got.length], [{ ok: false, status: 403, error: "It was refused (403): check the address and the key.", ja: "拒否されました（403）。アドレスとキーを確かめてください。" }, 1]);
  got = []; answer = () => {};
  assert.deepEqual([(await send(250)).error, got.length], ["No answer in time.", 2]);
  assert.equal((await deliver({ url: "http://127.0.0.1:1/very-secret", headers: {}, body: "" }, { waits: [] })).ok, false);
});

test("ntfy gets a push: the topic from the address, any language, louder when it is red, the token as a header", async () => {
  const a = start();
  await a.save({ on: true, kind: "ntfy", address: `${base}/my-topic_1`, key: "tk_abc", lang: "ja" });
  assert.equal((await a.test()).ok, true);
  const p = JSON.parse(got[0].body);
  assert.deepEqual([got[0].url, got[0].headers.authorization, p.topic, p.title, p.priority], ["/", "Bearer tk_abc", "my-topic_1", "テストです", 3]);
  const m = messageOf("post.failed", problemAlerts(missed(post(1, "failed", { note: "失敗".repeat(900) }))), { now: T0, project: { id: "a", name: "A" }, studio: "1" });
  const r = JSON.parse(requestOf("ntfy", { address: "https://push.example/sub/topic" }, m).body);
  assert.equal(r.priority, 4);
  assert.ok(Buffer.byteLength(r.message) < 4096, "ntfy turns a longer message into a file");
  assert.equal(requestOf("ntfy", { address: "https://push.example/sub/topic" }, m).url, "https://push.example/sub/");
});

test("a signed webhook can be checked by the receiver, and is not signed without a secret", async () => {
  const a = await on(start(), { key: "s3cret" });
  await a.test();
  const h = got[0].headers;
  assert.equal(h["x-lazycow-signature"], `sha256=${signature("s3cret", h["x-lazycow-timestamp"], got[0].body)}`);
  assert.equal(h["x-lazycow-event"], "test");
  await a.save({ address: `${base}/other` });  // a new place never gets the old secret
  await a.test();
  assert.equal(got[1].headers["x-lazycow-signature"], undefined);
  assert.equal(a.view().key.set, false);
});

test("only http and https, no password in the address, and an ntfy address ends with its topic", () => {
  assert.deepEqual(checkAddress("ntfy", "my-topic"), { address: "https://ntfy.sh/my-topic", host: "ntfy.sh" });
  assert.equal(checkAddress("webhook", " http://localhost:5678/webhook/a?b=1#c ").address, "http://localhost:5678/webhook/a?b=1");
  for (const [kind, bad] of [["webhook", "file:///etc/passwd"], ["webhook", "ftp://a.example/x"], ["webhook", "javascript:alert(1)"], ["webhook", "https://me:pw@a.example.com/"], ["webhook", "nonsense"],
    ["ntfy", "https://ntfy.sh/"], ["ntfy", "https://ntfy.sh/a topic"], ["ntfy", "https://ntfy.sh/t?x=1"]]) assert.throws(() => checkAddress(kind, bad), { code: "bad_input" }, bad);
});

test("e-mails, paths, keys and link paths are taken out of a message; a reel's name and the reason stay", () => {
  const key = "EAAB" + "z9Q".repeat(12);
  const note = `Meta 400 for me.you@shop.example.com: C:\\Users\\My Name\\reels\\a.mp4 and /home/me/data/x.json, token=${key} ${key} see https://graph.example/v1/me?access_token=${key}`;
  const p = missed(post(1, "failed", { slug: "ex-why-the-fog-comes-in-autumn-1108-3", note }));
  p.push({ id: "job:helper-fire-1107-tiktok", level: "red", title: "Posting", detail: note, ja: { title: "投稿", detail: note }, fix: { href: "#/log/activity" } });
  for (const ja of [false, true]) {
    const all = JSON.stringify(problemAlerts(p, ja));
    for (const hidden of ["me.you", "shop.example.com", "My Name", "reels", "a.mp4", "/home", "x.json", key, "/v1"]) assert.ok(!all.includes(hidden), `${hidden} in ${all}`);
    assert.match(all, /ex-why-the-fog-comes-in-autumn-1108-3/);
    assert.match(all, /Meta 400/);
  }
  assert.deepEqual([problemAlerts(p)[1].event, problemAlerts(p)[1].reel, problemAlerts(p)[1].network], ["post.failed", "fire-1107", "tiktok"]);
  for (const same of ["1 / 2 / 3 days left", "Tue, 22 Dec, 19:00", "and/or", "@shop.bsky.social is signed out"]) assert.equal(clean(same), same);
});

test("the routes: the address and the key go in and never come out, not in an error, a file or the log", async () => {
  const lines = [], log = console.error;
  console.error = (...x) => lines.push(x.join(" "));
  try {
    const handle = notifyRoutes({ alerts: start(), body: async (r) => r.said, send: (res, status, said) => Object.assign(res, { status, said }) });
    const ask = async (method, path, said) => { const res = {}; assert.equal(await handle({ method, said }, res, new URL(`http://x${path}`)), true); return res; };
    assert.deepEqual((await ask("GET", "/api/alerts")).said, { on: false, kind: "ntfy", lang: "en", filmDay: 5, events: Object.fromEntries(SWITCHES.map((e) => [e, true])), address: { set: false, host: null }, key: { set: false }, last: null });
    assert.equal((await ask("POST", "/api/alerts/test", {})).status, 409);
    assert.deepEqual([(await ask("POST", "/api/alerts", { on: true })).status, (await ask("POST", "/api/alerts", { on: true })).said.code], [409, "no_address"]);
    const all = [];
    all.push(await ask("POST", "/api/alerts", { on: true, kind: "webhook", address: `${base}/hook/very-secret-path`, key: "very-secret-key" }));
    all.push(await ask("POST", "/api/alerts/test", {}));
    assert.deepEqual([all[1].said.ok, all[0].said.address, all[0].said.key], [true, { set: true, host: base.slice(7) }, { set: true }]);
    answer = (res) => res.writeHead(404).end();
    all.push(await ask("POST", "/api/alerts/test", {}), await ask("POST", "/api/alerts", { kind: "ntfy" }), await ask("POST", "/api/alerts", { address: "https://u:very-secret-pw@a.example.com" }), await ask("GET", "/api/alerts"));
    assert.deepEqual(all.slice(2).map((r) => r.status), [200, 400, 400, 200]);
    for (const bad of [{ events: { nonsense: true } }, { events: { signin: 1 } }, { filmDay: 7 }, { on: "yes" }, { lang: "fr" }, { key: "two\nlines" }]) assert.equal((await ask("POST", "/api/alerts", bad)).status, 400, JSON.stringify(bad));
    const seen = JSON.stringify(all) + lines.join() + readFileSync(join(data, "alerts.json"), "utf8") + readFileSync(join(data, "alerts-state.json"), "utf8");
    assert.ok(!seen.includes("very-secret"), seen);
    const none = await ask("POST", "/api/alerts", { address: "" });
    assert.deepEqual([none.said.on, none.said.address.set, vaulted], [false, false, null]);
    assert.equal(await handle({ method: "GET" }, {}, new URL("http://x/api/other")), false);
  } finally { console.error = log; }
});

test("a studio for looking only sends nothing by itself, and a crash while looking stays inside", async () => {
  await on(start());
  know.problems = missed(post(1, "failed"));
  await start({ quiet: true }).tick();
  assert.equal(got.length, 0);
  const log = console.error; console.error = () => {};
  try { await start({ known: async () => { throw new Error("the helper stopped"); } }).tick(); } finally { console.error = log; }
  await start().tick();
  assert.equal(got.length, 1);
});

test("a backup put back on another computer has the choices but not the address: off, and nothing is tried", async () => {
  await on(start());
  rmSync(join(data, "secrets"), { recursive: true });
  know.problems = missed(post(1, "failed"));
  const a = start();
  await a.tick();
  assert.deepEqual([a.view().on, a.view().address, got.length], [false, { set: false, host: null }, 0]);
});
