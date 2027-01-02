/** Settings › Your files (BL-287): the folders are the real ones, what is to delete is there, and a folder opens only from that list. */
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openPlace, placesOf } from "../server/places.mjs";

test("the folders a person looks for, and every folder that is left when Lazycow goes", (t) => {
  const at = mkdtempSync(join(tmpdir(), "places ' 場所-")); t.after(() => rmSync(at, { recursive: true, force: true }));
  const d = (...p) => { const x = join(at, ...p); mkdirSync(x, { recursive: true }); return x; };
  const use = { root: d("studio"), data: d("data"), renders: d("data", "renders"), footage: d("footage"), lists: d(".lazycow"), runtimes: d("run"), projects: [{ name: "b", data: d("b") }, { name: "gone", data: join(at, "gone") }] };
  const v = placesOf(use), by = Object.fromEntries(v.folders.map((f) => [f.id, f]));
  assert.equal(v.how, "setup"); assert.equal(by.videos.path, use.renders); assert.equal(by.backups.there, false);
  assert.deepEqual(v.remove, [use.data, join(at, "b"), use.root, use.runtimes, use.lists]);
  assert.ok(!v.remove.includes(use.footage), "footage in a folder of its own is never on the list");
  writeFileSync(join(use.data, "backup.json"), JSON.stringify({ folder: d("usb") }));
  assert.equal(placesOf(use).folders.find((f) => f.id === "backups").path, join(at, "usb"));
  const store = placesOf({ ...use, store: true }); assert.equal(store.how, "store"); assert.ok(!store.remove.includes(use.root), "Windows takes its own app off");
  d("studio", ".git"); assert.equal(placesOf(use).how, "clone");
});

test("a folder opens in the computer's own window, and a computer without one says so", async () => {
  const ran = [], run = (ok) => (cmd, args, opt) => { ran.push([cmd, ...args, opt.shell]); const c = new EventEmitter(); c.unref = () => {}; queueMicrotask(() => (ok ? c.emit("spawn") : c.emit("error", new Error("no xdg-open")))); return c; };
  for (const [platform, cmd] of [["win32", "explorer.exe"], ["darwin", "open"], ["linux", "xdg-open"]]) { assert.equal(await openPlace("/a b & c", { platform, run: run(true) }), ""); assert.deepEqual(ran.pop(), [cmd, "/a b & c", false]); }
  assert.equal(await openPlace("/x", { platform: "linux", run: run(false) }), "no xdg-open");
});
