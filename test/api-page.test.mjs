/**
 * FILE: test/api-page.test.mjs
 * PURPOSE: The front door of the API (GET /api) shows every route of docs/openapi.yaml and the five calls of docs/api.md,
 *          in both languages, and nothing written in those files runs as a script on it.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { apiHtml, apiIndex, wantsHtml } from "../server/api-page.mjs";

const read = (f) => readFileSync(new URL(`../docs/${f}`, import.meta.url), "utf8");
const spec = read("openapi.yaml"), index = apiIndex(spec, read("api.md"), "http://127.0.0.1:4999");

test("every route of the spec is on the page once, with what it does", () => {
  const paths = spec.slice(spec.search(/^paths:/m), spec.search(/^components:/m));
  const all = index.groups.flatMap((g) => g.routes);
  assert.equal(all.length, [...paths.matchAll(/^ {4}(?:get|post|put|patch|delete):\s*$/gm)].length);
  assert.equal(new Set(all.map((r) => `${r.method} ${r.path}`)).size, all.length);
  assert.deepEqual(all.filter((r) => !r.does).map((r) => `${r.method} ${r.path}`), []);
  assert.ok(index.groups.every((g) => g.about), `a group without its line: ${index.groups.filter((g) => !g.about).map((g) => g.name)}`);
});

test("the five calls are the guide's own, at the address of this studio", () => {
  assert.deepEqual(index.steps.map((s) => s.n), [1, 2, 3, 4, 5]);
  for (const s of index.steps) { assert.match(s.call, /^curl .*http:\/\/127\.0\.0\.1:4999\/api\/v1\//); assert.doesNotMatch(s.call, /4317/); }
});

test("a browser gets the page, a program the list", () => {
  assert.equal(wantsHtml("text/html,application/xhtml+xml,*/*;q=0.8"), true);
  for (const a of ["*/*", "application/json", undefined]) assert.equal(wantsHtml(a), false);
});

test("both languages, one script with the nonce, and words from the files stay words", () => {
  for (const lang of ["en", "ja"]) {
    const html = apiHtml(index, { nonce: "abc", lang });
    assert.match(html, new RegExp(`<html lang="${lang}">`)); assert.doesNotMatch(html, /undefined|\[object/);
    assert.deepEqual(html.match(/<script[^>]*>/g), ['<script nonce="abc">']);
  }
  const bad = apiHtml({ ...index, groups: [{ name: "<img src=x>", about: "</script><script>x()", routes: [{ method: "GET", path: "/a\"<b>", does: "<i>" }] }] }, { nonce: "abc" });
  assert.doesNotMatch(bad, /<img src=x>|<script>x|<b>"/); assert.equal(bad.match(/<script/g).length, 1);
  assert.match(apiHtml(index, { nonce: "abc", token: true }), /Authorization: Bearer &lt;STUDIO_API_TOKEN&gt;/); assert.doesNotMatch(apiHtml(index, { nonce: "abc" }), /STUDIO_API_TOKEN/);
});
