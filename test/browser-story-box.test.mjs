/**
 * FILE: test/browser-story-box.test.mjs
 * PURPOSE: The story box window in a real browser (docs/story-boxes.md): a box is opened, ticked and added by keyboard, a file that
 *          is no box says so, a story that cannot come in has no tick, a stranger's words are shown as words, and on a touch
 *          screen everything to press is big enough for a finger. The winter box has its drawings, and a drawing never stands
 *          where a clip of the person's own is.
 * OVERVIEW: The real page on an empty studio; what the server would say about a box is stubbed.
 * USAGE: npm test (skipped, with the reason, where no Chrome or Edge is installed)
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { base, browser, empty, open, quiet, why } from "./helpers/browser-studio.mjs";

const NASTY = "<img src=x onerror=window.hacked=1>";
const seen = { name: NASTY, place: "Cafe", season: "Winter", note: "", from: "", to: "", stories: [
  { n: 0, title: NASTY, hook: "Cold.\nWarm.", lines: ["One."], shots: ["a cup", "a door", "a hand", "a lamp"], about: "In the morning.", date: "12-03" },
  { n: 1, title: "Soup", hook: "Soup.", lines: [], shots: ["a", "b", "c", "d"], about: "", date: "", here: "Soup" },
  { n: 2, title: "Links", why: { code: "link", says: "It has a link in it." } },
] };

for (const [width, height] of [[1280, 860], [390, 844]]) {
  test(`a box is opened, ticked and added by keyboard, ${width} px wide`, async (t) => {
    if (!browser) return t.skip(why);
    const { ctx, page, errors } = await open({ width, height, stubs: { ...empty(), "/api/themes/box": { boxes: [{ id: "w", name: { en: "Winter", ja: "冬" }, season: "", stories: 3, text: "BOX" }] } } }), sent = [];
    await ctx.route("**/api/themes/box", (r) => {
      if (r.request().method() === "GET") return r.fallback();
      const b = r.request().postDataJSON(); sent.push(b);
      if (b.text !== "BOX") return r.fulfill({ status: 400, json: { error: "no", code: "newer" } });
      return r.fulfill({ json: b.picks ? { added: [{ n: 0, key: "steam", title: NASTY }], left: [] } : seen });
    });
    await page.goto(`${base}/#/reels`); await quiet(page);
    const on = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute("data-bxdo") || (document.activeElement?.hasAttribute("data-bxopen") ? "opener" : ""));
    await page.locator("[data-bxopen]").first().focus(); await page.keyboard.press("Enter");
    await page.locator("[data-bxours]").waitFor(); assert.equal(await on(), "bxTitle");

    await page.locator("#bxFile").setInputFiles({ name: "a.json", mimeType: "application/json", buffer: Buffer.from("{}") });
    assert.match(await page.locator("#bxBox [role=alert]").innerText(), /newer Lazycow/);
    await page.locator("#bxFile").setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.alloc(300 * 1024, 32) });
    await page.locator("#bxBox [role=alert]", { hasText: "too large" }).waitFor(); assert.equal(sent.length, 1, "a file too large is not sent");

    await page.locator("[data-bxours]").focus(); await page.keyboard.press("Enter");
    await page.locator("#bxs0").waitFor(); assert.equal(await on(), "bxTitle");
    assert.deepEqual(await page.evaluate(() => [0, 1, 2].map((n) => { const b = document.getElementById(`bxs${n}`); return [b.checked, b.disabled]; })), [[false, false], [false, true], [false, true]]);
    assert.match(await page.locator("#bxs2w").innerText(), /link/); assert.ok(await page.locator("[data-bxdo=add]").isDisabled());
    assert.ok(await page.evaluate(() => { const b = document.getElementById("bxBox"); return b.scrollWidth <= b.clientWidth; }), "nothing wider than the window");
    await page.locator("#bxs0").focus(); await page.keyboard.press("Space"); assert.equal(await on(), "bxs0");
    await page.locator("[data-bxdo=add]").focus(); await page.keyboard.press("Enter");
    await page.locator("#bxBox .bx-got").waitFor();
    assert.deepEqual(sent.at(-1), { text: "BOX", picks: [0], lang: "en" });
    assert.equal(await page.locator("#bxBox a.primary").getAttribute("href"), "#/footage/health");
    await page.keyboard.press("Escape"); await page.waitForFunction(() => document.activeElement?.hasAttribute("data-bxopen"));
    assert.equal(await page.evaluate(() => /** @type {any} */ (window).hacked), undefined); assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test("on a touch screen a finger can press every tick, line and button", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page } = await open({ width: 390, height: 844, stubs: { ...empty(), "/api/themes/box": { boxes: [{ id: "w", name: "Winter", season: "", stories: 3, text: "BOX" }] } } });
  await ctx.route("**/api/themes/box", (r) => (r.request().method() === "GET" ? r.fallback() : r.fulfill({ json: seen })));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await page.goto(`${base}/#/reels`); await quiet(page);
  assert.ok(await page.evaluate(() => matchMedia("(pointer: coarse)").matches), "this page is on a touch screen");
  await page.locator("[data-bxopen]").first().click(); await page.locator("[data-bxours]").click(); await page.locator("#bxs0").waitFor();
  const small = await page.evaluate(() => [...document.querySelectorAll("#bxBox :is(button, summary, label)")].map((b) => [b.textContent.trim().slice(0, 30), Math.round(b.getBoundingClientRect().height)]).filter(([, h]) => Number(h) < 44));
  assert.deepEqual(small, []);
  await ctx.close();
});

const drawn = (n) => [0, 1, 2, 3].map((k) => [n, k]);
const winter = { ...seen, name: "Winter", stories: [
  { ...seen.stories[0], n: 0, title: "Steam", drawn: drawn(0) }, { ...seen.stories[0], n: 1, title: "Lights", drawn: [null, ...drawn(1).slice(1)] }, { ...seen.stories[1], n: 2 },
] };

for (const [width, height, columns] of [[1280, 860, 2], [390, 844, 1]]) {
  test(`the winter box opens with its drawings, ${columns} beside each other at ${width} px`, async (t) => {
    if (!browser) return t.skip(why);
    const { ctx, page, errors } = await open({ width, height, stubs: { ...empty(), "/api/themes/box": { boxes: [{ id: "w", name: "Winter", season: "", stories: 3, text: "BOX" }] } } });
    let fail = false;
    await ctx.route("**/api/themes/box", (r) => (r.request().method() === "GET" ? r.fallback() : fail ? r.fulfill({ status: 500, json: { error: "no" } }) : r.fulfill({ json: r.request().postDataJSON().text === "BOX" ? winter : seen })));
    await page.goto(`${base}/#/reels`); await quiet(page);
    const moves = () => page.evaluate(() => getComputedStyle(document.querySelector("#bxBox .bx-crate.up > .lid")).animationName);
    await page.locator("[data-bxopen]").first().click(); await page.locator("[data-bxours] .bx-crate").waitFor();
    await page.locator("[data-bxours]").click(); await page.locator("#bxs0").waitFor();
    assert.equal(await moves(), "none", "with less motion the box is open and still");
    assert.ok((await page.request.get(`${base}/brand/story-shots.png`)).ok());
    const at = await page.evaluate(() => {
      const box = (/** @type {string} */ q) => document.querySelector(q).closest(".bx-s").getBoundingClientRect();
      const hole = [...document.querySelectorAll("#bxBox .bx-pic")].filter((p) => p.checkVisibility() && (!p.clientWidth || getComputedStyle(p).backgroundImage === "none" && !p.querySelector("svg"))).length;
      return { beside: box("#bxs0").top === box("#bxs1").top, hole, small: document.querySelectorAll("#bxs0 ~ details .bx-five .bx-pic").length, plain: document.querySelectorAll("#bxs2 ~ * .bx-pic").length, wide: document.getElementById("bxBox").scrollWidth <= document.getElementById("bxBox").clientWidth };
    });
    assert.deepEqual(at, { beside: columns === 2, hole: 0, small: 4, plain: 0, wide: true });

    await page.locator("label.bx-top").first().click(); assert.ok(await page.locator("#bxs0").isChecked(), "a press on the picture ticks the story");
    await page.locator("#bxs0 ~ details summary").focus(); await page.keyboard.press("Enter");
    assert.ok(await page.locator("#bxs0 ~ details ol", { hasText: "a door" }).isVisible());

    // The lid lifts when the window arrives there, not again when it is only drawn once more.
    await page.evaluate(() => document.documentElement.classList.remove("mo-calm")); assert.equal(await moves(), "bx-lid");
    fail = true; await page.locator("[data-bxdo=add]").click(); await page.locator("#bxBox [role=alert]").waitFor(); assert.equal(await moves(), "none");
    fail = false; await page.locator("#bxFile").setInputFiles({ name: "a.json", mimeType: "application/json", buffer: Buffer.from("{}") });
    await page.locator("#bxTitle", { hasText: NASTY }).waitFor(); assert.equal(await page.locator("#bxBox :is(.bx-pic, .bx-crate)").count(), 0, "a stranger's box has words only");
    assert.deepEqual(errors, []); await ctx.close();
  });
}

test("the three keys under a box stand in one row on a phone, in both languages", async (t) => {
  if (!browser) return t.skip(why);
  const many = { ...winter, stories: Array.from({ length: 12 }, (_, n) => ({ ...seen.stories[0], n, title: `Story ${n}` })) };
  const { ctx, page } = await open({ width: 390, height: 844, stubs: { ...empty(), "/api/themes/box": { boxes: [{ id: "w", name: "Winter", season: "", stories: 12, text: "BOX" }] } } });
  await ctx.route("**/api/themes/box", (r) => (r.request().method() === "GET" ? r.fallback() : r.fulfill({ json: many })));
  await page.goto(`${base}/#/reels`); await quiet(page);
  for (const lang of ["en", "ja"]) {
    await page.evaluate((l) => /** @type {any} */ (window).setLang(l), lang);
    await page.locator("[data-bxopen]").first().click(); await page.locator("[data-bxours]").click(); await page.locator("#bxs0").waitFor();
    for (const ticked of [0, 12]) {
      if (ticked) await page.locator("[data-bxdo=all]").click();
      for (const width of [390, 360]) {
        await page.setViewportSize({ width, height: 844 });
        const keys = await page.evaluate(() => [...document.querySelectorAll("#bxBox .bx-foot > button")].map((b) => { const r = b.getBoundingClientRect(); return { mid: Math.round(r.top + r.height / 2), cut: b.scrollWidth > b.clientWidth, tall: r.height > 60, out: r.right > document.querySelector("#bxBox .dialog").getBoundingClientRect().right }; }));
        assert.equal(keys.length, 3); assert.deepEqual(keys.map((k) => [Math.abs(k.mid - keys[0].mid) < 2, k.cut, k.tall, k.out]), Array(3).fill([true, false, false, false]), `${lang}, ${width} px, ${ticked} ticked`);
      }
    }
    await page.keyboard.press("Escape"); await page.setViewportSize({ width: 390, height: 844 });
  }
  await ctx.close();
});

test("what to film shows a drawing only until there is a clip, and a story's name in the page's language", async (t) => {
  if (!browser) return t.skip(why);
  const row = (/** @type {string} */ theme, /** @type {object} */ more) => ({ theme, title: theme, need: "a cup", needJa: null, left: 0, short: true, camera: null, clip: null, drawn: [0, 0], shots: ["a cup", "a door"], shotsJa: [null, null], ...more });
  const health = { reelsLeft: 0, shoot: [row("steam", { title: "Steam", names: { en: "Steam", ja: "湯気" } }), row("clip", { left: 1, clip: "C:/t/a.jpg" }), row("some", { left: 1 }), row("own", { drawn: null })],
    themes: 4, reuse: {}, moments: {}, mostReused: [], cameras: [], unknownCameras: 0, asOf: "2026-12-01T00:00:00Z" };
  const { ctx, page, errors } = await open({ stubs: { ...empty(), "/api/footage/health": health } });
  await page.goto(`${base}/#/footage/health`); await quiet(page);
  await page.locator(".mw-shot").nth(3).waitFor();
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll(".mw-view")].map((p) => [p.querySelectorAll(".bx-pic").length, p.querySelectorAll("img").length, p.textContent.trim()])),
    [[1, 0, "Drawing"], [0, 1, ""], [0, 0, ""], [0, 0, ""]]);
  assert.equal(await page.locator(".mw-shot div small").first().innerText(), "Steam");
  await page.evaluate(() => /** @type {any} */ (window).setLang("ja")); await page.locator(".mw-shot b", { hasText: "湯気" }).waitFor();
  assert.match(await page.locator(".mw-view").first().innerText(), /イラスト/); assert.deepEqual(errors, []);
  await ctx.close();
});
