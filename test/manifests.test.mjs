/**
 * FILE: test/manifests.test.mjs
 * PURPOSE: The records of finished videos are read again only when they changed (server/manifests.mjs), and a file that
 *          holds keys or the list of projects is replaced in one step.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { buildId } from "../server/health.mjs";
import { manifestReader } from "../server/manifests.mjs";
import { writePrivate } from "../server/routes/settings.mjs";

const dir = mkdtempSync(join(tmpdir(), "records-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const put = (slug, m, folder = `story-${slug}`) => { mkdirSync(join(dir, folder), { recursive: true }); writeFileSync(join(dir, folder, "manifest.json"), typeof m === "string" ? m : JSON.stringify({ slug, ...m })); };

test("the records: in order, changed ones read again, damaged and removed ones left out", () => {
  put("latte", { title: "One" }); put("bread", { title: "Two" }); put("view", { title: "House" }); put("broken", "{ half");
  mkdirSync(join(dir, "other"), { recursive: true });
  const r = manifestReader(dir, ["view"]);
  assert.deepEqual(r.all().map((m) => m.slug), ["view", "bread", "latte"]);
  assert.equal(r.all()[1], r.all()[1], "kept, not parsed again");
  put("latte", { title: "One, made again" });
  assert.equal(r.one("latte").title, "One, made again");
  assert.equal(r.all()[2].title, "One, made again");
  put("broken", { title: "Mended" });
  assert.equal(r.one("broken").title, "Mended");
  rmSync(join(dir, "story-bread"), { recursive: true });
  assert.equal(r.one("bread"), null);
  assert.deepEqual(r.all().map((m) => m.slug), ["view", "broken", "latte"]);
});

test("one record is a copy: a page's additions never reach the kept one", () => {
  const r = manifestReader(dir), m = r.one("latte");
  m.title = "changed by a route"; m.extra = 1;
  assert.equal(r.one("latte").title, "One, made again");
  assert.equal(r.one("latte").extra, undefined);
});

test("one record: a folder with another name is still found, and a path is not a name", () => {
  put("tea", { title: "Tea" }, "story-tea-old");
  const r = manifestReader(dir);
  assert.equal(r.one("tea").title, "Tea");
  for (const bad of ["../latte", "", null, undefined, 7, "story-latte/../../x"]) assert.equal(r.one(bad), null);
});

test("the page's fingerprint: the same until a file changes, and back again with it", () => {
  const a = join(dir, "a.js"), b = join(dir, "b.js");
  writeFileSync(a, "one"); writeFileSync(b, "two");
  const first = buildId([a, b]);
  assert.equal(buildId([a, b]), first);
  writeFileSync(b, "three");
  assert.notEqual(buildId([a, b]), first);
  writeFileSync(b, "two");
  assert.equal(buildId([a, b]), first);
  rmSync(b);
  assert.notEqual(buildId([a, b]), first);
});

test("a file with keys is replaced in one step and leaves no copy behind", () => {
  const f = join(dir, ".env");
  writePrivate(f, "A=1\n"); writePrivate(f, "A=2\n");
  assert.equal(readFileSync(f, "utf8"), "A=2\n");
  assert.equal(existsSync(`${f}.part`), false);
});
