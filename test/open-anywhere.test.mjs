/**
 * FILE: test/open-anywhere.test.mjs
 * PURPOSE: The studio comes up in front of the person on every system: with Chrome, with only Safari or Firefox, with another
 *          program on its port, and when it does not start at all.
 * USAGE: node --test test/open-anywhere.test.mjs
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { openers, problemPage, show, writeProblem } from "../scripts/browser.mjs";
import { holder, movePort } from "../scripts/launch.mjs";

const URL_ = "http://127.0.0.1:4317/";
const listen = (/** @type {any} */ s) => new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s.address().port)));

test("no Chrome and no Edge: the computer's own browser opens the studio, on every system", () => {
  const none = (/** @type {any} */ platform) => openers(URL_, { platform, env: {}, exists: () => false })[0];
  assert.deepEqual(none("darwin"), ["/usr/bin/open", [URL_]]);
  assert.deepEqual(none("linux"), ["xdg-open", [URL_]]);
  assert.deepEqual(none("win32"), ["rundll32.exe", ["url.dll,FileProtocolHandler", URL_]]);
});

test("Chrome or Edge, wherever it is installed, gives a window of its own; a page on disk never does", () => {
  for (const [platform, at] of /** @type {[any, string][]} */ ([["darwin", "/Users/a/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"], ["linux", "/snap/bin/chromium"], ["linux", "/usr/bin/google-chrome-stable"]])) {
    const list = openers(URL_, { platform, env: { HOME: "/Users/a" }, exists: (p) => p === at });
    assert.equal(list[0][0], at); assert.equal(list[0][1][0], `--app=${URL_}`);
    assert.ok(list.length > 1, "and something to fall back on");
    assert.notEqual(openers("file:///x.html", { platform, env: { HOME: "/Users/a" }, exists: () => true })[0][1][0], "--app=file:///x.html");
  }
});

test("a browser that is not there, or that ends with an error, hands over to the next", async () => {
  const node = process.execPath;
  assert.equal(await show(URL_, [["/no/such/browser", []], [node, ["-e", "process.exit(3)"]], [node, ["-e", ""]]]), node);
  assert.equal(await show(URL_, [["/no/such/browser", []]]), "");
});

test("another program on the port is told from a studio, and a silent one is never taken for somebody else", async () => {
  const studio = http.createServer((_q, r) => r.end('{"ok":true}')), web = http.createServer((_q, r) => r.end("hello"));
  const rude = net.createServer((c) => { c.on("error", () => {}); c.once("data", () => c.end("\0\0nonsense")); }), mute = net.createServer((c) => { c.on("error", () => {}); });
  const [a, b, c, d] = [await listen(studio), await listen(web), await listen(rude), await listen(mute)];
  try {
    assert.equal(await holder(a), "studio"); assert.equal(await holder(b), "other"); assert.equal(await holder(c), "other"); assert.equal(await holder(d, 300), "silent");
  } finally { for (const s of [studio, web]) { s.closeAllConnections(); s.close(); } rude.close(); mute.close(); mute.unref(); }
  assert.equal(await holder(a), "nobody");
});

test("the new port is kept in .env, beside what was there", async () => {
  const dir = mkdtempSync(join(tmpdir(), "lc-port-")), file = join(dir, ".env"), was = process.env.STUDIO_PORT;
  try {
    writeFileSync(file, "STUDIO_DATA=/a b/c");
    const p = await movePort(41731, file);
    assert.ok(p > 41731); assert.equal(readFileSync(file, "utf8"), `STUDIO_DATA=/a b/c\nSTUDIO_PORT=${p}\n`);
    const again = await movePort(p, file);
    assert.equal(readFileSync(file, "utf8"), `STUDIO_DATA=/a b/c\nSTUDIO_PORT=${again}\n`);
  } finally { if (was === undefined) delete process.env.STUDIO_PORT; else process.env.STUDIO_PORT = was; rmSync(dir, { recursive: true, force: true }); }
});

test("a studio that did not start says so in a page: both languages, the log as text, no secret", () => {
  const dir = mkdtempSync(join(tmpdir(), "lc-start-"));
  try {
    const log = join(dir, "server.log");
    writeFileSync(log, "Error: <script>alert(1)</script>\nSTUDIO_API_TOKEN=abc123\n");
    const page = readFileSync(fileURLToPath(writeProblem(dir, log)), "utf8");
    assert.match(page, /did not start/); assert.match(page, /起動しませんでした/);
    assert.doesNotMatch(page, /<script|abc123/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.ok(problemPage("x", "ja").indexOf("起動しません") < problemPage("x", "ja").indexOf("did not start"));
});
