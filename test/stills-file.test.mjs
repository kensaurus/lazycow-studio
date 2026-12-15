/**
 * FILE: test/stills-file.test.mjs
 * PURPOSE: GET /api/stills/file sends only a photo post's own pictures and Story from inside its folder.
 * OVERVIEW: Reads the two patterns out of the route itself, so the check is of what the server runs. (Until 15 Dec 2026
 *           the only test of this rule was of a Python copy nothing called.)
 * DEPENDENCIES: server/review.mjs
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const server = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8");
const at = server.indexOf('url.pathname === "/api/stills/file"');
const route = server.slice(at, server.indexOf("sendFile(", at));
const [id, file] = [...route.matchAll(/!\/(.+?)\/\.test\((id|f)\)/g)].map((m) => new RegExp(m[1].replace(/\\\//g, "/")));

test("a photo post's slides, guides, strip and Story are sent", () => {
  assert.ok(at > 0 && id && file, "the route checks both the id and the file name");
  assert.ok(id.test("1121-084552-01-pano-night"));
  for (const f of ["slide-01.jpg", "guide-01.jpg", "strip.jpg", "story.jpg", "story.mp4"]) assert.ok(file.test(f), f);
});

test("nothing else in the folder, or outside it, is sent", () => {
  for (const s of ["../secrets", "a/b", "..", "", "-x", "A-set"]) assert.ok(!id.test(s), s);
  for (const f of ["meta.json", "../../x.jpg", "../guide-01.jpg", "guide-1.jpg", "slide-01.jpg/../meta.json", "slide-01.jpg.bak", ""]) assert.ok(!file.test(f), f);
});
