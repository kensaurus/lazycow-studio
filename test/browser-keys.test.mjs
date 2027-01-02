/**
 * FILE: test/browser-keys.test.mjs
 * PURPOSE: The page in a real browser: keys, windows of every width, light and dark.
 * USAGE: npm test (skipped, with the reason, where no Chrome or Edge is installed). The studio they open: test/helpers/browser-studio.mjs
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { base, browser, desk, deskView, open, quiet, reel, refresh, returning, why } from "./helpers/browser-studio.mjs";

test("what is drawn does not lie: no broken-script warning while a script opens, no word printed over another", async (t) => {
  if (!browser) return t.skip(why);
  const made = { ...reel("kumo-explained", "rendered"), type: "explainer", scenes: 5, fresh: 100, freshParts: {}, seconds: 32.5 };
  const stubs = { ...returning(), "/api/overview": { ...returning()["/api/overview"], reels: [made] }, "/api/explainers": { scripts: [{ slug: "kumo-explained", title: "Kumo", seconds: 32.5, updated: 1 }] } };
  const { ctx, page, errors } = await open({ width: 1920, height: 1080, stubs, full: true });
  let answer = () => {}; const late = new Promise((ok) => { answer = () => ok(undefined); });
  await page.route("**/api/explainers/script**", async (r) => { await late; await r.fulfill({ json: { script: { slug: "kumo-explained", title: "Kumo", scenes: [{ kind: "cover", ja: "Kumo", t: 3 }] } } }); });
  await page.goto(`${base}/#/explainer/kumo-explained`); await page.locator(".ex-head").waitFor({ timeout: 30_000 });
  assert.equal(await page.locator(".exsum.bad").count(), 0, "a script that has not arrived is not a broken one");
  assert.equal(await page.locator("[data-exsave]").isDisabled(), true, "nothing to save yet");
  answer(); await page.locator("#exFilm").waitFor(); await quiet(page);  // a late read of the page opens the script again by itself
  assert.equal(await page.locator("[data-exsave]").isDisabled(), false);
  await page.route("**/api/explainers/script**", (r) => r.fulfill({ status: 500, json: { error: "the disk is away" } }), { times: 1 });
  await page.evaluate(() => { EX.sel = null; renderHome(true); }); await page.locator("[data-exretry]").waitFor();
  assert.match(await page.locator("#home").innerText(), /could not be opened[^]*the disk is away/, "a script that could not be read says so, not Opening");
  await page.locator("[data-exretry]").click(); await page.locator("#exFilm").waitFor(); await quiet(page);
  await page.route("**/api/explainers/script**", (r) => r.fulfill({ status: 500, json: { error: "the disk is away" } }), { times: 1 });
  await page.evaluate(() => { EX.sel = null; renderHome(true); }); await page.locator("[data-exretry]").waitFor(); await refresh(page); await page.locator("#exFilm").waitFor();  // Refresh too
  await page.goto(`${base}/#/making`); await page.locator(".mw-new li").waitFor();  // nothing in the queue: what was just made is a picture that opens its review
  assert.match(await page.locator(".mw-new a").last().getAttribute("href") || "", /^#\/review\/kumo-explained$/);
  await page.evaluate(() => localStorage.setItem("lc.reels.view", "desk")); await page.goto(`${base}/#/reels`); await page.locator(".rcard .rcbar").first().waitFor();
  assert.match(await page.evaluate(() => {
    VK.v = { kinds: [{ id: "animation", name: { en: "Animation", ja: "" }, about: { en: "", ja: "" }, page: "explainers" }], chosen: ["animation"], most: 3 };
    sp.v = { last: { rows: [{ set: "drafts.kinds", type: "kinds", to: ["animation"], state: "set" }, { set: "theme.preset", type: "preset", to: "cafe", state: "set", show: { title: { en: "Coffee", ja: "" }, shots: { en: ["The cup"], ja: ["The cup"] } } }] } };
    return cvNextHtml();
  }), /href="#\/explainer\/new"/, "whoever chose Animation is shown the page where drawn videos are made, not only what to film");
  assert.deepEqual(await page.evaluate(() => {
    const bar = document.querySelector(".rcard .rcbar"), box = bar.getBoundingClientRect(), on = [...bar.children].filter((x) => x.textContent.trim()).map((x) => [x.textContent.trim(), x.getBoundingClientRect(), x.scrollWidth > x.clientWidth + 1]);
    return [...on.filter(([, r, cut]) => cut || r.right > box.right + 1).map(([w]) => `cut: ${w}`), ...on.flatMap(([w, a], i) => on.slice(i + 1).filter(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map(([v]) => `${w} over ${v}`))];
  }), []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the keys of the desk: from the video too, never behind an open window, and the lists keep the keyboard", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  const at = () => page.evaluate(() => FW.list.indexOf(FW.sel));
  await page.evaluate(() => document.querySelector(".fw-vid").focus()); await page.keyboard.press("j"); assert.equal(await at(), 1, "J from the video");
  for (const [opens, shuts] of [["document.querySelector('#moreBtn').click()", "moreClose(false)"], ["newsShow(true)", "newsShow(false)"]]) {
    await page.evaluate(opens); await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press("j"); await page.keyboard.press("Enter");
    assert.deepEqual([await at(), await page.evaluate(() => location.hash)], [1, "#/reels"], `behind ${opens}`);
    await page.evaluate(shuts); await page.waitForTimeout(100);
  }
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press("j"); assert.equal(await at(), 2, "and again once it is closed");
  await page.locator('[data-fwstep="1"]').click(); await page.keyboard.press("j"); assert.equal(await at(), 4, "J after a click on the arrow");
  await page.locator('[data-fwside="side"]').click(); await page.keyboard.press("k"); assert.equal(await at(), 3, "K after a click on Details"); await page.locator('[data-fwside="side"]').click();
  await page.locator("[data-fwstage]").selectOption("posted"); await page.locator("[data-fwstage]").focus(); await page.locator("[data-fwstage]").selectOption("all");
  assert.equal(await page.evaluate(() => [document.activeElement.dataset.fwstage, location.hash].join(" ")), "1 #/reels", "the list just used keeps the keyboard");
  await page.locator(".fw-row").nth(1).click({ button: "right" }); assert.ok(await page.locator(".ctxmenu [role=menuitem]").count() >= 4, "right-click has the reel's menu"); await page.keyboard.press("Escape");
  const [chosen, below] = await page.evaluate(() => { fwSelect(FW.list[1]); return [FW.sel, FW.list[2]]; });
  await page.evaluate((s) => { overview.reels = overview.reels.filter((r) => r.slug !== s); renderHome(true); }, chosen);
  assert.equal(await page.evaluate(() => FW.sel), below, "the next reel takes the place of one that left the list");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the arrows beside the reel are drawn, and the page's top row stays one row from 1200 px", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1200, height: 800, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  // A kind that hides its icon left two empty squares (found in a picture for the guide, 23 Dec 2026).
  for (const by of [-1, 1]) assert.ok(await page.locator(`[data-fwstep="${by}"] svg`).isVisible(), `the arrow ${by}`);
  await page.evaluate(() => { foot.h = { clips: 1700, reelsLeft: 0, fresh: 0, more: { low: 7, high: 9, cap: 3 } }; renderHome(true);
  });
  // Also in a font with wide letters: it fitted on Windows only, and wrapped on a Mac and on Linux (the checks of 23 Dec 2026).
  for (const font of ["", "Verdana, 'DejaVu Sans'"]) {
    if (font) await page.addStyleTag({ content: `.pagehead, .pagehead * { font-family: ${font} !important; letter-spacing: .04em !important; }` });
    for (const width of [1200, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const r = await page.evaluate(() => ({ high: document.querySelector(".pagehead").getBoundingClientRect().height, right: Math.max(...[...document.querySelectorAll(".pagehead > *")].map((e) => e.getBoundingClientRect().right)), on: document.querySelector(".pagehead .subtabs .on").getBoundingClientRect().right }));
      assert.ok(r.high < 60 && r.right <= width && r.on < width, `${font || "its own font"}, ${width} px: ${JSON.stringify(r)}`);
    }
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("no key of the top bar leaves the window, in both languages, also with a warning showing", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1500, height: 800, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  for (const lang of ["en", "ja"]) {
    if (await page.evaluate((l) => document.documentElement.lang !== l, lang)) await page.evaluate(() => document.querySelector("#lang").click());
    await page.waitForFunction((l) => document.documentElement.lang === l, lang);
    const out = [];
    for (let width = 761; width <= 1500; width += 20) {
      await page.setViewportSize({ width, height: 800 });
      out.push(...await page.evaluate(() => {
        const warn = document.querySelector("#probBtn"), name = document.querySelector("#wsBtn .wsname"), n = document.querySelector("#homeCount");
        warn.hidden = false; warn.textContent = "⚠ 12"; name.textContent = "A long project name"; n.hidden = false; n.textContent = "12";
        const foot = document.querySelector("header").getBoundingClientRect().bottom;  // a second line is cut off: the menu was gone at 900 px (27 Dec 2026)
        return [...document.querySelectorAll("header button")].filter((b) => { const r = b.getBoundingClientRect(); return b.getClientRects().length && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > foot + 1 || r.top < -1); }).map((b) => `${innerWidth}: ${b.id || b.textContent}`);
      }));
    }
    assert.deepEqual(out, [], lang);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the same read asked twice is one request, a write in between ends that, and slow reads go three at a time", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page } = await open({ stubs: returning() });
  await page.goto(`${base}/#/keys/general`); await page.waitForFunction(() => overviewLoaded, null, { timeout: 30_000 }); await page.waitForTimeout(800);
  let twins = 0, open3 = 0, most = 0;
  await page.route("**/api/twin", async (r) => { twins++; await new Promise((ok) => setTimeout(ok, 150)); await r.fulfill({ json: { list: [1] } }); });
  await page.route("**/api/perf/slow*", async (r) => { most = Math.max(most, ++open3); await new Promise((ok) => setTimeout(ok, 120)); open3--; await r.fulfill({ json: {} }); });
  const own = await page.evaluate(async () => { const [a, b] = await Promise.all([api("/api/twin"), api("/api/twin")]); a.list.push(2); return b.list.length; });
  assert.deepEqual([twins, own], [1, 1], "one request, and each asker has its own copy");
  await page.evaluate(async () => { const a = api("/api/twin"); post("/api/anything", {}).catch(() => {}); const b = api("/api/twin"); await Promise.all([a, b]); });
  assert.equal(twins, 3, "after a write the answer is asked for again");
  await page.evaluate(() => Promise.all(Array.from({ length: 7 }, (_, i) => api(`/api/perf/slow${i}`))));
  assert.ok(most <= 3 && most > 0, `${most} at once`);
  await ctx.close();
});

test("words somebody sent are shown as text, and a script written into the page does not run (review 24 Dec)", async (t) => {
  if (!browser) return t.skip(why);
  const bad = (n) => `"'><img data-pwn="${n}" src=x onerror="window.pwned=${n}">`;
  const line = { id: "a", kind: "line", ja: bad(1), en: bad(2), source: bad(3), why: bad(4), status: bad(5), months: [bad(6)], themes: [bad(7)], topics: [], reels: 0, recent: [], tells: [] };
  const { ctx, page, errors } = await open({ full: true, stubs: { ...returning(), "/api/words": { lines: [line, { ...line, id: "b", status: "suggested" }], counts: {}, kinds: ["hook", "line"] } } });
  try {
    await page.goto(`${base}/#/words/lines`);
    await page.waitForFunction(() => document.querySelector("#home").textContent.includes("data-pwn")).catch((e) => { throw new Error(`the words never came: ${errors.join("; ") || e.message}`); });
    assert.deepEqual(await page.evaluate(() => [window.pwned ?? null, document.querySelectorAll("img[data-pwn]").length]), [null, 0]);
    // Even where a value slips through one day, the page's policy stops it.
    const said = await page.evaluate(() => new Promise((ok) => {
      document.addEventListener("securitypolicyviolation", (e) => ok(e.violatedDirective), { once: true });
      document.body.insertAdjacentHTML("beforeend", '<img src="x" onerror="window.pwned=9">');
      setTimeout(() => ok("nothing was stopped"), 4000);
    }));
    assert.match(said, /^script-src/);
    assert.equal(await page.evaluate(() => window.pwned ?? null), null);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test("a redraw behind the page keeps the keyboard where it is, and never moves it to another reel's Approve", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = returning(); stubs["/api/overview"].reels = ["kumo-1", "kumo-2"].map((s) => reel(s, "rendered"));
  const { ctx, page, errors } = await open({ stubs });
  await page.goto(`${base}/#/review`);
  await page.locator("[data-revok]").first().waitFor();
  const on = await page.evaluate(() => {
    const b = document.querySelector("[data-revok]"), was = b.dataset.revok; b.focus();
    renderHome(true);
    const now = document.activeElement, kept = now !== b && now?.dataset?.revok === was;
    now.dataset.revok = "gone-1"; renderHome(true);
    return { kept, moved: document.activeElement?.dataset?.revok || "" };
  });
  assert.deepEqual(on, { kept: true, moved: "" });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a question holds the page: a held key answers nothing, no shortcut reaches past it, going elsewhere is a no", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = returning();
  stubs["/api/overview"].reels = ["kumo-1", "kumo-2"].map((s) => ({ ...reel(s, "rendered"), faces: 2 }));
  const { ctx, page, errors } = await open({ stubs });
  const sent = [];
  page.on("request", (r) => { if (r.method() !== "GET") sent.push(new URL(r.url()).pathname); });
  await page.goto(`${base}/#/review`);
  const ok = page.locator("[data-revok]").first(); await ok.waitFor();
  const seen = sent.length, box = page.locator("dialog.ask[open]");
  // Enter held down on Approve: the question about the people in it stays open.
  await ok.focus(); await page.keyboard.down("Enter"); await box.waitFor();
  for (let i = 0; i < 4; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  assert.equal(await box.count(), 1, "still asked");
  // The page's own keys: new words, approve, next, another page, search.
  const at = page.url();
  for (const k of ["n", "a", "j", "1", "/"]) await page.keyboard.press(k);
  assert.equal(await page.locator("dialog.ask").count(), 1, "one question"); assert.equal(page.url(), at);
  assert.deepEqual(sent.slice(seen), [], "nothing sent");
  // A press on the box beside its words is not a no; one outside it is.
  const r = await box.boundingBox(); await page.waitForTimeout(350);
  await page.mouse.click(r.x + 8, r.y + r.height / 2); assert.equal(await box.count(), 1);
  await page.mouse.click(r.x - 20, r.y + 10); await box.waitFor({ state: "detached" });
  // Another page in the address answers no; what would be stopped has the focus on Cancel and its own word on the red key.
  const asked = page.evaluate(`askDrop("Stop kumo-1?", tr("ask.stop"))`); await box.waitFor();
  assert.deepEqual(await box.evaluate((d) => [document.activeElement.value, d.querySelector("[value=yes]").textContent, d.dataset.tone]), ["no", "Stop", "drop"]);
  await page.evaluate(() => { location.hash = "#/posting"; }); assert.equal(await asked, false);
  // Leaving the editor with unsaved edits: the question stays until it is answered; no stays, yes leaves, and nothing asks twice.
  await page.evaluate(`reel = { slug: "kumo-1", durationSec: 3, audio: {} }; edit = { slug: "kumo-1", shots: [], beats: [] }; saved = "before"; window.history.replaceState(null, "", "#/reel/kumo-1"); location.hash = "#/results"`);
  await box.waitFor(); await page.waitForTimeout(400); assert.equal(await box.count(), 1, "still asking");
  await page.keyboard.press("Escape"); await box.waitFor({ state: "detached" }); assert.match(page.url(), /#\/reel\/kumo-1$/);
  await page.evaluate(() => { location.hash = "#/results"; }); await box.waitFor(); await page.waitForTimeout(350); await box.locator("[value=yes]").click();
  await page.waitForURL(/#\/results$/); await page.evaluate(() => { location.hash = "#/posting"; }); await page.waitForURL(/#\/posting$/); await page.waitForTimeout(300);
  assert.equal(await box.count(), 0, "asked once"); await page.evaluate("reel = null; edit = null");
  // One asked in the instant after another was closed is asked too.
  const next = page.evaluate(`askYes("First?"); document.querySelector("dialog.ask[open]").close("no"); askYes("Second?")`);
  await box.waitFor(); assert.match(await box.innerText(), /Second/); await page.waitForTimeout(350); await box.locator("[value=yes]").click(); assert.equal(await next, true);
  // A field: Enter sends it, as the browser's box did.
  const said = page.evaluate(`askText("Why?")`); await box.waitFor(); await page.keyboard.type("too dark"); await page.keyboard.press("Enter");
  assert.equal(await said, "too dark");
  assert.deepEqual(sent.slice(seen).filter((p) => /consent|approve|reword/.test(p)), []); assert.deepEqual(errors, []);
  await ctx.close();
});

test("the way: after the numbers were read again every stop, both tip arrows and the box of the cow still answer", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning() });
  await page.goto(`${base}/#/guide`);
  await page.locator(".tr-panel h2").waitFor({ timeout: 30_000 });
  const again = () => page.evaluate(async () => { while (GD.asking) await new Promise((ok) => setTimeout(ok, 50)); await gdLoad(); await gdLoad(); return GD.step; });
  await page.waitForLoadState("networkidle");  // the first answers draw the page anew: a press belongs to a page that stands still
  const steps = await page.locator(".tr-st").evaluateAll((x) => x.map((b) => b.dataset.gdstep));
  assert.equal(steps.length, 5); assert.ok(steps.includes(await again()), "she stands on a stop");
  for (const s of [...steps].reverse()) {
    await page.locator(`[data-gdstep="${s}"]`).click(); assert.equal(await again(), s);
    assert.equal(await page.locator(`.tr-panel.s-${s}`).count(), 1, `the panel of ${s}`); assert.equal(await page.locator(".tr-cow").getAttribute("data-at"), s);
    for (const k of ["1", "-1"]) { const a = page.locator(`[data-gdtippage="${k}"]`); if (!await a.count()) continue; const was = await page.locator(".tr-tip p").innerText(); await a.click(); assert.notEqual(await page.locator(".tr-tip p").innerText(), was, `${s}: another tip`); }
  }
  await page.goto(`${base}/#/reels`); await page.locator("#guide .gd-next").waitFor(); await page.setViewportSize({ width: 390, height: 800 });
  await page.locator(".gd-open").click(); assert.ok(await page.locator("#guide .gd-also:visible").count() >= 1, "a phone has the related pages once the box is open"); assert.ok(await page.locator("[data-gdtip]").isVisible());
  await page.locator("[data-gdoff]").click(); await page.locator("[data-gdon]").click(); assert.equal(await page.locator(".gd-open").getAttribute("aria-expanded"), "false");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the guide leaves the reel editor alone: the player keeps its row, and the cow is back on the next page", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1440, height: 900, stubs: returning(), full: true });
  await page.goto(`${base}/#/reels`); await page.locator("#guide .gd-say").waitFor({ timeout: 30_000 }); await quiet(page);
  const look = () => page.evaluate(() => ({ cow: document.querySelector("#guide").offsetHeight, gd: getComputedStyle(document.documentElement).getPropertyValue("--gd").trim(), stage: document.querySelector(".stage").offsetHeight }));
  // What openReel does to the page (00-core.js), without a reel to load.
  await page.evaluate(() => { document.querySelector("#app").classList.remove("at-home"); document.body.classList.add("in-editor"); gdPaint(); });  // a late answer may paint her meanwhile
  // On a busy computer the bar's height is written one drawing later: wait for it, then look.
  await page.waitForFunction(() => !document.querySelector("#guide").offsetHeight && getComputedStyle(document.documentElement).getPropertyValue("--gd").trim() === "0px", null, { timeout: 10_000 }).catch(() => {});
  const ed = await look();
  assert.deepEqual([ed.cow, ed.gd], [0, "0px"], "no cow over the editor"); assert.ok(ed.stage > 250, `the player is ${ed.stage} px high`);
  await page.evaluate(() => showHome());
  assert.ok((await look()).cow >= 40, "back in the bar at the foot of a page");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Auto on a dark computer is dark all the way, and follows the computer while the page is open", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`${base}/#/reels`); await page.locator("#home .pagehead").waitFor({ timeout: 30_000 });
  const look = () => page.evaluate(() => ({ theme: document.documentElement.dataset.theme, panel: getComputedStyle(document.documentElement).getPropertyValue("--panel").trim(), ink: getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() }));
  const auto = await look(); assert.equal(auto.theme, "dark");
  await page.evaluate(() => { themeApply("dark"); }); assert.deepEqual(await look(), auto, "Auto is the same dark as Dark");  // 27 Dec 2026: half the page stayed light
  await page.evaluate(() => { themeApply("auto"); }); await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light"); assert.notEqual((await look()).panel, auto.panel);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("one row of tabs on every page, whole or behind one key, and one bar at the foot", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .pagehead").waitFor({ timeout: 30_000 });
  for (const at of ["posting", "words", "footage/library", "results", "accounts", "comments", "setup"]) for (const width of [1440, 1100, 800]) {
    await page.setViewportSize({ width, height: 900 }); await page.goto(`${base}/#/${at}`); await page.waitForFunction((p) => document.querySelector("header [data-page].on") && location.hash === `#/${p}` && document.querySelector("#home > .pagehead"), at); await page.waitForTimeout(150);
    const r = await page.evaluate(() => { const seen = (e) => e.getClientRects().length > 0; return {
      loose: [...document.querySelectorAll("#home > nav.tabs, #home > .itabs, #home > .footstrip, #home > .jn-bar > nav.tabs:not(.ver-pick)")].filter(seen).length,
      out: [...document.querySelectorAll("#home > .pagehead a, #home > .pagehead button")].filter((e) => seen(e) && !e.closest(".subtabs")).filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.textContent.trim()),
      wide: document.documentElement.scrollWidth - innerWidth, bar: document.querySelector("#bar").offsetHeight }; });
    assert.deepEqual([r.loose, r.out, Math.max(0, r.wide)], [0, [], 0], `${at} at ${width} px`); assert.ok(r.bar > 30 && r.bar < 70, `the bar is ${r.bar} px at ${at}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Today on a tablet: five whole steps in the first window, no words cut, the key beside the video", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .jp-st").first().waitFor({ timeout: 30_000 });
  for (const lang of ["en", "ja"]) {
    if (await page.evaluate((l) => document.documentElement.lang !== l, lang)) await page.evaluate(() => document.querySelector("#lang").click());
    await page.waitForFunction((l) => document.documentElement.lang === l, lang); await page.locator("#home .jp-st").first().waitFor();
    for (const width of [800, 900, 1024, 1180, 1440]) {
      await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(120);
      const r = await page.evaluate(() => { const box = (e) => e.getBoundingClientRect(), key = document.querySelector("#home .rp-key"), film = document.querySelector("#home .rp-film"), bar = box(document.querySelector("#bar")).top; return {
        cut: [...document.querySelectorAll("#home .jp-st")].filter((e) => e.scrollWidth > e.clientWidth + 1 || [...e.querySelectorAll("*")].some((x) => x.getClientRects().length && box(x).right > box(e).right + 1)).map((e) => e.className),
        low: Math.max(0, Math.round(Math.max(...[...document.querySelectorAll("#home .jp-st")].map((e) => box(e).bottom)) - bar)), over: key && film ? Math.max(0, Math.round(box(key).right - box(film).left)) : 0 }; });
      assert.deepEqual(r, { cut: [], low: 0, over: 0 }, `${lang} at ${width} px`);
    }
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a message of the studio (\"Restart to use it\") covers neither the bar at the foot nor a phone's menu", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .jp-st").first().waitFor({ timeout: 30_000 });
  await page.evaluate(() => sys.say("test", "warn", "A newer version of the studio is ready. Restart to use it.", ""));
  for (const width of [390, 800, 1440]) {
    await page.setViewportSize({ width, height: 844 }); await page.waitForTimeout(120);
    const over = await page.evaluate(() => { const m = document.querySelector(".sysmsg[data-sys=test]").getBoundingClientRect();
      return [...document.querySelectorAll("#bar, #bar > *, .topnav")].filter((e) => { const r = e.getBoundingClientRect(); return r.height && e.checkVisibility() && r.top < m.bottom && r.bottom > m.top && r.left < m.right && r.right > m.left; }).map((e) => e.id || e.className); });
    assert.deepEqual(over, [], `at ${width} px`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

// 28 Dec 2026, found on a new picture for the docs: the bar at the foot and every small progress bar share the class "bar",
// so the spending limits, uploads and long videos had black blocks 56 px tall, and the reel editor had none.
test("a progress bar is a thin line on a page and in the editor; only the bar at the foot is tall", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .jp-st").first().waitFor({ timeout: 30_000 });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const high = await page.evaluate(() => { const app = document.querySelector(".app"), was = app.className, out = [];
      const add = (to) => { const d = document.createElement("div"); d.className = "bar"; d.innerHTML = "<i></i>"; to.append(d); const h = d.getBoundingClientRect().height; d.remove(); return h; };
      out.push(add(document.querySelector("#home .jp-st"))); app.classList.remove("at-home"); const box = document.createElement("div"); app.append(box); out.push(add(box)); box.remove(); app.className = was;
      return out; });
    assert.ok(high.every((h) => h > 2 && h <= 10), `at ${width} px: ${high}`);
  }
  assert.ok(await page.evaluate(() => document.querySelector("#bar").getBoundingClientRect().height) >= 40);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// 27 Dec 2026, a newcomer's walk by hand: the first changed word gave a black screen, and every picture in the editor's
// library lay under a black box (the guide's page and a picture's corner badge had the same short class).
test("the editor shows the picture as soon as a word is changed, and the library shows its pictures", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .jp-st").first().waitFor({ timeout: 30_000 });
  const r = await page.evaluate(() => {
    reel = { slug: "kumo-latte", durationSec: 4, beats: [] }; edit = { slug: "kumo-latte", beats: [], shots: [{ kind: "video", assetId: 7, sec: 4, start: 0 }] }; mode = "rendered"; t = 1;
    setMode("edit"); const drawn = pv.dataset.src; reel = edit = null;
    document.body.insertAdjacentHTML("beforeend", '<div class="tile" id="probe" style="width:150px;height:190px"><div class="tr"><span>x1</span></div></div>');
    return { drawn, badge: document.querySelector("#probe .tr").getBoundingClientRect().height < 40 };
  });
  assert.deepEqual(r, { drawn: "/proxy?id=7", badge: true });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the cow's good news never lies on Review: it waits for Today", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/review`); await page.locator("#home .rvacts").first().waitFor({ timeout: 30_000 });
  await page.evaluate(() => { document.querySelector(".gm-cheer")?.remove(); GM.v = { ...(GM.v || {}), goals: [], items: [{ id: "hat", on: "head" }], friends: [], fresh: ["hat"] }; gmCheer(GM.v); });
  assert.equal(await page.locator(".gm-cheer").count(), 0);
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator(".gm-cheer").waitFor({ timeout: 10_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Post without a network and without a post asks one thing: where the videos should go", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = { ...returning(), "/api/posts": [], "/api/autopost": { ready: { youtube: false }, networks: ["youtube"], runs: {}, waiting: [], chrome: false, startup: {}, planning: false, checking: false, today: "2026-12-28",
    settings: { plan: { on: true, networks: [], aheadDays: 14, tiktokAheadDays: 9, tiktokPerDay: 1, hour: 9, themeDays: 3, skipStalled: true, rankByScore: true, skipSeen: true }, verify: { on: true, missingAfterH: 6 },
      catchUp: { on: true, graceH: 2 }, tidy: { on: true }, health: { on: true, warnDays: 3 }, drafts: { on: false, perDay: 2, queueDays: 14 }, learn: { steer: true, explore: 15 }, explainers: { approve: false } } } };
  const { ctx, page, errors } = await open({ stubs, full: true });
  await page.goto(`${base}/#/posting`); await page.locator("#home .st .rp-key").waitFor({ timeout: 30_000 });
  assert.deepEqual(await page.evaluate(() => [document.querySelector("#home .st .rp-key").getAttribute("href"), document.querySelectorAll("#home .p30-health, #home .po-foot").length]), ["#/accounts", 0]);
  // Somebody who posts everything by hand has no account to connect: one press opens the week, and it stays.
  await page.locator("[data-pobyhand]").click(); await page.locator("#lnWeek").waitFor();
  await page.reload(); await page.locator("#lnWeek").waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("on a phone the lamp sits in the header, never on the page", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), width: 390, height: 844 });
  await page.goto(`${base}/#/home`); await page.locator("#guide .gd-open").waitFor({ timeout: 30_000 });
  assert.ok(await page.evaluate(() => document.querySelector("#guide .gd-open").getBoundingClientRect().bottom <= document.querySelector(".app > header").getBoundingClientRect().bottom + 1));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a beginner's walk: Reject is a row of its own, help closes with the page, YouTube without its Google app opens the steps", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/review`); await page.locator("#home [data-tdrej]").first().click({ timeout: 30_000 });
  const box = await page.evaluate(() => { const b = document.querySelector(".td-rej").getBoundingClientRect(), k = document.querySelector("[data-tdrej]").getBoundingClientRect(), bar = document.querySelector(".rvacts").getBoundingClientRect(); return { under: b.top >= k.bottom - 1, wide: b.width > bar.width * 0.9, key: k.height < 60 }; });
  assert.deepEqual(box, { under: true, wide: true, key: true });
  await page.evaluate(() => { palOpen("help"); location.hash = "#/accounts"; });
  await page.waitForFunction(() => page === "accounts" && !document.querySelector("#pal .palbox"), null, { timeout: 10_000 });
  // Drawn and counted in one go: an answer of the studio in between puts its own sign-in state back.
  assert.equal(await page.evaluate(() => { yt = { app: false, connected: false }; renderHome(true); return [...document.querySelectorAll("#home a[href='/api/youtube/connect']")].filter((a) => a.closest(".acr-row, .acr, li, article")).length; }), 0);
  assert.equal(await page.evaluate(async () => { await document.fonts.load("800 20px 'Dela Gothic One'", "確認"); return [...document.fonts].find((f) => f.family.includes("Dela")).weight; }), "100 900", "one weight for all: no smeared second one");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("your own words on a picture: the box and its button are whole in a small window", async (t) => {
  if (!browser) return t.skip(why);
  const board = { shots: [1, 2, 3, 4, 5].map((n) => ({ shot: n, sec: 2, lines: [{ ja: `Line ${n}` }], shows: "" })) };
  const { ctx, page, errors } = await open({ stubs: { ...returning(), "/api/reel": { slug: "kumo-latte", beats: [], shots: [1, 2, 3, 4, 5].map((n) => ({ file: `${n}.mov`, sec: 2, thumb: "", faces: 0 })) }, "/api/storyboard": board, "/api/storyboard/others": { others: [] } }, width: 1240, height: 700 });
  await page.goto(`${base}/#/review`); await page.locator("#home .rvacts").first().waitFor({ timeout: 30_000 });
  await page.locator("[data-sbshot='2']").first().click({ timeout: 10_000 });
  const seen = await page.evaluate(() => { const b = document.querySelector(".sbsay button").getBoundingClientRect(), at = document.elementFromPoint(b.x + b.width / 2, b.bottom - 3); return !!at?.closest(".sbsay button"); });
  assert.equal(seen, true, "Use these words can be pressed without scrolling");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a script's fields: words typed right after a click into the next one are kept, by mouse and by Tab", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/explainer/new`); await page.waitForFunction(() => page === "explainer" && overviewLoaded, null, { timeout: 30_000 });
  await page.evaluate(() => { EX.start = false; EX.sel = EX.for = "new"; exCommit({ slug: "kumo", title: "Kumo", scenes: [{ kind: "cover", sec: 3, kicker: "How", ja: "One thing", en: "" }] }); });
  await page.locator('[data-exf="scenes.0.kicker"]').click(); await page.keyboard.type("AAA");
  await page.locator('[data-exf="scenes.0.ja"]').click(); await page.keyboard.type("BBB");
  await page.keyboard.press("Tab"); await page.keyboard.type("CCC");
  const s = await page.evaluate(() => JSON.parse(EX.text).scenes[0]);
  assert.deepEqual([/AAA/.test(s.kicker), /BBB/.test(s.ja), /CCC/.test(s.en)], [true, true, true]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the keyboard alone: its place is kept, never on another video's Approve; page keys scroll, and a window holds Tab and gives the focus back", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = returning(); stubs["/api/overview"].reels = ["kumo-1", "kumo-2"].map((s) => reel(s, "rendered"));
  const { ctx, page, errors } = await open({ width: 640, height: 450, stubs });
  await page.goto(`${base}/#/review`);
  await page.locator("[data-revok]").first().waitFor();
  const at = () => page.evaluate(() => { const a = document.activeElement; return a === document.body ? "body" : a.dataset.revok ? "approve" : a.id || a.tagName; });
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("End");
  await page.waitForFunction(() => document.querySelector("#home").scrollTop > 0);
  await page.evaluate(() => { window.renderHome = () => {}; });  // the page stands still, so only what this test takes away is gone
  // The button under the keyboard is gone for good; the next video's Approve looks the same.
  await page.evaluate(() => { const b = document.querySelector("[data-revok]"), next = b.cloneNode(true); next.dataset.revok = "kumo-other"; b.focus(); b.replaceWith(next); });
  await page.waitForFunction(() => document.activeElement?.id === "home");
  // A link with no id and no data is found again by what it is.
  const kept = await page.evaluate(async () => {
    const a = Object.assign(document.createElement("a"), { href: "#/learn", textContent: "Look" }), home = document.querySelector("#home");
    home.append(a); a.focus(); const b = a.cloneNode(true); a.replaceWith(b);
    await new Promise((ok) => setTimeout(ok, 700)); return document.activeElement === b;
  });
  assert.equal(kept, true);
  await page.locator("#moreBtn").focus(); await page.keyboard.press("Enter"); await page.locator("#moreMenu [role=menuitem]").first().waitFor();
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => moreOpen), false);
  assert.notEqual(await at(), "body");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("after a yes the keyboard never stands on the yes of the next video, nor on any button that acts and does not say for what", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning() });
  await page.goto(`${base}/#/posting`); await page.locator("#home").waitFor();
  const buttons = await page.evaluate(() => {
    BY.list = [{ slug: "kumo-1", posts: [] }, { slug: "kumo-2", posts: [] }]; return BY.list.map((x) => byAct(x));
  }).catch(() => []);
  for (const [i, html] of buttons.entries()) if (/data-by(yes|agreed)/.test(html)) assert.match(html, new RegExp(`data-by(yes|agreed)="kumo-${i + 1}"`));
  await page.evaluate(() => { window.renderHome = () => {}; });
  for (const kind of ["do", "send", "make", "ai", "drop"]) {
    await page.keyboard.press("Shift");
    await page.evaluate((k) => {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: "Yes" }); b.dataset.yes = "1"; b.dataset.kind = k;
      document.querySelector("#home").append(b); b.focus(); const next = b.cloneNode(true); next.id = ""; next.className = "next"; b.replaceWith(next);
    }, kind);
    await page.waitForFunction(() => document.activeElement?.id === "home");
    await page.evaluate(() => document.querySelector("#home .next").remove());
  }
  // In an open window the keyboard rests on the window, not on its first button.
  await page.evaluate(() => {
    const d = document.createElement("dialog"); d.id = "probeBox"; d.innerHTML = '<button type="button" data-kind="send">Send it</button><button type="button" id="gone">Look</button>';
    document.body.append(d); d.showModal(); document.getElementById("gone").focus(); document.getElementById("gone").remove();
  });
  await page.waitForFunction(() => document.activeElement?.id === "probeBox");
  assert.deepEqual(errors, []);
  await ctx.close();
});
