/**
 * FILE: test/door.test.mjs
 * PURPOSE: The way in from outside (server/door.mjs, server/routes/anywhere.mjs): who gets past it, who does not, and that
 *          nothing about the studio's own port changed. Also the quantum check (server/quantum.mjs).
 * OVERVIEW: The rules on their own, with a clock of the test's; Tailscale with a made-up command; then a real studio with a
 *           door that is on, asked over its real ports.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { CODE_MINUTES, CODE_TRIES, createDoor, DEVICE_DAYS, deviceName, doorPort, passedOn, quantumSafe, signInPage, tailscale } from "../server/door.mjs";
import { isQuantumSafe } from "../server/quantum.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const folder = (t) => { const d = mkdtempSync(join(tmpdir(), "lc-door-")); t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5 })); return d; };
const cookieOf = (set) => ({ cookie: set.split(";")[0] });

test("a device gets in with the code, once, and is known by its cookie afterwards", (t) => {
  const file = join(folder(t), "anywhere.json"), door = createDoor({ file });
  assert.throws(() => door.enter({ code: "ABCD2345" }), { code: "no_code" }, "no code is open");
  const { code } = door.newCode();
  assert.match(code, /^[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
  const { id, cookie } = door.enter({ code: code.toLowerCase().replace("-", " "), name: "Chrome <b>· Android", login: "me@example.com" });
  assert.match(cookie, /^__Host-lazycow_device=.*; Path=\/; Secure; HttpOnly; SameSite=Lax/);
  assert.equal(door.who(cookieOf(cookie)).id, id);
  assert.doesNotMatch(door.list()[0].name, /[<>]/);
  assert.throws(() => door.enter({ code }), { code: "no_code" }, "a code works once");
  const secret = cookie.split(";")[0].split(".")[1], kept = readFileSync(file, "utf8");
  assert.ok(!kept.includes(secret), "the secret itself is never on disk");
  assert.ok(!JSON.stringify(door.list()).includes("hash"), "and its hash never leaves the server");
  assert.equal(createDoor({ file }).who(cookieOf(cookie)).id, id, "another studio of this person knows the device too");
  assert.equal(door.who({ cookie: `__Host-lazycow_device=${id}.${"A".repeat(43)}` }), null);
  assert.equal(door.forget(id), true);
  assert.equal(door.who(cookieOf(cookie)), null, "a removed device is out at once");
});

test("a code ends by itself, and guessing ends it sooner", (t) => {
  let clock = 1e12; const door = createDoor({ file: join(folder(t), "a.json"), now: () => clock });
  const first = door.newCode(); clock += CODE_MINUTES * 60e3 + 1;
  assert.throws(() => door.enter({ code: first.code }), { code: "no_code" });
  const second = door.newCode();
  for (let i = 0; i < CODE_TRIES; i++) assert.throws(() => door.enter({ code: `WRNG-22${20 + i}` }));
  assert.throws(() => door.enter({ code: second.code }), { code: "no_code" }, "the right code is closed too");
  const busy = door.newCode();
  for (let i = 0; i < CODE_TRIES; i++) assert.throws(() => door.enter({ code: `WRNG-22${20 + i}`, login: "neighbour@example.com" }));
  assert.throws(() => door.enter({ code: busy.code, login: "neighbour@example.com" }), { code: "no_code" }, "who guessed is shut out");
  assert.ok(door.enter({ code: busy.code, login: "me@example.com" }).id, "and cannot stop anybody else");
  const third = door.newCode(), { cookie } = door.enter({ code: third.code });
  clock += DEVICE_DAYS * 86400e3 + 1;
  assert.equal(door.who(cookieOf(cookie)), null, "a device nobody used for 90 days is out");
});

test("a removal that could not be saved is said, tried again, and another studio's change is never undone", (t) => {
  const dir = folder(t), file = join(dir, "a.json"), a = createDoor({ file }), b = createDoor({ file });
  const one = a.enter({ code: a.newCode().code, name: "One" }), two = a.enter({ code: a.newCode().code, name: "Two" });
  assert.equal(b.list().length, 2);
  assert.equal(b.forget(one.id), true);
  a.setOn(4317, { https: 443, url: "https://k.ts.net" });  // A writes after B removed: B's removal stays
  assert.deepEqual(a.list().map((d) => d.id), [two.id]); assert.equal(a.who(cookieOf(one.cookie)), null);
  const kept = readFileSync(file, "utf8"); rmSync(file); mkdirSync(file);  // nothing can be written over a folder
  assert.throws(() => a.setOn(4317, null)); rmSync(file, { recursive: true }); writeFileSync(file, kept);
  assert.equal(a.forget(two.id), true, "the retry really removes it");
  assert.deepEqual(createDoor({ file }).list(), []);
  assert.deepEqual(readdirSync(dir), ["a.json"], "no lock and no half file stays behind");
});

test("a broken file lets nobody in", (t) => {
  const file = join(folder(t), "a.json"); writeFileSync(file, "{ not json");
  const door = createDoor({ file });
  assert.deepEqual(door.list(), []); assert.equal(door.on(4317), null);
});

test("Tailscale: one thing to do at a time, a way in that is in use is left alone, never the open internet", async () => {
  const say = (answers) => { const asked = []; return { asked, run: async (args) => { asked.push(args.join(" ")); const a = answers[args.slice(0, 2).join(" ")]; return a === undefined ? { code: 0, out: "{}", err: "" } : typeof a === "string" ? { code: 0, out: a, err: "" } : a; } }; };
  assert.equal((await tailscale(async () => ({ code: "missing", out: "", err: "" })).look()).state, "missing");
  assert.equal((await tailscale(say({ "status --json": '{"BackendState":"NeedsLogin"}' }).run).look()).state, "signin");
  const self = { BackendState: "Running", Version: "1.106.4-t1", Self: { DNSName: "k.tail1.ts.net." } };
  assert.equal((await tailscale(say({ "status --json": JSON.stringify(self) }).run).look()).state, "https");
  assert.deepEqual(await tailscale(say({ "status --json": JSON.stringify({ ...self, CertDomains: ["k.tail1.ts.net"] }) }).run).look(), { version: "1.106.4", quantum: true, state: "ready", name: "k.tail1.ts.net" });
  const other = say({ "serve status": JSON.stringify({ TCP: { 443: { HTTPS: true } }, Web: { "k.tail1.ts.net:443": { Handlers: { "/": { Proxy: "http://127.0.0.1:3000" } } } } }) });
  assert.deepEqual(await tailscale(other.run).open("k.tail1.ts.net", 4337), { https: 8443, url: "https://k.tail1.ts.net:8443" });
  assert.ok(!other.asked.join().includes("funnel"));
  await assert.rejects(tailscale(say({ "serve status": JSON.stringify({ AllowFunnel: { "k.tail1.ts.net:443": true } }) }).run).open("k.tail1.ts.net", 4337), { code: "funnel" });
  await assert.rejects(tailscale(say({ "serve --bg": { code: 1, out: "", err: "Serve is not enabled. visit: https://login.tailscale.com/f/serve?node=abc" } }).run).open("k.tail1.ts.net", 4337), (e) => e.code === "allow" && e.link === "https://login.tailscale.com/f/serve?node=abc");
});

test("small things: names, proxies, versions, key exchanges", () => {
  assert.equal(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X) Version/20.0 Mobile Safari/604.1"), "Safari · iPhone");
  assert.equal(doorPort(4317), 4337);
  assert.ok(passedOn({ "x-forwarded-for": "1.2.3.4" }) && passedOn({ "cf-connecting-ip": "1.2.3.4" }) && !passedOn({ host: "127.0.0.1:4317" }));
  assert.ok(quantumSafe("1.106.4") && quantumSafe("2.0.0") && !quantumSafe("1.98.2") && !quantumSafe(""));
  assert.ok(isQuantumSafe("X25519MLKEM768") && !isQuantumSafe("X25519"));
  assert.match(signInPage("abc"), /<script nonce="abc">/);
});

/* A real studio, its door open. fetch() may not set Host, so the requests are written with node:http. */
const ask = (port, path, { method = "GET", headers = {}, body = "" } = {}) => new Promise((ok, no) => {
  const r = request({ host: "127.0.0.1", port, path, method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...headers } }, (res) => { let s = ""; res.setEncoding("utf8"); res.on("data", (x) => (s += x)); res.on("end", () => ok({ status: res.statusCode, headers: res.headers, text: s })); });
  r.on("error", no); r.end(body);
});
test("the door of a running studio", async (t) => {
  const dir = folder(t), port = 20000 + Math.floor(Math.random() * 12000), at = doorPort(port), host = "k.tail1.ts.net", home = join(dir, "home");
  for (const d of ["home", "data", "projects", "footage"]) mkdirSync(join(dir, d));
  // The door as a person left it: on, with one phone paired.
  const made = createDoor({ file: join(home, "anywhere.json") }); made.setOn(port, { https: 443, url: `https://${host}` });
  const phone = made.enter({ code: made.newCode().code, name: "Phone" });
  const child = spawn(process.execPath, ["server/review.mjs"], { cwd: ROOT, stdio: "ignore", env: { ...process.env, STUDIO_PORT: String(port), STUDIO_HOME: home, STUDIO_DATA: join(dir, "data"), STUDIO_PROJECTS: join(dir, "projects"), STUDIO_SOURCE: join(dir, "footage"), STUDIO_API_TOKEN: "", STUDIO_ALLOWED_HOSTS: "", STUDIO_HOST: "", STUDIO_QUIET: "1" } });
  t.after(() => new Promise((ok) => { child.once("exit", ok); child.kill(); }));
  for (let i = 0; i < 100; i++) { try { await ask(at, "/api/health", { headers: { host } }); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const door = (path, o = {}) => ask(at, path, { ...o, headers: { host, ...o.headers } }), paired = cookieOf(phone.cookie);

  assert.equal((await door("/", { headers: { host: `127.0.0.1:${at}` } })).status, 403, "only its own name");
  const page = await door("/");
  assert.match(page.text, /Add this device/); assert.doesNotMatch(page.text, /id="home"/);
  assert.match(page.headers["content-security-policy"], /script-src 'nonce-/);
  for (const path of ["/api/overview", "/api/anywhere", "/api/health/", "/file?p=x", "/docs/api.md", "/ui/x.js"]) assert.equal((await door(path)).status, 401, path);
  assert.equal((await door("/api/health")).text, '{"ok":true}');
  assert.equal((await door("/api/restart", { method: "POST", body: "{}" })).status, 401);
  assert.equal((await door("/api/anywhere/enter", { method: "POST", body: '{"code":"ABCD-2345"}' })).status, 401);

  assert.match((await door("/", { headers: paired })).text, /\/ui\/[a-f0-9]{20}\.js/, "a paired phone gets the studio");
  assert.equal((await door("/api/about", { headers: paired })).status, 200);
  assert.equal((await door("/api/anywhere/code", { method: "POST", body: "{}", headers: paired })).status, 403, "a phone cannot let another in");
  assert.equal((await door("/api/anywhere/off", { method: "POST", body: "{}", headers: paired })).status, 403);
  assert.equal((await door("/api/restart", { method: "POST", body: "{}", headers: { ...paired, origin: "https://evil.example" } })).status, 403, "another site cannot use the phone's cookie");
  assert.equal((await door("/", { headers: { ...paired, "tailscale-funnel-request": "?1" } })).status, 403, "never from the open internet");
  assert.equal((await door("/api/connections", { method: "POST", body: '{"network":"bluesky","remove":true}', headers: paired })).status, 409, "channels are changed at the computer");
  assert.equal((await door("/api/connect/start", { method: "POST", body: "{}", headers: paired })).status, 409, "a sign-in ends on the computer");

  // The studio's own port: open to this computer as before, closed to what a tunnel hands on under this computer's name.
  const own = { host: `127.0.0.1:${port}` };
  assert.equal((await ask(port, "/api/about", { headers: own })).status, 200);
  assert.equal((await ask(port, "/api/about", { headers: { ...own, "x-forwarded-for": "203.0.113.7" } })).status, 403);
  assert.equal((await ask(port, "/api/about", { headers: { host } })).status, 403);

  const file = /\/ui\/[a-f0-9]{20}\.js/.exec((await ask(port, "/", { headers: own })).text)[0], js = await ask(port, file, { headers: own });
  assert.equal(js.status, 200); assert.match(js.headers["cache-control"], /immutable/); assert.ok(js.text.includes("I18N"));

  let ready; const listening = new Promise((ok) => { ready = ok; });
  // A page that is open listens for news: that ends too when its device is removed.
  const ended = new Promise((ok, no) => { const r = request({ host: "127.0.0.1", port: at, path: "/api/events", headers: { host, ...paired } }, (res) => { res.on("data", () => {}); res.on("close", ok); ready(res.statusCode); }); r.on("error", no); r.end(); });
  assert.equal(await listening, 200);
  assert.equal((await door("/api/anywhere/remove", { method: "POST", body: JSON.stringify({ id: phone.id }), headers: paired })).status, 200, "a device can sign itself out");
  await ended;
  assert.equal((await door("/api/about", { headers: paired })).status, 401);
});
