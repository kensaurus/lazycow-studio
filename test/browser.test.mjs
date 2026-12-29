/**
 * FILE: test/browser.test.mjs
 * PURPOSE: The page in a real browser: a new studio, Today, the wall and the desk. The other UI tests read the source as text, so nobody saw that the bell opened a
 *          panel the header cut off, that a tip stayed over the page after a click, or that two counts disagreed
 *          (outside audit, 20 Dec 2026).
 * USAGE: npm test (skipped, with the reason, where no Chrome or Edge is installed). The studio they open: test/helpers/browser-studio.mjs
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { base, browser, desk, deskView, empty, home, open, problem, reel, returning, why } from "./helpers/browser-studio.mjs";

test("before setup has run: the page says what is missing and how to fix it", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open();
  await page.goto(`${base}/#/home`);
  await page.locator("#home").getByText(/Python is not set up yet.*double-click Start Lazycow/).waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("first run: an empty studio asks for footage first, with no page error", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: empty() });
  await page.goto(`${base}/#/home`);
  await page.locator("#home").getByText("Choose a folder").first().waitFor({ timeout: 30_000 });
  assert.equal(await page.locator("#home .jp, #home #hmNeeds").count(), 0, "one thing to do, not the whole studio");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "nothing wider than the window");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("first run: the sample cafe is offered, also when the list of projects answers last", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: empty() });
  let answer = () => {};
  const late = new Promise((ok) => { answer = () => ok(undefined); });
  await page.route("**/api/workspaces", async (r) => { await late; await r.fulfill({ json: { active: "main", running: "main", home, canSample: true, list: [{ id: "main", name: "Cafe Kumo", main: true }] } }); });
  await page.goto(`${base}/#/home`);
  await page.locator("#home").getByText("Choose a folder").first().waitFor({ timeout: 30_000 });
  assert.equal(await page.locator("#hmTry").count(), 0);
  answer();
  await page.locator("#hmTry").waitFor({ timeout: 10_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the bell's panel is on the screen, under its button, and Escape gives the keyboard back", async (t) => {
  if (!browser) return t.skip(why);
  for (const width of [1440, 900, 390]) {
    const { ctx, page } = await open({ width, stubs: returning(), full: true });
    await page.goto(`${base}/#/home`); await page.locator("#home .hm-grid").waitFor({ timeout: 30_000 });
    const phone = width <= 960, key = phone ? "moreBtn" : "newsBtn";  // on a phone or a tablet the bell is an item of the ⋯ menu
    if (phone) { await page.click("#moreBtn"); await page.click('#moreMenu [data-moreact="news"]'); } else await page.click("#newsBtn");
    const seen = await page.evaluate(() => { const r = document.querySelector("#newsPanel").getBoundingClientRect(); return { top: !!document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(40, r.height / 2))?.closest("#newsPanel"), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 }; });
    assert.deepEqual(seen, { top: true, inside: true }, `at ${width} px`);
    await page.keyboard.press("Escape");
    assert.deepEqual(await page.evaluate(() => [document.querySelector("#newsPanel").hidden, document.querySelector("#newsBtn").getAttribute("aria-expanded"), document.activeElement.id]), [true, "false", key]);
    await ctx.close();
  }
});

test("a tip does not stay over the page after a click", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page } = await open({ stubs: returning() });
  await page.goto(`${base}/#/home`); await page.locator("#home .hm-grid").waitFor({ timeout: 30_000 });
  const gear = page.locator("#setBtn"), box = await gear.boundingBox();
  const shown = () => page.evaluate(() => typeof tipFor !== "undefined" && !!tipFor);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForFunction(() => !!tipFor, null, { timeout: 5000 });  // a real hover still gets its tip
  await page.mouse.down(); await page.mouse.up();
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);  // the hand trembles; the pointer has not left
  await page.waitForTimeout(1200);
  assert.equal(await shown(), false);
  await ctx.close();
});

test("Today: the five steps first (what needs you first on a phone), and one number for what needs you", async (t) => {
  if (!browser) return t.skip(why);
  for (const width of [1440, 390]) {
    const stubs = returning(), { ctx, page, errors } = await open({ width, stubs });
    await page.goto(`${base}/#/home`); await page.locator("#home .jp").waitFor({ timeout: 30_000 });
    const top = (s) => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, s);
    assert.equal(await top("#home .jp") < await top("#home .hm-grid"), width > 700, `order at ${width} px`);
    const counts = () => page.evaluate(() => { return { box: Number(document.querySelector("#hmNeeds .td-n")?.textContent), button: Number(document.querySelector("#probBtn").textContent.trim()), list: WN.live(WN.expand(WN.items())).length }; });
    const same = async (when) => { const c = await counts(); assert.deepEqual([c.box, c.button], [c.list, c.list], `${when} at ${width} px: ${JSON.stringify(c)}`); };
    await same("at first");
    stubs["/api/problems"] = { items: [problem("a"), problem("b"), problem("c")] };  // one more arrives while the page is open
    await page.evaluate(() => PROB.load());
    await page.waitForFunction(() => PROB.items.some((x) => x.id === "c"), null, { timeout: 10_000 });
    await same("after one more arrives");
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("Accounts: the numbers at the top are the lists below, and Settings says the same", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning() });
  await page.goto(`${base}/#/accounts`); await page.locator(".accnum").first().waitFor({ timeout: 30_000 });
  const n = (s) => Number(/\d+/.exec(s)?.[0] ?? 0);
  const got = await page.evaluate(() => ({ chips: [...document.querySelectorAll(".accnum")].map((e) => e.innerText.replace(/\s+/g, " ")), lists: [...document.querySelectorAll(".accsec h2")].filter((h) => h.querySelector(".count")).map((h) => h.textContent.replace(/\s+/g, " ").trim()) }));
  for (const name of ["Ready", "Needs one step", "Not used"]) {
    const chip = got.chips.find((x) => x.includes(name)), list = got.lists.find((x) => x.startsWith(name));
    assert.equal(list ? n(list) : 0, chip ? n(chip) : 0, `${name}: ${JSON.stringify(got)}`);
  }
  const used = got.chips.filter((x) => !x.includes("Not used")).reduce((a, x) => a + n(x), 0);
  await page.goto(`${base}/#/keys/general`);
  await page.getByText(`${used} networks in use`).waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Posting shows its bookings while the list of themes is still on its way (BL-192)", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning() });
  let answer = () => {};
  const late = new Promise((ok) => { answer = () => ok(undefined); });
  await page.route("**/api/themes", async (r) => { await late; await r.fulfill({ json: { cafe: { title: "Cafe", slots: 4 } } }); });
  await page.goto(`${base}/#/posting`);
  await page.waitForFunction(() => postsLoaded && overviewLoaded, null, { timeout: 15_000 });
  assert.equal(await page.evaluate(() => themes), null, "the themes have not come yet");
  answer();
  await page.waitForFunction(() => !!themes?.cafe, null, { timeout: 10_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the wall: a word on any screen finds the video, the stages count what was found, and the address keeps it", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = desk(); stubs["/api/overview"].reels = [{ ...reel("kumo-one", "approved"), words: "コーヒーの香り" }, { ...reel("kumo-two", "rendered"), words: "窓ぎわの席" }, { ...reel("kumo-three", "rendered"), words: "" }]; stubs["/api/posts"] = [];
  const { ctx, page, errors } = await open({ width: 1440, height: 900, stubs, full: true });
  await page.goto(`${base}/#/reels`); await page.locator(".wl-t").first().waitFor({ timeout: 30_000 });
  const names = () => page.evaluate(() => [...document.querySelectorAll(".wl-t")].map((x) => x.dataset.wl).sort());
  assert.equal((await names()).length, 3);
  assert.equal(await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight), 0, "the page itself does not scroll");
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press("/");
  assert.equal(await page.evaluate(() => !!document.activeElement.matches("[data-wlq]") && !document.querySelector("#palQ")), true, "/ goes to the page's own search box");
  await page.keyboard.type("こーひー"); await page.waitForFunction(() => document.querySelectorAll(".wl-t").length === 1);
  assert.deepEqual(await names(), ["kumo-one"]);
  assert.equal(await page.locator('.wl-tabs .on .n').innerText(), "1", "the stages count what was found");
  await page.waitForFunction(() => decodeURIComponent(location.hash).includes("q=こーひー"));
  await page.reload(); await page.locator(".wl-t").first().waitFor(); assert.deepEqual(await names(), ["kumo-one"], "a reload finds the same");
  await page.locator("[data-wlq]").fill("nothing like this"); await page.waitForFunction(() => !document.querySelector(".wl-t"));
  assert.ok(await page.locator("#wlWall :is(a, button)").count() >= 1, "nothing found: a way on");
  await page.locator("[data-wlq]").fill(""); await page.waitForFunction(() => document.querySelectorAll(".wl-t").length === 3);
  await page.locator(".wl-tabs .s-review").click(); await page.waitForFunction(() => document.querySelectorAll(".wl-t").length === 2);
  assert.match(page.url(), /show=review/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the wall: a click plays beside it, the keys move and close it, and a narrow window plays over it", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1440, height: 900, stubs: desk(), full: true });
  await page.goto(`${base}/#/reels`); await page.locator(".wl-t").first().waitFor({ timeout: 30_000 });
  const on = () => page.evaluate(() => [...document.querySelectorAll(".wl-t")].findIndex((x) => x.classList.contains("on")));
  await page.locator(".wl-pic").nth(1).click(); await page.locator(".wl-side").waitFor();
  assert.equal(await on(), 1);
  const box = await page.evaluate(() => { const a = document.querySelector(".wl-main").getBoundingClientRect(), b = document.querySelector(".wl-side").getBoundingClientRect(); return { beside: b.left >= a.right - 1, in: b.right <= innerWidth + 1 }; });
  assert.deepEqual(box, { beside: true, in: true });
  await page.keyboard.press("ArrowRight"); assert.equal(await on(), 2);
  await page.keyboard.press("Escape"); assert.equal(await page.locator(".wl-side:visible").count(), 0);
  for (const width of [1100, 800, 390]) {
    await page.setViewportSize({ width, height: 844 }); await page.locator(".wl-pic").first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} px: nothing beside the window`);
    await page.locator(".wl-pic").first().click(); await page.locator(".wl-side").waitFor();
    assert.ok(await page.evaluate(() => { const b = document.querySelector(".wl-side").getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1; }), `${width} px`);
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("explainers: Make it queues one as it is, and a new script keeps the name it was saved under", async (t) => {
  if (!browser) return t.skip(why);
  const made = { ...reel("kumo-ex", "draft"), type: "explainer", scenes: 5, seconds: 20 }, script = { slug: "kumo-ex", title: "Kumo", scenes: [{ kind: "cover", ja: "Kumo", sec: 3 }] };
  const stubs = { ...returning(), "/api/overview": { ...returning()["/api/overview"], reels: [made] }, "/api/explainers": { scripts: [{ slug: "kumo-ex", title: "Kumo", seconds: 20, updated: 1 }] },
    "/api/project": { slug: "kumo-ex", kind: "explainer", shots: [], explainer: script } };
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs, full: true });
  const sent = [];
  await page.route("**/api/{render,project,explainers/save,explainers/check}", async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    const path = new URL(r.request().url()).pathname, body = r.request().postDataJSON(); sent.push([path, body]);
    await r.fulfill({ json: path === "/api/render" ? { slug: body.slug, status: "queued" } : { ok: true, saved: true, slug: body.script?.slug, errors: [], warnings: [], problems: ["length 0s"] } });
  });
  await page.goto(`${base}/#/explainer`); await page.locator('[data-wl="kumo-ex"]').first().waitFor({ timeout: 30_000 });
  await page.evaluate(() => makeDraft("kumo-ex"));
  assert.deepEqual(sent.filter(([p]) => /render|project/.test(p)), [["/api/render", { slug: "kumo-ex" }]], "never checked as a reel with no shots");
  await page.goto(`${base}/#/explainer/new`); await page.waitForFunction(() => EX.sel === "new");
  await page.evaluate((s) => { EX.start = false; exCommit(s); }, script); await page.locator("[data-exsave]").waitFor({ timeout: 10_000 });
  const saves = () => sent.filter(([p]) => p.endsWith("/save")).map(([, b]) => [b.script.slug, b.replace]);
  for (const n of [1, 2]) { await page.waitForFunction(() => !EX.busy); await page.evaluate(() => document.querySelector("[data-exsave]").click()); await page.waitForTimeout(400); assert.equal(saves().length, n); }
  assert.deepEqual(saves(), [["kumo-ex-2", false], ["kumo-ex-2", true]], "the second save goes to the same script, not to the older one");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Reels on a wide window: the list, one reel as tall as the window, its facts; the keys, the sides and the full screen", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  const now = () => page.evaluate(() => ({ at: FW.list.indexOf(FW.sel), n: FW.list.length, tabs: document.querySelectorAll('.fw-row[tabindex="0"]').length, tall: document.querySelector("video.fw-vid").offsetHeight, bar: !!document.querySelector("header").offsetHeight, over: document.querySelector("#home").scrollHeight - document.querySelector("#home").clientHeight }));
  const first = await now();
  assert.deepEqual([first.at, first.n, first.tabs, first.over], [0, 5, 1, 0], "five reels, one tab stop, and the page itself does not scroll");
  assert.ok(first.tall > 700, `the video is ${first.tall} px of 900`);
  await page.keyboard.press("j"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("k");
  assert.equal((await now()).at, 1);
  await page.locator('[data-fwsel="kumo-one"]').click();
  assert.equal(await page.locator(".fw-where li").count(), 2, "every place it went, the Instagram Story too");
  await page.locator("[data-fwstage]").focus(); await page.keyboard.press("f");
  assert.equal(await page.evaluate(() => FW.full), false, "a letter typed in a list of choices is not a command");
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press("f");
  await page.waitForFunction((h) => document.querySelector("video.fw-vid").offsetHeight > h, first.tall, { timeout: 5000 });
  assert.equal((await now()).bar, false);
  await page.keyboard.press("f"); await page.waitForFunction(() => !FW.full && !document.fullscreenElement);
  assert.equal((await now()).bar, true);
  await page.click('[data-fwside="list"]'); await page.click('[data-fwside="side"]');
  assert.equal(await page.locator(".fw-list:visible, .fw-side:visible").count(), 0);
  await page.reload(); await page.locator(".fw").waitFor(); assert.equal(await page.locator(".fw-list:visible").count(), 0, "put away stays put away");
  await page.setViewportSize({ width: 1100, height: 800 }); await page.locator(".wl-t").first().waitFor();
  assert.equal(await page.locator(".fw, .fw-tools").count(), 0, "a narrow window has the wall");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the Reels desk: a reel being made shows its progress, a failed one says why, and a redraw keeps the place in the list", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = desk(), many = Array.from({ length: 40 }, (_, i) => ({ ...reel(`kumo-${i}`, "approved"), hook: "C:/r/hook.jpg" }));
  Object.assign(many[1], { rendered: false, job: { slug: "kumo-1", status: "running", stage: 2, stages: 7, pct: 20, label: "Drawing", eta: 90, cancellable: true } });
  Object.assign(many[2], { job: { slug: "kumo-2", status: "error", lines: ["boom"] }, faces: 2 });
  stubs["/api/overview"].reels = many; stubs["/api/posts"] = [];
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs, full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  await page.evaluate(() => fwSelect("kumo-1"));
  assert.match(await page.locator(".fw-stage .ring").innerText(), /Drawing[\s\S]*20%/);
  await page.evaluate(() => paintJob({ slug: "kumo-1", status: "running", stage: 3, stages: 7, pct: 55, label: "Sound", eta: 40, cancellable: true }));
  assert.match(await page.locator(".fw-stage .ring").innerText(), /Sound[\s\S]*55%/, "the progress moves without a redraw");
  await page.evaluate(() => fwSelect("kumo-2"));
  assert.equal(await page.locator(".fw-side .warnline").count(), 1); assert.equal(await page.locator(".fw-side .fw-faces").count(), 1);
  const tops = await page.evaluate(() => { const rows = document.querySelector(".fw-rows"); rows.scrollTop = 900; document.querySelector(".fw-row.on").focus({ preventScroll: true }); renderHome(true); return [document.querySelector(".fw-rows").scrollTop, document.activeElement.dataset.fwsel]; });
  assert.deepEqual(tops, [900, "kumo-2"]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the video being watched goes on when the page redraws itself, and Today opens with the next post", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1600, height: 1000, stubs: desk(), full: true });
  await page.goto(`${base}/#/home`); await page.locator(".rp-poster .rp-phone").waitFor({ timeout: 30_000 });
  assert.match(await page.locator(".rp-next > a").innerText(), /kumo-two/); assert.equal(await page.locator(".rp-say h2").count(), 1, "one thing to do, said large");
  assert.equal(await page.evaluate(() => { const v = document.querySelector("video.fw-vid"); renderHome(true); return v === document.querySelector("video.fw-vid"); }), true);
  await page.setViewportSize({ width: 1100, height: 900 }); await page.locator(".hm-grid").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "the poster fits a narrower window");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Versions shows the booked reels it is about, and an empty Comments shows the last answers, with its settings one press away", async (t) => {
  if (!browser) return t.skip(why);
  const answered = { id: "c1", network: "youtube", author: "Mika", text: "Is parking free?", kind: "question", topics: [], state: "answered", at: "2026-12-20T01:00:00Z", reply: { text: "Yes.", at: "2026-12-20T02:00:00Z" } };
  const { ctx, page, errors } = await open({ width: 1600, height: 1000, full: true, stubs: { ...desk(),
    "/api/versions/todo": { ready: [], open: [{ slug: "kumo-1", mismatches: 2, hook: 6 }], kept: [{ slug: "kumo-2", status: "explainer" }, { slug: "kumo-3", status: "discarded" }], booked: 3, inline: 0, making: { status: "none" }, switching: {} },
    "/api/comments": { items: [answered], counts: { open: 0, answered: 1, skipped: 0, quiet: 0 }, networks: {}, settings: {}, answers: { topics: {} }, topics: [] } } });
  await page.goto(`${base}/#/versions`); await page.locator(".ver-tiles").waitFor({ timeout: 30_000 });
  assert.deepEqual(await page.locator(".ver-tiles a").evaluateAll((l) => l.map((a) => a.getAttribute("href"))), ["#/reel/kumo-1", "#/explainer/kumo-2"], "the re-cut that was not better is not a next step");
  await page.goto(`${base}/#/comments`); await page.locator(".cm-quiet").waitFor({ timeout: 30_000 });
  assert.match(await page.locator(".cmlist").innerText(), /Is parking free[\s\S]*Yes\./, "what they said, then your answer");
  assert.equal(await page.locator("#cmSet").count(), 0);
  await page.locator("[data-cmset]").click(); assert.equal(await page.locator("#cmSet [data-cmauto]").count(), 1); await page.locator("[data-cmset]").click();
  const clear = () => page.evaluate(() => document.querySelector(".cm-head").getBoundingClientRect().bottom <= document.querySelector(".cm-quiet").getBoundingClientRect().top);
  assert.equal(await clear(), true);
  await page.setViewportSize({ width: 390, height: 844 }); assert.equal(await clear(), true, "the filters are never under the headline");
  assert.equal(await page.evaluate(() => { const h = document.querySelector("#home"); return h.scrollWidth - h.clientWidth; }), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the three tabs of Comments open what they say, also from the old addresses while the page is open", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ full: true, stubs: { ...desk(), "/api/comments": { items: [], counts: { open: 0, answered: 0, skipped: 0, quiet: 0 }, networks: {}, settings: {}, answers: { topics: {} }, topics: [] } } });
  await page.goto(`${base}/#/comments`); await page.locator(".cm-quiet").waitFor({ timeout: 30_000 });
  const at = () => page.evaluate(() => [location.hash, document.querySelector(".cm-tabs .on")?.getAttribute("href"), !!document.querySelector(".cm-quiet"), document.querySelector(".cm-more h2")?.textContent.trim().slice(0, 12) || ""]);
  await page.locator('.cm-tabs a[href="#/comments/mentions"]').click(); await page.locator(".cm-more").waitFor(); const mentions = await at();
  await page.locator('.cm-tabs a[href="#/comments/find"]').click(); await page.waitForFunction(() => document.querySelector(".cm-tabs .on")?.getAttribute("href") === "#/comments/find"); const find = await at();
  assert.deepEqual(mentions.slice(0, 3), ["#/comments/mentions", "#/comments/mentions", false]); assert.equal(find[2], false);
  assert.ok(mentions[3] && find[3] && mentions[3] !== find[3], "each tab its own list");
  await page.locator('.cm-tabs a[href="#/comments"]').click(); await page.locator(".cm-quiet").waitFor();
  for (const [old, now] of [["mentions", "mentions"], ["bluesky", "find"]]) {
    await page.evaluate((o) => { location.hash = `#/ideas/${o}`; }, old);
    await page.waitForFunction((n) => location.hash === `#/comments/${n}` && document.querySelector(".cm-tabs .on")?.getAttribute("href") === location.hash, now);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a new studio opens on Today: the one box, files already in the folder offered there, the reading counted, and no other page has a box", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: empty() });
  await page.route("**/api/sources?look=1", async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.fulfill({ json: { sources: [], last: { new: 12, sources: [] } } }); });
  let job = null; await page.route("**/api/jobs", (r) => r.fulfill({ json: { jobs: job ? [job] : [] } }));
  await page.goto(`${base}/`); await page.locator("#home .hm-one .addbox, #home .hm-one [data-addpick], #home .hm-one button").first().waitFor({ timeout: 30_000 });
  assert.equal(await page.evaluate(() => document.querySelector("header [data-page].on")?.dataset.page), "home", "nobody is sent to Settings first");
  await page.locator("#home .hm-found [data-srcwatch]").waitFor({ timeout: 15_000 });
  await page.waitForFunction(() => document.querySelector("#setCount").textContent === "3", null, { timeout: 10_000 });  // the project's name, the videos, where they go: the cards that say To do
  const say = (d) => page.waitForFunction((n) => document.querySelector("#home")?.innerText.replace(/\s/g, "").match(new RegExp(`${n}(/|of)12`)), d, { timeout: 12_000 });
  for (const done of [3, 9]) { job = { id: 1, kind: "watch", slug: "watch", status: "running", done, of: 12, lines: [] }; await say(done); }
  job = null; await page.goto(`${base}/#/setup`); await page.locator(".su-say h2").waitFor(); assert.equal(await page.locator("#home .hm-one").count(), 0, "Settings leads to the box, it has none of its own");
  assert.equal(await page.locator(".su-say a").getAttribute("href"), "#/home");
  assert.equal(await page.locator(".su-card h3 em").filter({ hasText: "To do" }).count(), 3, "the number on the gear is the number of these cards");
  assert.deepEqual(errors, []);
  await ctx.close();
});
