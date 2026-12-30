/**
 * FILE: test/access.test.mjs
 * PURPOSE: The console can be used without a mouse, with a screen reader and with weak eyes, on every main page and in both themes:
 *          words are readable, every control has a name and shows the keyboard, every page says its name (docs/room.md, For everyone).
 * OVERVIEW: Opens the pages of a studio with five videos in a real browser and runs test/helpers/access-checks.mjs on each.
 * USAGE: npm test (skipped, with the reason, where no Chrome or Edge is installed)
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { accessFaults } from "./helpers/access-checks.mjs";
import { base, browser, desk, empty, open, quiet, why } from "./helpers/browser-studio.mjs";

const PAGES = ["home", "footage", "reels", "explainer", "photos", "words", "assistant", "review", "posting", "comments", "results", "ideas", "projects", "more", "setup", "accounts", "keys"];

for (const [studio, stubs, pages] of /** @type {[string, () => Record<string, unknown>, string[]][]} */ ([["a studio at work", desk, PAGES], ["a new studio", empty, ["home", "review", "posting", "results", "setup"]]])) {
  test(`${studio}: words, names, the keyboard's ring and the page's own name, light and dark`, async (t) => {
    if (!browser) return t.skip(why);
    const { ctx, page, errors } = await open({ stubs: stubs(), full: true }), faults = [];
    await page.goto(`${base}/#/home`);
    for (const at of pages) {
      await page.evaluate((h) => { location.hash = `#/${h}`; }, at); await quiet(page, 500, 12_000);
      for (const theme of ["light", "dark"]) {
        await page.evaluate((v) => { document.documentElement.dataset.theme = v; }, theme); await page.keyboard.press("Tab");
        faults.push(...(await page.evaluate(accessFaults)).map((f) => `${at}, ${theme}: ${f}`));
      }
    }
    assert.deepEqual(faults, []); assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test("the keyboard's ring is one rule, over every other shadow, and high contrast mode keeps a line", () => {
  const css = (f) => readFileSync(new URL(`../server/ui/css/${f}`, import.meta.url), "utf8");
  assert.match(css("31-dense.css"), /:focus-visible:not\(#_#_#_\) \{ box-shadow: var\(--focus\) !important;/);
  assert.match(css("02-retro.css"), /:focus-visible \{ outline: 3px solid transparent !important;/, "shadows are not painted in forced colours");
});
