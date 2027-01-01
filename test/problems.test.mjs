// The Problems list (server/problems.mjs): what went wrong stays shown until its cause is gone. The three cases are the
// ones the studio never showed on 13 Nov.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { backupDue, backupsDue, bookedUnapproved, findProblems, postJobProblem, createStore, setZone, supersededHelperRuns } = await import("../server/problems.mjs");
const NOW = Date.parse("2026-11-13T09:00:00+08:00");

test("a backup is due once a day, sooner after a failure, and never when it is turned off", () => {
  const ago = (h) => new Date(NOW - h * 3600e3).toISOString();
  assert.equal(backupDue({}, {}, NOW), true, "never made");
  assert.equal(backupDue({}, { ok: true, at: ago(23) }, NOW), false);
  assert.equal(backupDue({}, { ok: true, at: ago(24) }, NOW), true);
  assert.equal(backupDue({}, { ok: false, at: ago(5) }, NOW), false);
  assert.equal(backupDue({}, { ok: false, at: ago(6) }, NOW), true);
  assert.equal(backupDue({}, { ok: true, at: ago(-48) }, NOW), true, "a date in the future must not stop backups for good");
  assert.equal(backupDue({ on: false }, {}, NOW), false);
  // Every project on its own clock, not only the open one; one with nothing in it, and an id that is not one, are left out.
  const files = { "/a/backup-last.json": { ok: true, at: ago(30) }, "/b/backup-last.json": { ok: true, at: ago(2) }, "/c/backup.json": { on: false } };
  const all = [{ id: "main", dir: "/a" }, { id: "cafe", dir: "/b" }, { id: "inn", dir: "/c" }, { id: "new", dir: "/d" }, { id: "empty", dir: "/e" }, { id: "../x", dir: "/a" }];
  assert.deepEqual(backupsDue(all, (dir, name) => files[`${dir}/${name}`] || {}, (dir) => dir !== "/e", NOW).map((p) => p.id), ["main", "new"]);
});

test("a backup that failed is a problem until one works or backups are off", () => {
  const failed = { ok: false, error: "The backup folder E:/usb is not there. Is its disk connected?" };
  const [p] = findProblems({ backup: failed, now: NOW });
  assert.equal(p.id, "backup");
  assert.match(p.detail, /Is its disk connected/);
  assert.ok(p.ja.title && p.ja.detail && p.ja.fix);
  for (const fine of [null, {}, { ok: true }, { ...failed, on: false }]) assert.deepEqual(findProblems({ backup: fine, now: NOW }), []);
});

test("a booked reel that is not approved is red and cannot be dismissed (focus-1107)", () => {
  const posts = [
    { id: 130, slug: "focus-1107", network: "line-oa", status: "scheduled", at: "2026-12-05T10:00+09:00" },
    { id: 131, slug: "ok-1", network: "x", status: "scheduled", at: "2026-12-05T19:00+09:00" },
    { id: 132, slug: "vlog-3", network: "youtube", status: "scheduled", at: "2026-12-05T19:00+09:00" },
    { id: 133, slug: "old-1", network: "x", status: "scheduled", at: "2026-11-01T19:00+09:00" },
  ];
  const reviews = [{ slug: "story-focus-1107", status: "rendered" }, { slug: "story-ok-1", status: "approved" }, { slug: "story-old-1", status: "rendered" }];
  const found = findProblems({ posts, reviews, now: NOW });
  assert.deepEqual(found.map((f) => f.id), ["unapproved:focus-1107"], "approved, long-video and past bookings are fine");
  assert.equal(found[0].level, "red");
  assert.equal(found[0].dismissable, false);
  assert.match(found[0].detail, /LINE/);  // its name, as every page says it
  assert.equal(found[0].fix.href, "#/reel/focus-1107");
});

test("booked but not approved: how long there is, what waits, what goes out with the old video, and what is late", () => {
  const DAY = 86400e3, at = (days) => new Date(NOW + days * DAY).toISOString(), reviews = [{ slug: "story-a", status: "rendered" }, { slug: "story-b", status: "rejected" }];
  const posts = [{ id: 1, slug: "a", network: "facebook", status: "queued", at: at(5) }, { id: 2, slug: "a", network: "youtube", status: "scheduled", at: at(3.2) }, { id: 3, slug: "b", network: "facebook", status: "queued", at: at(-2) },
    { id: 4, slug: "c", network: "facebook", status: "queued", at: at(-20) }, { id: 5, slug: "all", network: "all", status: "planned", at: at(1) }];
  assert.deepEqual(bookedUnapproved(posts, reviews, NOW).map((x) => [x.slug, x.status, x.days, x.late, x.posts.map((p) => p.what)]), [["b", "rejected", 0, true, ["waits"]], ["a", "rendered", 3, false, ["old", "waits"]]]);
  const found = findProblems({ posts, reviews, now: NOW }), a = found.find((f) => f.id === "unapproved:a"), b = found.find((f) => f.id === "unapproved:b");
  assert.match(a.detail, /in 3 days/); assert.match(a.detail, /YouTube: goes out with the video it was booked with/); assert.match(a.detail, /Facebook: waits until you approve it/);
  assert.match(a.ja.detail, /あと3日/); assert.match(a.ja.detail, /YouTubeは、予約したときの動画のまま公開されます/);
  assert.match(b.detail, /late/, "its time has passed and it still waits: it was on no list");
});

test("a post that did not go out in the last two weeks is red; older ones are not shown", () => {
  const posts = [
    { id: 1, slug: "a", network: "bluesky", status: "missed", at: "2026-11-11T19:00+09:00" },
    { id: 2, slug: "b", network: "x", status: "failed", at: "2026-10-01T19:00+09:00" },
  ];
  const found = findProblems({ posts, now: NOW });
  assert.deepEqual(found.map((f) => f.id), ["missed:1"]);
  assert.equal(found[0].dismissable, true, "the past can be let go");
});

test("long videos that repeat days or vary a lot in length are amber (the 13 Kenya parts)", () => {
  const parts = [
    { n: 1, days: ["2015-09-13", "2015-09-14", "2015-09-15"], built: { seconds: 190 } },
    { n: 2, days: ["2015-09-13", "2015-09-14"], built: { seconds: 713 } },
    { n: 3, days: ["2015-09-16"], built: { seconds: 622 } },
  ];
  const [f] = findProblems({ parts, now: NOW });
  assert.equal(f.id, "vlog-shape"); assert.equal(f.level, "amber");
  assert.match(f.detail, /parts 1 and 2 show some of the same days/i);
  assert.match(f.detail, /3:10 to 11:53/);
  const series = [1, 2, 3, 4].map((n) => ({ n, days: [`2015-09-1${n}`], built: { seconds: 590 + n * 5 } }));
  assert.deepEqual(findProblems({ parts: series, now: NOW }), [], "a real series: nothing to say");
});

test("the store keeps a problem until its cause is gone, and honours dismissals", () => {
  const file = join(mkdtempSync(join(tmpdir(), "problems-")), "problems.json");
  let t = NOW;
  const store = createStore(file, { now: () => t });
  const red = { id: "unapproved:x", level: "red", title: "x", detail: "d", fix: { label: "f", href: "#/" }, dismissable: false };
  const amber = { id: "vlog-shape", level: "amber", title: "v", detail: "d", fix: { label: "f", href: "#/videos" }, dismissable: true };
  assert.equal(store.checked([red, amber]), true);
  assert.equal(store.dismiss("unapproved:x"), false, "a red problem about the future cannot be dismissed");
  assert.equal(store.dismiss("vlog-shape"), true);
  assert.equal(store.dismiss("nope"), "missing");
  assert.deepEqual(store.open().map((i) => i.id), ["unapproved:x"]);
  store.record({ id: "switch", level: "info", title: "Switched", detail: "d", fix: { label: "f", href: "#/" } }, 1);
  assert.equal(createStore(file, { now: () => t }).open().length, 2, "kept on disk");
  store.checked([]);
  assert.deepEqual(store.open().map((i) => i.id), ["switch"], "the cause is gone: the checked problems go; the event stays");
  t += 2 * 86400e3;
  assert.deepEqual(store.open(), [], "an event expires");
});

test("a post booked but not seen live is red, with a link to look on the network (carstay-1108, Google Maps, 13 Nov)", () => {
  const posts = [{ id: 7, slug: "carstay-1108", network: "gbp", status: "missing", at: "2026-11-13T12:00+09:00", note: "not seen 6 h after its time" }];
  const [p] = findProblems({ posts, now: NOW + 10 * 3600e3 });
  assert.equal(p.id, "missed:7");
  assert.match(p.title, /carstay-1108 may not be live on Google Maps/);
  assert.match(p.detail, /Mark posted/);
  assert.equal(p.also.href, "https://business.google.com/locations");
});

test("a sign-in that ends before booked posts is amber two weeks ahead and red from 3 days before; never dismissable", () => {
  const connections = { bluesky: { connected: true, until: "2026-11-22T23:35+00:00" }, facebook: { connected: true } };
  const posts = [
    { id: 1, slug: "a", network: "bluesky", status: "queued", at: "2026-11-20T19:00+09:00" },
    { id: 2, slug: "b", network: "bluesky", status: "queued", at: "2026-11-25T19:00+09:00" },
    { id: 3, slug: "c", network: "bluesky", status: "queued", at: "2026-12-12T19:00+09:00" },
  ];
  const reviews = [{ slug: "story-a", status: "approved" }, { slug: "story-b", status: "approved" }, { slug: "story-c", status: "approved" }];
  const [p] = findProblems({ posts, reviews, connections, now: NOW });
  assert.equal(p.id, "signin:bluesky");
  assert.equal(p.level, "amber", "10 days ahead it will become a problem: amber, not red (owner, 17 Nov)");
  assert.equal(p.dismissable, false, "about the future: fixed, never dismissed");
  assert.match(p.title, /Bluesky signs out in 10 days/);
  assert.match(p.detail, /2 booked posts after that will not go out/);
  assert.match(p.detail, /App password/);
  assert.equal(p.fix.href, "#/accounts");
  assert.deepEqual(findProblems({ posts: posts.slice(0, 1), reviews, connections, now: NOW }), [], "nothing after the end, 10 days left: quiet");
  const late = findProblems({ posts: [], connections, now: Date.parse("2026-11-21T00:00:00Z") });
  assert.equal(late[0]?.level, "amber", "2 days left with nothing booked after: a heads-up");
  const near = findProblems({ posts, reviews, connections, now: Date.parse("2026-11-20T00:00:00Z") }).find((f) => f.id === "signin:bluesky");
  assert.equal(near?.level, "red", "3 days left with posts booked after it: red");
  assert.equal(near?.dismissable, false);
  const out = findProblems({ posts: [], connections, now: Date.parse("2026-11-22T12:00:00Z") });
  assert.equal(out[0]?.level, "red", "under a day left: red");
});

test("a network whose measured posts reached nobody is amber, with where to look (TikTok and Facebook, 0 views)", () => {
  const perf = { networks: { tiktok: { name: "TikTok", metric: "views", median: 0, posts: 2 }, youtube: { median: 16.5, posts: 2 },
    facebook: { metric: "views", median: 0, posts: 1 } } };
  const found = findProblems({ perf, now: NOW });
  assert.deepEqual(found.map((f) => f.id), ["reach:tiktok"], "one measured post is not a pattern");
  assert.equal(found[0].also.href, "https://www.tiktok.com/tiktokstudio");
});

test("a network with a 0 median but one post that was seen is not 'reaching nobody' (Facebook, 17 Nov)", () => {
  const perf = { networks: { facebook: { metric: "views", median: 0, posts: 7, silent: false },
    bluesky: { metric: "engagements", median: 0, posts: 6, silent: true } } };
  assert.deepEqual(findProblems({ perf, now: NOW }).map((f) => f.id), ["reach:bluesky"]);
});

test("every problem a check finds says itself in Japanese too: title, detail and the fix's label", () => {
  const posts = [
    { id: 1, slug: "a", network: "bluesky", status: "missing", at: "2026-11-11T19:00+09:00" },
    { id: 2, slug: "b", network: "x", status: "scheduled", at: "2026-12-05T19:00+09:00" },
    { id: 3, slug: "c", network: "bluesky", status: "scheduled", at: "2026-12-05T19:00+09:00" },
  ];
  const parts = [{ n: 1, days: ["2015-04-02"], built: { seconds: 190 } }, { n: 2, days: ["2015-04-02"], built: { seconds: 600 } }];
  const connections = { bluesky: { connected: true, until: "2026-11-20T09:00+09:00" } };
  const perf = { networks: { tiktok: { posts: 3, median: 0, metric: "views" } } };
  const found = findProblems({ posts, reviews: [], parts, connections, perf, now: NOW });
  assert.deepEqual(found.map((f) => f.id.split(":")[0]).sort(), ["missed", "reach", "signin", "unapproved", "unapproved", "vlog-shape"]);
  for (const f of found) {
    assert.ok(f.ja?.title && f.ja?.detail && f.ja?.fix, `${f.id}: Japanese title, detail and fix`);
    assert.match(f.ja.title + f.ja.detail, /[぀-ヿ一-鿿]/, `${f.id}: written in Japanese`);
    if (f.also) assert.ok(f.ja.also, `${f.id}: the second link too`);
  }
  assert.match(found.find((f) => f.id === "signin:bluesky").ja.title, /あと7日/);
});

test("a job's failure is cleared when the same job later finishes fine; a check's problem is not an event to clear", () => {
  const store = createStore(join(mkdtempSync(join(tmpdir(), "prob-")), "p.json"), { now: () => NOW });
  store.record({ id: "job:helper-perf", level: "red", title: "Reading view numbers did not finish", detail: "timeout" });
  store.checked([{ id: "signin:bluesky", level: "amber", title: "x", detail: "y" }]);
  assert.equal(store.clear("job:helper-perf"), true);
  assert.deepEqual(store.open().map((x) => x.id), ["signin:bluesky"]);
  assert.equal(store.clear("signin:bluesky"), false, "a check clears itself when its cause is gone");
  assert.equal(store.clear("job:none"), false);
});

test("an AI service out of credit: amber with the jobs that switched, red for blocks with no backup, Try again and Top up (owner, 18 Nov)", () => {
  const health = {
    providers: [{ id: "fal", name: "fal.ai" }, { id: "runway", name: "Runway" }],
    problems: [{ provider: "fal", name: "fal.ai", kind: "out_of_credit", until: Date.parse("2026-11-18T20:02:00+09:00") / 1000, level: "amber",
      caps: ["img2video", "music"], noBackup: [], backups: ["runway"], switched: [{ provider: "runway", name: "Runway", n: 3 }],
      billing: "https://fal.ai/dashboard/billing" }],
  };
  const [p] = findProblems({ aiHealth: health, now: NOW });
  assert.equal(p.id, "ai:fal");
  assert.equal(p.level, "amber");
  assert.equal(p.title, "fal.ai is out of credit, so 3 jobs used Runway instead");
  assert.deepEqual(p.fix.action, { ai: "retry", provider: "fal" });
  assert.equal(p.fix.label, "Try fal.ai again");
  assert.deepEqual(p.also, { label: "Top up", href: "https://fal.ai/dashboard/billing" });
  assert.equal(p.dismissable, false, "it is fixed by a top-up or Try again, not dismissed");
  assert.match(p.ja.title, /代わりに3件をRunwayで作りました/);
  const red = { ...health, problems: [{ ...health.problems[0], level: "red", noBackup: ["music", "voice"], switched: [] }] };
  const [r] = findProblems({ aiHealth: red, now: NOW });
  assert.equal(r.level, "red");
  assert.equal(r.title, "fal.ai is out of credit and no other service is set up for Music, Voice-over");
  assert.match(r.detail, /Voice-over switches only when you turn it on/);
  assert.deepEqual(findProblems({ aiHealth: null, now: NOW }), [], "no health read: nothing to say");
});

test("a missed post booked again on the same network is not red while the new booking stands (focus-1108-3, row 343, 24 Nov)", () => {
  const posts = [
    { id: 52, slug: "focus-1108-3", network: "bluesky", status: "missed", at: "2026-11-11T19:00+09:00" },
    { id: 343, slug: "focus-1108-3", network: "bluesky", status: "queued", at: "2026-11-20T19:00+09:00" },
    { id: 60, slug: "b", network: "bluesky", status: "failed", at: "2026-11-11T19:00+09:00" },
    { id: 61, slug: "b", network: "x", status: "queued", at: "2026-11-20T19:00+09:00" },       // another network: no help
    { id: 70, slug: "c", network: "bluesky", status: "failed", at: "2026-11-12T19:00+09:00" },
    { id: 71, slug: "c", network: "bluesky", status: "failed", at: "2026-11-12T21:00+09:00" },  // booked again, failed again
    { id: 80, slug: "d", network: "bluesky", status: "failed", at: "2026-11-12T19:00+09:00" },
    { id: 81, slug: "d", network: "bluesky", status: "posted", at: "2026-11-12T20:00+09:00" },  // went out the second time
  ];
  const found = findProblems({ posts, reviews: [{ slug: "focus-1108-3", status: "approved" }, { slug: "b", status: "approved" }], now: NOW });
  assert.deepEqual(found.map((f) => f.id).sort(), ["missed:60", "missed:70", "missed:71"]);
});

test("a booked photo-post Story is not a reel: never 'booked but not approved' (photo sets, 24 Nov)", () => {
  const posts = [
    { id: 400, slug: "1121-130614-07-aura-food", network: "photo-story", status: "queued", at: "2026-11-25T12:15+09:00" },
    { id: 401, slug: "focus-1107", network: "instagram-story", status: "queued", at: "2026-11-25T12:15+09:00" },
  ];
  assert.deepEqual(findProblems({ posts, reviews: [], now: NOW }).map((f) => f.id), ["unapproved:focus-1107"]);
});

test("a photo post on Facebook or Bluesky is no reel either; one that may be out says where to look, and a dead sign-in counts it", () => {
  const at = new Date(NOW + 3 * 86400e3).toISOString(), slug = "0101-090000-01-pano-views";
  const posts = [{ id: 1, slug, network: "photo-facebook", status: "queued", at }, { id: 2, slug, network: "photo-bluesky", status: "queued", at }];
  assert.deepEqual(findProblems({ posts, reviews: [], now: NOW }), []);
  const maybe = findProblems({ posts: [{ ...posts[1], status: "failed", at: new Date(NOW - 3600e3).toISOString(), note: "maybe out: It did not say." }], now: NOW }).find((x) => x.id === "missed:2");
  assert.match(maybe.detail, /Mark posted" on Photo posts/); assert.equal(maybe.fix.href, `#/reel/${slug}`); assert.match(maybe.also.href, /bsky\.app/);
  for (const n of ["facebook", "bluesky"]) {
    const dead = findProblems({ posts, readErrors: { [n]: { error: `${n} 401: token expired`, code: "auth" } }, now: NOW }).find((x) => x.detail.includes("sign-in stopped"));
    assert.match(JSON.stringify(dead), /\b1 booked post waiting/, n);
  }
});

test("YouTube's dead sign-in (invalid_grant) is red with the Testing-mode cause; booked Shorts on YouTube still publish (24 Nov)", () => {
  const readErrors = { youtube: { error: "YouTube: Google 400: invalid_grant Token has been expired or revoked.", code: "auth", at: "2026-11-13T08:10:42+08:00" },
    bluesky: { error: "Bluesky 502: getPosts failed", code: "bluesky", at: "2026-11-13T08:10:42+08:00" } };  // not a sign-in: no problem
  const posts = [
    { id: 1, slug: "a", network: "youtube", status: "scheduled", at: "2026-11-20T19:00+09:00" },
    { id: 2, slug: "b", network: "youtube", status: "queued", at: "2026-11-21T19:00+09:00" },
    { id: 3, slug: "c", network: "youtube", status: "queued", at: "2026-11-22T19:00+09:00" },
  ];
  const reviews = ["a", "b", "c"].map((slug) => ({ slug, status: "approved" }));
  const found = findProblems({ posts, reviews, readErrors, now: NOW });
  assert.deepEqual(found.map((f) => f.id), ["signin:youtube"]);
  const [p] = found;
  assert.equal(p.level, "red");
  assert.equal(p.dismissable, false);
  assert.equal(p.title, "YouTube is signed out: nothing new uploads and no numbers are read");
  assert.match(p.detail, /1 Short already booked on YouTube itself still publishes/);
  assert.match(p.detail, /2 booked Shorts waiting to upload will not/);
  assert.match(p.detail, /Testing mode.*7 days.*Publish app/);
  assert.equal(p.fix.href, "#/accounts");
  assert.match(p.also.href, /console\.cloud\.google\.com/);
  assert.ok(p.ja.title && p.ja.detail.includes("7日") && p.ja.fix && p.ja.also);
});

test("a Facebook sign-in that stopped working is one red problem, covering Instagram Stories; a never-connected network is not", () => {
  const connections = {
    facebook: { connected: false, account: "Cafe Kumo", error: "the token expired" },
    "instagram-story": { connected: false, account: "@cafe.kumo", error: "the stored Facebook token expired" },
    bluesky: { connected: false, account: null, error: null },
  };
  const found = findProblems({ connections, posts: [{ id: 9, slug: "a", network: "instagram-story", status: "queued", at: "2026-11-20T12:00+09:00" }],
    reviews: [{ slug: "a", status: "approved" }], now: NOW });
  assert.deepEqual(found.map((f) => f.id), ["signin:facebook"]);
  assert.match(found[0].detail, /1 booked post waiting to go out will not/);
  assert.match(found[0].detail, /Instagram Stories use the same sign-in/);
  assert.equal(found[0].title, "Facebook is signed out: nothing new goes out and no numbers are read");
});

test("readErrors reads the collector's files, and drops an error older than the token or after a later channel read worked", async () => {
  const { readErrors } = await import("../server/problems.mjs");
  const { writeFileSync, mkdirSync, utimesSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "readerr-"));
  mkdirSync(join(dir, "perf")); mkdirSync(join(dir, "secrets"));
  const grant = "YouTube: Google 400: invalid_grant Token has been expired or revoked.";
  const state = (p) => writeFileSync(join(dir, "perf", "state.json"), JSON.stringify({ problems: p }));
  const chan = (at, channels) => writeFileSync(join(dir, "perf", "channel.json"), JSON.stringify({ at, channels }));
  const token = (f, at) => { writeFileSync(join(dir, "secrets", f), "x"); utimesSync(join(dir, "secrets", f), new Date(at), new Date(at)); };
  token("youtube_token.bin", "2026-11-10T00:00:00Z");
  state({ youtube: { error: grant, code: "auth", at: "2026-11-24T04:10:42Z" } });
  chan("2026-11-24T03:10:47Z", [{ account: "main", error: grant }]);
  assert.equal(readErrors(dir).youtube.code, "auth");
  chan("2026-11-24T05:00:00Z", [{ account: "main", channel: "Cafe Kumo", items: [] }]);  // a later channel read worked
  assert.equal(readErrors(dir).youtube, undefined);
  chan("2026-11-24T05:00:00Z", [{ account: "main", error: grant }]);                   // only the channel read knows
  state({});
  assert.equal(readErrors(dir).youtube.code, "auth");
  token("youtube_token.bin", "2026-11-24T06:00:00Z");                                   // connected again since
  assert.equal(readErrors(dir).youtube, undefined);
  state({ facebook: { error: "Facebook is not connected", code: "auth", at: "2026-11-24T04:10:42Z" } });  // no token file: disconnected on purpose
  chan("2026-11-24T05:00:00Z", []);
  assert.deepEqual(readErrors(dir), {});
  assert.deepEqual(readErrors(join(dir, "nothing-here")), {});
});

test("the Google account kept for Maps and Search Console: its ended sign-in is said, until it signs in again (25 Dec)", async () => {
  const { readErrors } = await import("../server/problems.mjs");
  const { writeFileSync, mkdirSync, utimesSync, rmSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "gtools-"));
  mkdirSync(join(dir, "perf")); mkdirSync(join(dir, "secrets"));
  const bin = join(dir, "secrets", "youtube_token-a2.bin"), token = (at) => { writeFileSync(bin, "x"); utimesSync(bin, new Date(at), new Date(at)); };
  const note = (tools) => writeFileSync(join(dir, "perf", "google-signin.json"), JSON.stringify({ a2: { error: "Google 400: invalid_grant", code: "auth", at: "2026-12-25T06:00:00+00:00", account: "a2", tools } }));
  token("2026-12-01T00:00:00Z"); note(["search", "gbp"]);
  const found = findProblems({ readErrors: readErrors(dir), now: Date.parse("2026-12-25T07:00:00Z") });
  assert.deepEqual(found.map((f) => [f.id, f.level]), [["signin:google-tools", "amber"]]);
  assert.match(found[0].title, /Maps reviews/); assert.match(found[0].detail, /Posts still go out/); assert.doesNotMatch(found[0].detail, /YouTube/);
  assert.equal(found[0].fix.href, "/api/youtube/connect?extra=search,gbp"); assert.ok(found[0].ja.title && found[0].ja.detail && found[0].ja.fix);
  note(["search"]);
  assert.match(findProblems({ readErrors: readErrors(dir), now: NOW })[0].title, /Search Console is not read/);
  note([]); assert.deepEqual(readErrors(dir), {}, "a channel's own sign-in is judged by its numbers read");
  note(["gbp"]); token("2026-12-25T06:30:00Z"); assert.deepEqual(readErrors(dir), {}, "signed in again");
  token("2026-12-01T00:00:00Z"); rmSync(bin); assert.deepEqual(readErrors(dir), {}, "disconnected on purpose");
});

// Track C (24 Nov): one rule for "not being seen" (perf.reach stalled, the account in use now), numbers jobs in their
// own group, and a look-only studio that never rewrites the running studio's list.
test("reach problems follow the planner's stalled rule and say booking is paused", async () => {
  const { reachProblems } = await import("../server/problems.mjs");
  const reach = { networks: [
    { network: "tiktok", stalled: true, measured: 4, oldestH: 96, hasViews: true, accountSince: "2026-11-24T19:00+09:00" },
    { network: "facebook", stalled: false, verdict: "none", measured: 2, hasViews: true },  // too few to call
    { network: "bluesky", stalled: true, measured: 3, oldestH: 50, hasViews: false },
  ] };
  const found = findProblems({ reach, perf: { networks: { facebook: { metric: "views", median: 0, posts: 7, silent: true } } }, now: NOW });
  assert.deepEqual(found.map((f) => f.id), ["reach:bluesky", "reach:tiktok"], "with reach, the summary's 'silent' is not asked");
  const tk = found.find((f) => f.id === "reach:tiktok");
  assert.equal(tk.level, "amber"); assert.equal(tk.group, "numbers");
  assert.match(tk.title, /paused/); assert.match(tk.detail, /on the account in use since/); assert.match(tk.detail, /Plan posts books no new TikTok posts/);
  assert.match(tk.ja.title, /予約を止めています/);
  assert.match(found.find((f) => f.id === "reach:bluesky").detail, /likes, reposts or replies/);
  const notPaused = reachProblems(reach, { paused: false });
  assert.ok(notPaused.every((p) => !/paused/.test(p.title) && !/Plan posts books/.test(p.detail)), "skipStalled off: no claim the planner skips it");
  // a new account with only old posts (perf.reach: out 0, history 13) is not stalled: nothing to say
  assert.deepEqual(findProblems({ reach: { networks: [{ network: "tiktok", stalled: false, measured: 0, history: 13 }] }, now: NOW }), []);
});

test("a numbers read that stopped is amber, in Numbers, with the log and the Chrome link as its fix", async () => {
  const { isNumbersJob, numbersJobProblem } = await import("../server/problems.mjs");
  assert.ok(isNumbersJob("helper-perf") && isNumbersJob("perf") && isNumbersJob("perf-collect"));
  assert.ok(!isNumbersJob("perfect-1109") && !isNumbersJob("aerial-1108") && !isNumbersJob("helper-x-tiktok"));
  const p = numbersJobProblem("helper-perf", { detail: "Read 0 of 6 posts in your Chrome." });
  assert.equal(p.id, "job:helper-perf"); assert.equal(p.level, "amber"); assert.equal(p.group, "numbers");
  assert.equal(p.fix.href, "#/log/activity"); assert.equal(p.also.href, "#/accounts");
  assert.match(p.detail, /^Read 0 of 6 posts in your Chrome\. Nothing you made or booked is affected/);
  assert.doesNotMatch(p.detail + p.fix.label, /render/i, "never the render fix");
  assert.ok(p.ja.title && p.ja.fix && p.ja.also);
  const { signedOutProblem, missedNoteJa } = await import("../server/problems.mjs"), { notFoundWords } = await import("../server/helper.mjs");
  const out = signedOutProblem("line-oa", "LINE");
  assert.equal(out.title, "Your Chrome is signed out of LINE"); assert.deepEqual(out.fix, { label: "Sign in", href: "#/accounts" }); assert.match(out.ja.title, /LINE/);
  assert.notEqual(out.id, p.id, "a finished read of another network leaves it"); assert.ok(isNumbersJob(out.id.slice(4)));
  const none = notFoundWords("LinkedIn", ["2026-12-20", "2026-12-06"], "2026-12-13T19:00+09:00");
  assert.equal(none, "LinkedIn: the post was not found on its page: nothing of 2026-12-13, only of 2026-12-20, 2026-12-06.");
  assert.equal(missedNoteJa(`not found 12/27 08:05: ${none}`), "12/27 08:05に確認：ページに見つかりません。2026-12-13の投稿はなく、あるのは2026-12-20, 2026-12-06.");
});

test("a store with saveTo starts from the shared list and never writes it", async () => {
  const { readFileSync, writeFileSync, existsSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "probsave-"));
  const shared = join(dir, "problems.json"), own = join(dir, "tmp", "problems-4323.json");
  writeFileSync(shared, JSON.stringify({ items: { "job:x": { id: "job:x", level: "red", title: "t", source: "event", dismissable: true } } }));
  const before = readFileSync(shared, "utf8");
  const s = createStore(shared, { saveTo: own, now: () => NOW });
  assert.deepEqual(s.open().map((i) => i.id), ["job:x"], "starts from the running studio's list");
  s.checked([{ id: "reach:tiktok", level: "amber", title: "r", detail: "d" }]);
  s.dismiss("job:x");
  assert.equal(readFileSync(shared, "utf8"), before, "the shared file is untouched");
  assert.ok(existsSync(own));
  assert.deepEqual(JSON.parse(readFileSync(own, "utf8")).items["reach:tiktok"].id, "reach:tiktok");
});

// 27 Nov: Facebook's reel of 10 Nov had 102 plays, so it was never "stalled", while every reel from 18 Nov on read 0
// plays; the Meta app was still in Development mode. Lazycow now says both.
test("a network that went quiet is named, with the Meta app as the first thing to check, and is not paused", async () => {
  const { reachProblems } = await import("../server/problems.mjs");
  const reach = { networks: [{ network: "facebook", stalled: false, quiet: { posts: 4, since: "2026-11-18T19:00+09:00" }, hasViews: true },
    { network: "x", stalled: false, quiet: { posts: 2, since: "2026-11-25T12:00+09:00" }, hasViews: true }] };
  const found = reachProblems(reach);
  assert.deepEqual(found.map((p) => p.id), ["quiet:facebook"], "two posts are too few to call");
  const fb = found[0];
  assert.match(fb.title, /stopped showing/); assert.match(fb.detail, /last 4 Facebook posts/); assert.match(fb.detail, /Mode: Live/);
  assert.doesNotMatch(fb.title + fb.detail, /paused|Plan posts books/);
  assert.equal(fb.fix.href, "https://developers.facebook.com/apps/");
  assert.match(fb.ja.title, /表示しなくなりました/); assert.match(fb.ja.detail, /開発モード/);
});

test("a Meta app still in development is a problem with a Publish link; unknown or not connected says nothing", () => {
  const conn = (appMode, connected = true) => ({ facebook: { connected, account: "Cafe Kumo", error: null, appMode } });
  const dev = { app: "1234567890123456", name: "Cafe Kumo app", mode: "development", publish: "https://developers.facebook.com/apps/1234567890123456/go_live/" };
  const p = findProblems({ connections: conn(dev), now: NOW }).find((x) => x.id === "fbapp:development");
  assert.ok(p); assert.equal(p.level, "amber"); assert.equal(p.fix.href, dev.publish);
  assert.match(p.detail, /Cafe Kumo app/); assert.match(p.detail, /Graph API Explorer/); assert.match(p.ja.title, /開発モード/);
  assert.ok(!findProblems({ connections: conn({ ...dev, mode: "unknown" }), now: NOW }).some((x) => x.id === "fbapp:development"));
  assert.ok(!findProblems({ connections: conn(dev, false), now: NOW }).some((x) => x.id === "fbapp:development"));
});

test("a network paused for reaching almost no one says so once, not also as 'stopped showing your posts'", async () => {
  const { reachProblems } = await import("../server/problems.mjs");
  const out = reachProblems({ networks: [{ network: "bluesky", hasViews: false, quiet: { posts: 5, since: "2026-11-20T10:00:00Z" },
    unearned: { posts: 22, measured: 20, perPost: 0.05, days: 30, metric: "reactions" } }] });
  assert.deepEqual(out.map((p) => p.id), ["earn:bluesky"]);
  assert.match(out[0].title, /Almost nobody reacted on Bluesky: booking it is paused/, "no view count: nobody knows how many it reached");
  assert.match(out[0].detail, /cannot read views there/);
});

test("an empty row of the week has its reason in a few words, in both languages, with the day a pause ends (31 Dec 2026)", async () => {
  const { reachProblems, silentProblems } = await import("../server/problems.mjs");
  const u = { posts: 16, measured: 16, perPost: 0, days: 30, metric: "reactions" };
  const [p] = reachProblems({ networks: [{ network: "pinterest", hasViews: false, unearned: u, again: "2027-01-07T21:00+09:00" }] });
  assert.equal(p.net, "pinterest");
  assert.deepEqual(p.row, { en: "Paused: nobody reacted · tries again 7 Jan", ja: "休止中：反応なし・1月7日から再開" });
  assert.match(p.detail, /tries again from 7 Jan/);
  assert.match(reachProblems({ networks: [{ network: "x", hasViews: true, unearned: { ...u, metric: "views" } }] })[0].title, /Almost nobody watches on X: booking/);
  assert.equal(reachProblems({ networks: [{ network: "pinterest", hasViews: false, unearned: u }] }, { paused: false })[0].row, undefined, "not paused: the row is not empty for this");
  const at = (d) => ({ network: "x", status: "posted", at: `2026-12-${d}T21:30+09:00` });
  const [x] = silentProblems([at("08"), at("09"), at("10")], { nets: { x: { hand: true } } }, Date.parse("2026-12-31T18:00+09:00"));
  assert.deepEqual([x.net, x.row.en, x.row.ja], ["x", "You post here yourself · last post 10 Dec", "自分で投稿する設定・最後の投稿は12月10日"]);
});

test("a failed Chrome scheduling run is over once the same network booked fine after it (2 Dec: 20 such rows from 29-30 Nov)", () => {
  const items = [
    { id: "job:helper-ex-groups-line-oa", last: new Date("2026-11-29T20:00:00").toISOString() },
    { id: "job:helper-ex-gym-x", last: new Date("2026-11-29T20:00:00").toISOString() },
    { id: "job:helper-day-1129-4-pinterest", last: new Date("2026-12-01T10:00:00").toISOString() },
    { id: "job:helper-perf", last: new Date("2026-11-29T20:00:00").toISOString() },
    { id: "missed:35", last: new Date("2026-11-29T20:00:00").toISOString() },
  ];
  const posts = [
    { network: "line-oa", status: "scheduled", created: "2026-11-30 09:23:20" },  // after the LINE failure: over
    { network: "x", status: "dropped", created: "2026-11-30 10:00:00" },          // a stopped booking proves nothing
    { network: "pinterest", status: "posted", created: "2026-11-30 10:00:00" },   // before the Pinterest failure: still open
  ];
  assert.deepEqual(supersededHelperRuns(items, posts), ["job:helper-ex-groups-line-oa"]);
  assert.deepEqual(supersededHelperRuns(items, [...posts, { network: "x", status: "scheduled", created: "2026-11-30 08:00:00" }]),
    ["job:helper-ex-groups-line-oa", "job:helper-ex-gym-x"], "numbers runs and missed posts are never cleared this way");
});

test("a network that keeps losing posts is red, even when each reel was booked again", () => {
  const at = (d) => `2026-11-${d}T19:00+09:00`;
  const rows = [
    { id: 1, slug: "a", network: "linkedin", status: "missing", at: at("02") }, { id: 2, slug: "b", network: "linkedin", status: "missing", at: at("09") },
    { id: 3, slug: "a", network: "linkedin", status: "scheduled", at: at("25") }, { id: 4, slug: "b", network: "linkedin", status: "scheduled", at: at("26") },
  ];
  const now = Date.parse(at("12"));
  const reviews = ["a", "b"].map((slug) => ({ slug, status: "approved" }));
  assert.deepEqual(findProblems({ posts: rows, reviews, now }).map((f) => f.id), ["losing:linkedin:2"]);
  const fine = Array.from({ length: 10 }, (_, i) => ({ id: 10 + i, slug: `p${i}`, network: "linkedin", status: "posted", at: at("05") }));
  assert.deepEqual(findProblems({ posts: [...rows, ...fine], reviews, now }).map((f) => f.id), [], "two of twelve is not a pattern");
});
test("a booking its network already refused shows before its day", () => {
  const p = { id: 5, slug: "c", network: "linkedin", status: "failed", at: "2026-11-25T19:00+09:00", note: "refused" };
  assert.deepEqual(findProblems({ posts: [p], now: Date.parse("2026-11-12T19:00+09:00") }).map((f) => f.id), ["missed:5"]);
});

test("a refused booking moved to an earlier day is not asked for again", () => {
  const p = { id: 5, slug: "c", network: "linkedin", status: "failed", at: "2026-11-25T19:00+09:00", note: "refused" };
  const earlier = { id: 6, slug: "c", network: "linkedin", status: "scheduled", at: "2026-11-24T19:00+09:00" };
  for (const now of [Date.parse("2026-11-23T10:00+09:00"), Date.parse("2026-11-26T10:00+09:00")]) {
    const ids = findProblems({ posts: [p, { ...earlier, status: now > Date.parse(earlier.at) ? "posted" : "scheduled" }], reviews: [{ slug: "c", status: "approved" }], now }).map((f) => f.id);
    assert.ok(!ids.includes("missed:5"), String(ids));
  }
});

test("a problem's times are the audience's, like the bookings on the page (BL-171)", (t) => {
  t.after(() => setZone(""));
  const posts = [{ id: 130, slug: "focus-1107", network: "line-oa", status: "scheduled", at: "2026-12-05T21:00+09:00" }];
  const say = () => { const p = findProblems({ posts, reviews: [{ slug: "story-focus-1107", status: "rendered" }], now: NOW })[0]; return JSON.stringify(p); };
  setZone("Asia/Tokyo");
  assert.match(say(), /21:00/);
  setZone("Asia/Singapore");
  assert.match(say(), /20:00/);
  assert.doesNotMatch(say(), /21:00/);
  setZone("Asia/Toyko");  // a mistyped zone in .env never stops the list
  assert.match(say(), /focus-1107/);
});

test("a computer on another clock than the audience's is said once a browser network is on, and may be let go (BL-158)", () => {
  const zone = { audience: "Asia/Tokyo", here: "Asia/Singapore", networks: ["tiktok", "x"] };
  const [p] = findProblems({ zone, now: NOW });
  assert.equal(p.id, "zone");
  assert.equal(p.dismissable, true, "a trip abroad is the person's choice");
  assert.match(p.detail, /1 h behind Asia\/Tokyo/);
  assert.ok(p.ja.title && /1時間遅れて/.test(p.ja.detail));
  assert.match(findProblems({ zone: { ...zone, here: "Asia/Kolkata" }, now: NOW })[0].detail, /3\.5 h behind/);
  assert.match(findProblems({ zone: { ...zone, here: "Australia/Sydney" }, now: NOW })[0].detail, /2 h ahead of/);
  for (const fine of [null, { ...zone, here: "Asia/Seoul" }, { ...zone, audience: "" }, { ...zone, networks: [] }, { ...zone, here: "Not/AZone" }]) assert.deepEqual(findProblems({ zone: fine, now: NOW }), []);
});

test("a post that may be out asks the person to look, and names the button that is there", () => {
  const at = new Date(Date.now() - 3600e3).toISOString();
  const list = findProblems({ posts: [{ id: 9, slug: "a", network: "bluesky", status: "failed", at, note: "maybe out: Bluesky did not say whether it has the post. Look there before you post it again." }], now: Date.now() });
  const p = list.find((x) => x.id === "missed:9");
  assert.match(p.title, /may be live on Bluesky already/); assert.match(p.detail, /^Bluesky did not say[\s\S]*Mark posted" on Posting/); assert.match(p.ja.detail, /投稿済みにする/);
  assert.ok(p.also.href, "and where to look");
  const one = (post) => findProblems({ posts: [{ id: 9, slug: "a", status: "failed", at, note: "maybe out: It did not say.", ...post }], now: Date.now() }).find((x) => x.id === "missed:9");
  const later = one({ network: "youtube", at: new Date(Date.now() + 5 * 86400e3).toISOString() });
  assert.match(later.title, /may be booked on YouTube already/); assert.match(later.detail, /press "Scheduled on YouTube" on Posting/); assert.match(later.ja.detail, /YouTubeで予約済み/);
  const story = one({ network: "photo-story", slug: "1121-090000-09-shapes-stay" });
  assert.match(story.title, /may be live on Instagram Stories already/); assert.match(story.detail, /Mark posted" on Photo posts/); assert.equal(story.fix.href, "#/reel/1121-090000-09-shapes-stay"); assert.match(story.also.href, /instagram\.com/);
});

test("a swap that failed names the video, the network, the reason and what to do", () => {
  const p = postJobProblem("post-cup-d-youtube", { title: "A quiet table.", name: "YouTube", reason: "RuntimeError: YouTube is not connected", swap: true });
  assert.equal(p.id, "job:post-cup-d-youtube");
  assert.doesNotMatch(JSON.stringify({ ...p, id: "" }), /cup-d|RuntimeError/, "no code names on screen");
  assert.match(p.title, /A quiet table.*YouTube/);
  assert.match(p.detail, /YouTube is not connected\. The booking is still there.*Connect YouTube.*tried again/);
  assert.equal(p.fix.href, "#/accounts");
  assert.match(p.ja.detail, /つながっていません。予約は前の動画のまま/);
  const other = postJobProblem("post-a-x", { title: "A", name: "X", reason: "The file is too long" });
  assert.equal(other.fix.href, "#/log/activity");
  assert.doesNotMatch(other.detail, /booking|tried again/, "a new post is not a swap");
});

/* 30 Dec 2026: TikTok was taken out of the plan on 27 Nov, five of its six posts had 0 views, and the studio said nothing for five weeks. */
const LATE = Date.parse("2026-12-30T12:00:00Z");
const went = (network, days, n = 3) => Array.from({ length: n }, (_, i) => ({ id: `${network}${i}`, slug: `r${i}`, network, status: "posted", at: new Date(LATE - (days + i) * 86400e3).toISOString() }));

test("a network nothing has gone out on for two weeks is named, with why and where to press", () => {
  const nets = { tiktok: {}, x: { hand: true }, linkedin: { off: true } }, plan = { on: true, networks: ["youtube", "x", "bluesky"] };
  const found = findProblems({ posts: [...went("tiktok", 34), ...went("x", 20), ...went("linkedin", 40), ...went("bluesky", 15), ...went("youtube", 1), ...went("facebook", 13)], nets, plan, now: LATE }).filter((p) => p.id.startsWith("silent:"));
  const by = Object.fromEntries(found.map((p) => [p.id.slice(7), p]));
  assert.deepEqual(Object.keys(by).sort(), ["bluesky", "linkedin", "tiktok", "x"]);
  assert.match(by.tiktok.detail, /daily plan leaves TikTok out/); assert.match(by.x.detail, /You post X yourself/); assert.match(by.linkedin.detail, /switched off/); assert.match(by.bluesky.detail, /found no video/);
  for (const p of found) { assert.equal(p.level, "amber"); assert.ok(p.dismissable && p.ja.title && p.ja.detail && p.fix.href); }
  assert.match(findProblems({ posts: went("bluesky", 15), nets, plan: { ...plan, on: false }, now: LATE })[0].detail, /daily plan is off/);
});

test("no silence line: something is booked, Stories stand in for Instagram, a trial of two posts, or another line says it", () => {
  const nets = {}, plan = { on: true, networks: [] }, quiet = (posts, more = {}) => findProblems({ posts, nets, plan, now: LATE, ...more }).filter((p) => p.id.startsWith("silent:"));
  assert.deepEqual(quiet([...went("tiktok", 34), { id: 9, slug: "n", network: "tiktok", status: "scheduled", at: new Date(LATE + 86400e3).toISOString() }]), []);
  assert.deepEqual(quiet([...went("instagram", 31), ...went("instagram-story", 0)]), []);
  assert.deepEqual(quiet(went("tiktok", 34, 2)), []);
  assert.deepEqual(quiet(went("pinterest", 20), { reach: { networks: [{ network: "pinterest", out: 16, measured: 16, unearned: { posts: 16, days: 30, perPost: 0, metric: "reactions" } }] } }), []);
});

test("most posts at 0 views is said even when one was seen; numbers that never come back are said once", () => {
  const reach = { networks: [{ network: "tiktok", out: 6, measured: 6, hasViews: true, views: 23, stalled: false, mostly: { posts: 6, zero: 5 } }, { network: "gbp", out: 14, measured: 0 }, { network: "line-oa", out: 7, measured: 0 }, { network: "x", out: 2, measured: 0 }] };
  const found = findProblems({ reach, now: LATE });
  assert.match(found.find((p) => p.id === "mostly:tiktok").detail, /5 of your 6 TikTok posts have 0 views/);
  assert.equal(found.filter((p) => p.id.startsWith("blind:")).length, 1); assert.match(found.find((p) => p.id.startsWith("blind:")).title, /Google.* and LINE/);
});

test("a stop on purpose is asked about again after 30 days", () => {
  let t = LATE; const store = createStore(join(mkdtempSync(join(tmpdir(), "lz-again-")), "problems.json"), { now: () => t });
  const look = () => { store.checked(findProblems({ posts: went("tiktok", 34), nets: {}, plan: { on: true, networks: [] }, now: LATE })); return store.open().length; };
  assert.equal(look(), 1); assert.equal(store.dismiss("silent:tiktok"), true); assert.equal(look(), 0);
  t += 29 * 86400e3; assert.equal(look(), 0); t += 2 * 86400e3; assert.equal(look(), 1);
});
