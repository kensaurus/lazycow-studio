/**
 * FILE: test/photo-posts.test.mjs
 * PURPOSE: A photo post as one post with every slide on Facebook or Bluesky (BL-052): what the route starts, what the page
 *          shows for each state, and that the AI tool books only a set a person approved.
 * OVERVIEW: The route is run with made-up helpers, the page's own functions are cut out of it and run; nothing is sent.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { stillsRoutes } from "../server/routes/stills.mjs";
import { base, browser, open, quiet, returning, why } from "./helpers/browser-studio.mjs";

const ID = "0101-090000-01-pano-views";
function route({ busy = null, answer = {} } = {}) {
  const ran = [], jobs = new Map(busy ? [[busy, { status: "running" }]] : []);
  const handle = stillsRoutes({ STORY_FORMATS: ["poll"], DATA: "data", jobs, jobView: (j) => j, body: async (r) => r.body,
    pyResult: async (args) => { ran.push(args); return answer; }, startTask: (slug, kind, args) => { ran.push(args); return { slug, kind }; },
    send: (res, code, out) => { res.code = code; res.out = out; }, sendFile: () => {} });
  return { ran, post: async (path, body) => { const res = {}; await handle({ method: "POST", body }, res, new URL(`http://x${path}`)); return res; } };
}

test("posting now and booking name the network; anything but Facebook and Bluesky is refused", async () => {
  const r = route({ answer: { queued: true } });
  assert.equal((await r.post("/api/stills/post", { id: ID, network: "facebook" })).out.slug, "stills-post");
  await r.post("/api/stills/post", { id: ID, network: "bluesky", force: true });
  await r.post("/api/stills/schedule", { id: ID, network: "bluesky", at: "2027-01-20T12:15+09:00" });
  await r.post("/api/stills/schedule", { id: ID });
  await r.post("/api/stills/unschedule", { id: ID, network: "facebook" });
  assert.deepEqual(r.ran, [["stills", "post", ID, "--to", "facebook"], ["stills", "post", ID, "--to", "bluesky", "--force"],
    ["stills", "schedule", ID, "--to", "bluesky", "--at", "2027-01-20T12:15+09:00"], ["stills", "schedule", ID], ["stills", "unschedule", ID, "--to", "facebook"]]);
  for (const network of ["instagram", "--force", "", 3]) for (const p of ["post", "schedule"]) assert.equal((await r.post(`/api/stills/${p}`, { id: ID, network })).code, 400, `${p} ${network}`);
  assert.equal((await r.post("/api/stills/schedule", { id: ID, at: "tomorrow" })).code, 400, "a time that is no time does not become the next lunchtime");
  assert.equal((await r.post("/api/stills/post", { id: "../x", network: "facebook" })).code, 400);
  assert.equal(r.ran.length, 5);
  assert.equal((await route({ busy: "stills-post" }).post("/api/stills/post", { id: ID, network: "facebook" })).code, 409);
});

test("another size is made for a download only, and only a known one (BL-079)", async () => {
  const r = route({ answer: { files: ["xiaohongshu-01.jpg"], zip: "xiaohongshu.zip" } });
  assert.equal((await r.post("/api/stills/export", { id: ID, size: "xiaohongshu" })).out.zip, "xiaohongshu.zip");
  assert.deepEqual(r.ran, [["stills", "export", ID, "--size", "xiaohongshu"]]);
  for (const b of [{ id: ID, size: "--force" }, { id: ID }, { id: "../x", size: "nap-camp" }]) assert.equal((await r.post("/api/stills/export", b)).code, 400);
  const no = await route({ answer: { error: "only a carousel has this size", code: "refused" } }).post("/api/stills/export", { id: ID, size: "xiaohongshu" });
  assert.equal(no.code, 409); assert.equal(r.ran.length, 1);
});

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const js = read("server/ui/js/04-photos.js");
test("the Facebook and Bluesky tabs show what became of the set there", () => {
  const src = js.slice(js.indexOf("const PH_HOME"), js.indexOf("function phProgress"));
  const box = (posts, postJob = null) => new Function("phView", "NET_NAME", "isActive", "escUrl", "esc", "ico", "tr", "tdPhWhen", "whyText", `${src}\nreturn phNetBox;`)(
    { postJob }, { facebook: "Facebook", bluesky: "Bluesky" }, (j) => j.status === "running", String, String, () => "", (k) => `[${k}]`, String, (t) => t)({ id: ID, slides: ["a", "b"], posts }, "bluesky");
  assert.match(box({}), /data-phsched="[^"]+" data-to="bluesky"[\s\S]*data-phpost="[^"]+" data-to="bluesky"/);
  assert.match(box({ bluesky: { state: "booked", at: "x" } }), /ph\.net\.booked[\s\S]*data-phunbook/);
  assert.match(box({ bluesky: { state: "out", at: "x", url: "https://bsky.app/p/1", seen: true } }), /ph\.net\.out\][\s\S]*href="https:\/\/bsky\.app\/p\/1"/);
  assert.match(box({ bluesky: { state: "out", at: "x", url: "", seen: false } }), /ph\.net\.unseen/);
  const maybe = box({ bluesky: { state: "failed", id: 7, maybe: true, why: "w" } });
  assert.match(maybe, /data-phout="7"/); assert.match(maybe, /data-again="7"/); assert.doesNotMatch(maybe, /data-phpost/, "look first");
  assert.match(box({ bluesky: { state: "failed", id: 7, maybe: false, why: "No room" } }), /No room|ph\.net\.failed[\s\S]*data-phpost/);
  assert.match(box({}, { status: "running" }), /disabled/);
  assert.match(js, /\["fb", "bsky"\]\.includes\(phTab\) \? "" : storyBtn/, "one Post now on a tab: that network's");
  assert.match(js, /if \(await askYes\(tr\("ph\.net\.ask"[^\n]*phPostNow/, "posting now asks first");
});

test("the page has every word of it in both languages", () => {
  const words = read("server/ui/js/01-i18n.js");
  for (const k of new Set([...js.matchAll(/"(ph\.(?:net|size)(?:\.[a-z]+)?)"/g)].map((m) => m[1]))) assert.equal(words.split(`"${k}":`).length, 3, k);
});

test("the AI tool books a set a person approved, and refuses one nobody has", async () => {
  const calls = [], set = (id, approved) => ({ id, styleEn: "Film", themeEn: "Food", slides: ["a", "b"], approved, posts: {} });
  const studio = createServer((req, res) => {
    let b = ""; req.on("data", (c) => { b += c; }).on("end", () => {
      calls.push([req.url, b && JSON.parse(b)]);
      const out = req.url === "/api/stills" ? { sets: [set(ID, { at: "2027-01-01" }), set("0101-090000-02-film-food", null), { ...set("0101-090000-03-poll-food", { at: "x" }), format: "poll" }] }
        : req.url === "/api/drafts" ? [{ slug: "story-cup", status: "approved" }] : req.url === "/api/config" ? { audienceTz: "Asia/Tokyo" } : { queued: true, at: JSON.parse(b || "{}").at, unbooked: 1 };
      res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(out));
    });
  });
  await new Promise((r) => studio.listen(0, "127.0.0.1", r));
  const child = spawn(process.execPath, [fileURLToPath(new URL("../server/mcp.mjs", import.meta.url))], { env: { ...process.env, STUDIO_PORT: String(studio.address().port), LAZYCOW_MCP_TOOLS: "all" }, stdio: ["pipe", "pipe", "ignore"] });
  const waits = new Map(); let n = 0;
  createInterface({ input: child.stdout }).on("line", (l) => { const m = JSON.parse(l); waits.get(m.id)?.(m.result); });
  const ask = (method, params) => new Promise((r) => { waits.set(++n, r); child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n"); });
  const tool = (args) => ask("tools/call", { name: "book_photo_set", arguments: args });
  try {
    await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    const no = await tool({ id: "0101-090000-02-film-food", network: "facebook" });
    assert.equal(no.isError, true); assert.match(no.content[0].text, /nobody has approved/);
    assert.equal((await tool({ id: "0101-090000-03-poll-food", network: "facebook" })).isError, true, "a Story is no feed post");
    assert.ok(!calls.some(([u]) => u === "/api/stills/schedule"));
    assert.ok(!(await tool({ id: ID, network: "bluesky", at: "2099-01-20T12:15" })).isError);
    assert.deepEqual(calls.find(([u]) => u === "/api/stills/schedule")[1], { id: ID, network: "bluesky", at: "2099-01-20T12:15+09:00" });
    const reel = (args) => ask("tools/call", { name: "publish_reel", arguments: { slug: "cup", ...args } });
    await reel({ network: "instagram-story", three: true });
    assert.equal(calls.find(([u]) => u === "/api/publish")[1].three, true, "a reel's Story in three parts (BL-051)");
    assert.equal((await reel({ network: "bluesky", three: true })).isError, true);
    assert.equal(calls.filter(([u]) => u === "/api/publish").length, 1);
    assert.match((await tool({})).content[0].text, /approved[\s\S]*not approved yet/);
    assert.match((await tool({ id: ID, network: "bluesky", take_back: true })).content[0].text, /taken back/);
  } finally { child.kill(); studio.close(); }
});

test("All slides: one press makes the other size and downloads it", async (t) => {
  if (!browser) return t.skip(why);
  const set = { id: ID, styleEn: "Film", styleJa: "フィルム", themeEn: "Food", themeJa: "ごはん", panels: 2, slides: ["slide-01.jpg", "slide-02.jpg"], story: "story.jpg", created: "2027-01-01T09:00", alt: [], captions: {}, posts: {} };
  const { ctx, page, errors } = await open({ stubs: { ...returning(), "/api/stills": { sets: [set], looks: [], templates: null } }, full: true }), asked = [];
  await ctx.route("**/api/stills/export", (r) => { asked.push(r.request().postDataJSON()); return r.fulfill({ json: { files: ["xiaohongshu-01.jpg", "xiaohongshu-02.jpg"], zip: "xiaohongshu.zip", missing: 0, small: 0 } }); });
  await ctx.route("**/api/stills/file**", (r) => r.fulfill({ contentType: "application/octet-stream", body: "x" }));
  await page.goto(`${base}/#/photos`); await quiet(page);
  await page.locator('[data-phtab="all"]').click();
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), page.locator('[data-phsize="xiaohongshu"]').click()]);
  assert.equal(file.suggestedFilename(), `${ID}-xiaohongshu.zip`);
  assert.deepEqual(asked, [{ id: ID, size: "xiaohongshu" }]);
  assert.deepEqual(errors, []);
  await ctx.close();
});
