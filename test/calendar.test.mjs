/**
 * FILE: test/calendar.test.mjs
 * PURPOSE: The calendar address of the bookings (server/calendar.mjs): its key opens the calendar and nothing else, and it
 *          keeps to the API token, the paired devices and the studio's own port.
 * OVERVIEW: The rules on their own, then a real studio with a token and an open door, asked over both ports.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createCalendar } from "../server/calendar.mjs";
import { createDoor, doorPort } from "../server/door.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
// The calendar's text is written by Python. Where it cannot run (npm test on GitHub has no packages) an address that is let in answers
// 500 in place of 200: who is let in is checked on every machine, what stands in the calendar only where it can be written.
const WRITES = spawnSync(process.env.STUDIO_PY || "python", ["-c", "import numpy, cv2, PIL"], { stdio: "ignore" }).status === 0, LET_IN = WRITES ? 200 : 500;
const folder = (t) => { const d = mkdtempSync(join(tmpdir(), "lc-cal-")); t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5 })); return d; };

test("each place has one address, a new one ends the old, and only the hash is on disk", async (t) => {
  const file = join(folder(t), "data", "calendar.json"), here = new Set(["phone", "laptop"]);
  const cal = createCalendar({ file, paired: (id) => here.has(id), ics: async (ja) => (ja ? "JA" : "EN") });
  const home = { method: "GET" }, at = (id) => ({ method: "GET", door: { host: "k.ts.net", device: id ? { id } : null } });
  const read = async (req, path) => {
    const out = { status: 0, text: "" };
    await cal.serve(req, { writeHead: (s) => { out.status = s; }, end: (x) => { out.text = x; } }, new URL(path, "http://x"));
    return out;
  };
  assert.deepEqual(cal.view(home), { on: false, made: null });
  const pc = cal.make(home), phone = cal.make(at("phone"), true), laptop = cal.make(at("laptop"));
  assert.deepEqual(await read(home, pc.path), { status: 200, text: "EN" });
  assert.deepEqual(await read(at(""), phone.path), { status: 200, text: "JA" }, "a calendar app sends no cookie");
  assert.equal((await read(at(""), pc.path)).status, 404, "the computer's address does not work from outside");
  assert.equal((await read(home, phone.path)).status, 404, "nor a phone's on the studio's own port");
  assert.equal((await read({ ...home, method: "PUT" }, pc.path)).status, 405);
  assert.deepEqual(await read({ ...home, method: "HEAD" }, pc.path), { status: 200, text: "" });
  const kept = readFileSync(file, "utf8");
  for (const a of [pc, phone]) assert.ok(!kept.includes(a.path.slice(10, 53)), "the key itself is never on disk");
  assert.ok(!("path" in cal.view(home)), "and is not shown again");

  const next = cal.make(home);
  assert.equal((await read(home, pc.path)).status, 404);
  here.delete("phone");
  assert.equal((await read(at(""), phone.path)).status, 404, "a removed device's calendar ends with it");
  cal.drop(home);
  assert.equal((await read(home, next.path)).status, 404);
  assert.equal((await read(at(""), laptop.path)).status, 200, "the other devices keep theirs");
  assert.throws(() => cal.make(at("")), { code: "not_a_device" });
});

const ask = (port, path, { method = "GET", headers = {}, body = "" } = {}) => new Promise((ok, no) => {
  const r = request({ host: "127.0.0.1", port, path, method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...headers } }, (res) => { let s = ""; res.setEncoding("utf8"); res.on("data", (x) => (s += x)); res.on("end", () => ok({ status: res.statusCode, headers: res.headers, text: s })); });
  r.on("error", no); r.end(body);
});
test("a running studio: the token makes the address, the address opens the calendar only", async (t) => {
  const dir = folder(t), port = 20000 + Math.floor(Math.random() * 12000), at = doorPort(port), host = "k.tail1.ts.net", token = "a-test-token-of-32-characters-00";
  for (const d of ["home", "data", "projects", "footage"]) mkdirSync(join(dir, d));
  const made = createDoor({ file: join(dir, "home", "anywhere.json") }); made.setOn(port, { https: 443, url: `https://${host}` });
  const phone = made.enter({ code: made.newCode().code, name: "Phone" }), cookie = phone.cookie.split(";")[0];
  const child = spawn(process.execPath, ["server/review.mjs"], { cwd: ROOT, stdio: "ignore", env: { ...process.env, STUDIO_PORT: String(port), STUDIO_HOME: join(dir, "home"), STUDIO_DATA: join(dir, "data"),
    STUDIO_PROJECTS: join(dir, "projects"), STUDIO_SOURCE: join(dir, "footage"), STUDIO_API_TOKEN: token, STUDIO_ALLOWED_HOSTS: "", STUDIO_HOST: "", STUDIO_QUIET: "1", STUDIO_RANCH: "0" } });
  t.after(() => new Promise((ok) => { child.once("exit", ok); child.kill(); }));
  const own = { host: `127.0.0.1:${port}` }, auth = { ...own, authorization: `Bearer ${token}` };
  for (let i = 0; i < 100; i++) { try { await ask(port, "/api/health", { headers: own }); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }

  assert.equal((await ask(port, "/api/posts/calendar", { method: "POST", body: '{"on":true}', headers: own })).status, 401, "no token, no address");
  assert.equal((await ask(port, "/api/posts/ics?all=1", { headers: own })).status, 401);
  const { url } = JSON.parse((await ask(port, "/api/posts/calendar", { method: "POST", body: '{"on":true}', headers: auth })).text), path = new URL(url).pathname;
  assert.ok(url.startsWith(`http://127.0.0.1:${port}/calendar/`));
  const cal = await ask(port, path, { headers: own });
  assert.equal(cal.status, LET_IN);
  if (WRITES) { assert.match(cal.headers["content-type"], /^text\/calendar/); assert.match(cal.text, /^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/); }
  assert.equal((await ask(port, `/calendar/${"A".repeat(43)}.ics`, { headers: own })).status, 404);
  assert.equal((await ask(port, "/calendar/", { headers: own })).status, 401, "nothing else under that name");
  assert.equal((await ask(port, path, { headers: { host: "evil.example" } })).status, 403);
  assert.equal((await ask(port, path, { headers: { ...own, "sec-fetch-site": "cross-site", "sec-fetch-mode": "cors" } })).status, 403, "no other site may read it");
  assert.equal((await ask(port, "/api/posts/calendar", { headers: auth })).text.includes("url"), false);
  assert.equal((await ask(port, "/api/posts/ics?all=1", { headers: auth })).status, LET_IN);
  assert.equal((await ask(port, "/api/posts/ics", { headers: auth })).status, 404);

  const door = (p, o = {}) => ask(at, p, { ...o, headers: { host, ...o.headers } });
  assert.equal((await door("/api/posts/calendar", { method: "POST", body: '{"on":true}' })).status, 401, "a device that is not paired");
  const far = JSON.parse((await door("/api/posts/calendar", { method: "POST", body: '{"on":true}', headers: { cookie } })).text).url;
  assert.ok(far.startsWith(`https://${host}/calendar/`));
  assert.equal((await door(new URL(far).pathname)).status, LET_IN);
  assert.equal((await door(path)).status, 404, "the computer's own address stays on the computer");
  assert.equal((await door("/api/anywhere/remove", { method: "POST", body: JSON.stringify({ id: phone.id }), headers: { cookie } })).status, 200);
  assert.equal((await door(new URL(far).pathname)).status, 404);
});
