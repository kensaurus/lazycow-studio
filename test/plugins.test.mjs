/**
 * FILE: test/plugins.test.mjs
 * PURPOSE: The server's side of plugins: a plugin's network is there while its files are the ones a person looked at, and
 *          only a person at the studio's own page turns one on.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fingerprint, pluginChannels } from "../server/plugins.mjs";
import { pluginsRoutes } from "../server/routes/plugins.mjs";

test("the fingerprint is the one Python makes (the same sample is in py/tests/test_plugins.py)", () => {
  assert.equal(fingerprint({ "b.py": Buffer.from("x = 1\n"), "a/c.txt": Buffer.from("あ"), "plugin.json": Buffer.from("{}") }), "0e65e44c61ddf9eccc4690ef2cc20599a76801e153ff9ebd7c0b9e8c299f7d2d");
});

test("a plugin's channel is there only while its files are the ones that were looked at", () => {
  const home = mkdtempSync(join(tmpdir(), "lz-plug-")), d = join(home, "plugins", "town-tube");
  try {
    assert.deepEqual(pluginChannels(home), []);
    mkdirSync(join(d, "more"), { recursive: true });
    const files = { "plugin.json": "{}", "connector.py": "x = 1\n", "more/words.py": "y = 2\n" };
    for (const [n, t] of Object.entries(files)) writeFileSync(join(d, n), t);
    const hash = fingerprint(Object.fromEntries(Object.entries(files).map(([n, t]) => [n, Buffer.from(t)])));
    const say = (on) => writeFileSync(join(home, "plugins.json"), JSON.stringify({ on }));
    say({ "town-tube": { hash, channel: { id: "town-tube", off: true } }, gone: { hash, channel: { id: "gone" } }, "../x": { hash, channel: { id: "../x" } }, other: null });
    assert.deepEqual(pluginChannels(home), [{ id: "town-tube", off: true, plugin: true }], "one that is gone or odd leaves only itself out");
    mkdirSync(join(d, "__pycache__")); writeFileSync(join(d, "__pycache__", "a.pyc"), "x");
    assert.equal(pluginChannels(home).length, 1);
    writeFileSync(join(d, "more", "words.py"), "y = 3\n# changed");
    assert.deepEqual(pluginChannels(home), [], "a changed file turns it off");
    writeFileSync(join(home, "plugins.json"), "{ not json");
    assert.deepEqual(pluginChannels(home), [], "a file that does not read turns nothing on");
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("the list is for everybody; the switch is for a person at the studio's own computer", async () => {
  const asked = [], hash = "a".repeat(64);
  const route = pluginsRoutes({ ask: async (r) => { asked.push(r); return { plugins: [] }; }, channelsView: () => ({ channels: [] }), body: async (r) => r.said, send: (res, status, v) => Object.assign(res, { status, v }) });
  const call = async (method, headers, said, door) => { const res = {}; const done = await route({ method, headers, said, door }, res, new URL("http://127.0.0.1/api/plugins")); return { done, ...res }; };
  assert.equal((await call("GET", { "user-agent": "lazycow-mcp/1" })).status, 200);
  asked.length = 0;
  const yes = { id: "town-tube", on: true, hash }, own = { "sec-fetch-site": "same-origin" };
  assert.equal((await call("POST", { "user-agent": "lazycow-mcp/1" }, yes)).status, 403, "an agent or a script");
  assert.equal((await call("POST", { "sec-fetch-site": "cross-site" }, yes)).status, 403);
  assert.equal((await call("POST", own, yes, { device: {} })).status, 409, "a phone");
  assert.equal((await call("POST", { ...own, authorization: "Bearer x" }, yes)).status, 200, "the browser that holds the token of a studio on a server (docs/plugins.md)");
  asked.length = 0;
  for (const bad of [{ id: "town-tube", on: true }, { id: "../x", on: true, hash }, { id: "town-tube", hash }]) assert.equal((await call("POST", own, bad)).status, 400);
  assert.deepEqual(asked, [], "none of these reached Python");
  assert.equal((await call("POST", own, yes)).status, 200);
  assert.deepEqual(asked, [{ cmd: "plugins", action: "turn", id: "town-tube", on: true, hash }]);
  assert.equal((await call("DELETE", own)).done, false);
});
