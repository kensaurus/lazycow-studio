/**
 * FILE: test/report-button.test.mjs
 * PURPOSE: The optional Mushi Mushi report button (MUSHI_PROJECT_ID + MUSHI_API_KEY in .env). Off unless both are set
 *          and well formed, so a clone sends nothing anywhere; when on, the page's <head> carries the loader once.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { reportButton, withReportButton } from "../server/ui.mjs";

const ID = "583290b5-712a-4fa1-9b7b-33c872a8735d";
const KEY = "mushi_0123456789abcdef0123456789abcdef";
const PAGE = "<!doctype html><html><head><title>x</title></head><body></body></html>";

test("no report button unless both settings are set", () => {
  assert.equal(reportButton({}), "");
  assert.equal(reportButton({ MUSHI_PROJECT_ID: ID }), "");
  assert.equal(reportButton({ MUSHI_API_KEY: KEY }), "");
  assert.equal(withReportButton(PAGE, {}), PAGE);
});

test("a malformed id or key is refused, so nothing can be injected into the page", () => {
  assert.equal(reportButton({ MUSHI_PROJECT_ID: `${ID}"><script>alert(1)</script>`, MUSHI_API_KEY: KEY }), "");
  assert.equal(reportButton({ MUSHI_PROJECT_ID: ID, MUSHI_API_KEY: `${KEY}" onload="x` }), "");
  assert.equal(reportButton({ MUSHI_PROJECT_ID: "not-a-uuid", MUSHI_API_KEY: KEY }), "");
});

test("with both set, the loader goes into <head> once", () => {
  const html = withReportButton(PAGE, { MUSHI_PROJECT_ID: ID, MUSHI_API_KEY: KEY });
  assert.equal(html.match(/mushi\.loader\.global\.js/g)?.length, 1);
  assert.ok(html.indexOf("mushi.loader") < html.indexOf("</head>"), "the loader sits inside <head>");
  assert.match(html, new RegExp(`data-project="${ID}"`));
  assert.match(html, new RegExp(`data-key="${KEY}"`));
  assert.match(html, /<script async\s/);
});

test("the real page gets the loader too", async () => {
  const { assemblePage } = await import("../server/ui.mjs");
  const { fileURLToPath } = await import("node:url");
  const root = fileURLToPath(new URL("..", import.meta.url));
  const html = withReportButton(assemblePage(root), { MUSHI_PROJECT_ID: ID, MUSHI_API_KEY: KEY });
  // editor.html leaves <head> implicit: the loader must come after <title> and before the first <style> or <body>.
  const at = html.indexOf("mushi.loader.global.js");
  assert.ok(at > html.indexOf("</title>"), "after the title");
  const body = Math.min(...["<style", "<body"].map((t) => html.indexOf(t)).filter((i) => i >= 0));
  assert.ok(at < body, "still in the head, before any style or body");
});

test("a page with no </head> gets it right after </title>", () => {
  const html = withReportButton("<!doctype html><meta charset=utf-8><title>x</title><style></style>", { MUSHI_PROJECT_ID: ID, MUSHI_API_KEY: KEY });
  assert.match(html, /<\/title>\n<script async src="https:\/\/cdn\.jsdelivr\.net/);
});
