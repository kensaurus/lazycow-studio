/**
 * FILE: test/console-names.test.mjs
 * PURPOSE: What a line of work is called (a title and a network, never a code name), and what a plan made by hand says about the usual rules.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const ui = (f) => readFileSync(new URL(`../server/ui/js/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const take = (src, name) => { const a = src.indexOf(`function ${name}(`); assert.ok(a >= 0, name); return src.slice(a, src.indexOf("\n}", a) + 2); };

test("All work names a video by its title and its network", () => {
  const src = ui("02-nav-tools.js"), titles = { "q-red-door": "The red door #Shorts", "a-youtube": "A day out" };
  const name = new Function("tr", "reelName", "NETS", "NET_NAME", "wsLabel", `${take(src, "boardName")}${take(src, "jobVideo")}return boardName;`)(
    (k, v) => (v?.s ? `${k}: ${v.s}` : k), (s) => titles[s] || s, [{ id: "youtube" }, { id: "instagram-story" }, { id: "photo-story" }], { youtube: "YouTube", "instagram-story": "Instagram Stories", "photo-story": "Stories" }, (x) => x);
  const say = (slug, kind = "post") => name({ slug, kind });
  assert.equal(say("q-red-door"), "The red door");
  assert.equal(say("q-red-door-youtube"), "The red door · YouTube");
  assert.equal(say("post-q-red-door-instagram-story"), "The red door · Instagram Stories");
  assert.equal(say("ready-q-red-door"), "job.ready: The red door");
  assert.equal(say("a-youtube"), "A day out", "a video whose own id ends like a network");
  assert.equal(say("helper-youtube", "helper"), "YouTube");
  assert.equal(say("q-gone-now-youtube"), "q gone now · YouTube");
  assert.equal(say("make-m1x2", "make"), "job.make", "a round of new reels has words of its own");
  assert.equal(say("ai-score-all", "ai"), "bd.scoreall");
});

test("the next step has words for every state, also when one video is ready", () => {
  const src = ui("57-places.js"), words = new Set([...src.matchAll(/"(ct\.go\.[a-z0-9]+)":/g)].map((m) => m[1]));
  for (const what of ["add", "make", "review", "book", "wait", "learn"]) for (const n of [0, 1, 2]) {
    const said = new Function("overview", "readyToPost", "ctPlace", "nextUp", "ctAdd", "tr", "ctKey", `${take(src, "ctNext")}${take(src, "ctNextKey")}return ctNextKey;`)(
      { reels: Array(n).fill({}), library: {} }, () => true, () => ({ n }), () => what, () => "#/home", (k) => k, (_h, _i, w) => w)(what);
    assert.ok(words.has(said), `${what} with ${n}: ${said}`);
  }
});

test("a plan by hand counts what goes past the weekly limit, the same story and the season", () => {
  const past = new Function(`${take(ui("07-posting.js"), "planPast")}return planPast;`)(), rule = { cap: 2, rest: 3, off: (s, d) => s === "summer" && d < "2027-05-01" };
  const x = (day, theme, season = null, net = "a") => ({ net, day, theme, season });
  // 4 January 2027 is a Monday.
  assert.deepEqual(past([x("2027-01-04", "t1"), x("2027-01-10", "t2")], [], rule), { week: 0, story: 0, season: 0 });
  assert.deepEqual(past([x("2027-01-10", "t3"), x("2027-01-11", "t4")], [x("2027-01-04", "t1"), x("2027-01-06", "t2")], rule), { week: 1, story: 0, season: 0 }, "Sunday is the same week, Monday a new one");
  assert.deepEqual(past([x("2027-01-04", "t1"), x("2027-01-06", "t1"), x("2027-01-06", "t1", null, "b")], [], rule), { week: 0, story: 1, season: 0 }, "each network by itself");
  assert.deepEqual(past([x("2027-01-04", "t1", "summer")], [], rule), { week: 0, story: 0, season: 1 });
});
