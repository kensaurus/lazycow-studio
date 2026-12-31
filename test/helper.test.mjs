/**
 * FILE: test/helper.test.mjs
 * PURPOSE: The browser helper's scheduling rules (server/helper.mjs), without a browser: the time a site
 *          must show (JST -> the PC's clock), the week planner's cadence and spacing, and the refusals
 *          that keep an unapproved or duplicate post from ever being scheduled.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  ownBrowsers, tiktokHeard, tiktokRowAt, tiktokRows, onSite, wrongTikTok, linkedinDays, readOutcome, seenSignedOut, blindNetworks, BUFFER_LIMIT, calendarMonth, capped, SCHEDULE_LIMIT_MS, countOf, gbpDayCell, todayAt, filePayload, linkedinLabel, gbpLabels, labelledNumbers, localParts, matchPost, parseXLabel, planWeek, postFor, postObjects, xCountText,
  lineAccount, lineRadios, missingLines, pinByTitle, xHandle, xIdTime, scheduleRefusal, splitTags, tiktokLabels, xLabel, xPicker, xUploaded, zonedIso,
} from "../server/helper.mjs";
import { fileURLToPath } from "node:url";

/* ---------- your Chrome: files go to the page as bytes ---------- */
test("in your Chrome a file goes to the page as bytes (no disk access needed); big files and the own window use the path", () => {
  const me = fileURLToPath(import.meta.url);
  const v = filePayload(me, { extension: true, size: 1000 });
  assert.equal(v.name, "helper.test.mjs");
  assert.equal(v.mimeType, "application/octet-stream");
  assert.ok(Buffer.isBuffer(v.buffer) && v.buffer.length > 100);
  assert.equal(filePayload("C:\\r\\a_1080x1920.mp4", { extension: false, size: 10 }), "C:\\r\\a_1080x1920.mp4");
  assert.equal(filePayload("C:\\r\\a.mp4", { extension: true, size: BUFFER_LIMIT + 1 }), "C:\\r\\a.mp4");
});

/* ---------- the right account before a post (BL-071) ---------- */
test("LINE: the project's own account is opened, another one stops the post, a name that cannot be compared only warns when there is one", () => {
  // The links as LINE's account list gives them; not tried against a second real account.
  const list = ["/account/@123abcde", "https://manager.line.biz/account/@987zyxwv/home?x=1", "/account/@123abcde/broadcast"];
  assert.deepEqual(lineAccount(list, "Shop LINE @987ZYXWV"), { id: "@987zyxwv", stop: "", note: "" }, "not simply the first in the list");
  const other = lineAccount(list, "@555aaaaa");
  assert.equal(other.id, null);
  assert.match(other.stop, /signed in to @123abcde, @987zyxwv, but this project posts from @555aaaaa, so the post was not started/);
  for (const name of ["Mountain Café", "@mountaincafe", "@123abcdef"]) {
    const r = lineAccount(list.slice(0, 1), name);
    assert.deepEqual([r.id, r.stop], ["@123abcde", ""], name);
    assert.match(r.note, /Not checked: whether @123abcde/);
  }
  assert.deepEqual(lineAccount(list.slice(0, 1), ""), { id: "@123abcde", stop: "", note: "" }, "one account and nothing named: nothing to say");
  for (const name of ["", "My Cafe"]) {
    const r = lineAccount(list, name);
    assert.equal(r.id, null);
    assert.match(r.stop, /LINE has 2 accounts here \(@123abcde, @987zyxwv\).*Put its LINE ID in Settings/, "several accounts and none that can be told apart: it stops");
  }
  assert.deepEqual(lineAccount([null, "/help"], "@123abcde"), { id: null, stop: "", note: "" }, "no account on the page: the message page does not open, and that stops the post as before");
  const src = readFileSync(join(fileURLToPath(new URL("..", import.meta.url)), "server/helper.mjs"), "utf8");
  assert.match(src, /recipe\.before\(page, text, extra\?\.account\);\s+if \(stop\) return fail\(stop\);/, "it stops before the video is attached");
});

/* ---------- performance readers ---------- */
test("counts read the way sites print them", () => {
  assert.deepEqual(["1,234", "1.2K", "3.4M", "1.5万", "2億", "12", "", "abc", null].map(countOf), [1234, 1200, 3400000, 15000, 200000000, 12, null, null, null]);
});

test("X's action bar label gives replies, reposts, likes, bookmarks and views, in English and Japanese", () => {
  assert.deepEqual(parseXLabel("3 replies, 2 reposts, 10 likes, 1 bookmark, 4,567 views"), { comments: 3, shares: 2, likes: 10, saves: 1, views: 4567 });
  assert.deepEqual(parseXLabel("12 likes, 1.2K views"), { likes: 12, views: 1200 });
  assert.deepEqual(parseXLabel("3 件の返信、2 件のリポスト、10 件のいいね、1 件のブックマーク、456 件の表示"), { comments: 3, shares: 2, likes: 10, saves: 1, views: 456 });
  assert.deepEqual(parseXLabel(""), {});
});

test("X's page since 11 Dec: counts on the buttons and the views link, after the video player's own label", () => {
  // Read off a post of 7 Dec on 16 Dec 2026 (X's own doubled "件の" included).
  const ja = { labels: ["もっと見る", "動画", "一時停止", "ミュートを解除", "64回", "0件の返信。返信する\n", "0件の件のリポスト。リポストする", "3件のいいね。いいねする\n", "0 件のブックマーク。ブックマーク", "共有"],
    links: ["19:00 · 2026年12月7日", "64 表示回数"] };
  assert.deepEqual(parseXLabel(xCountText(ja)), { comments: 0, shares: 0, likes: 3, saves: 0, views: 64 });
  const en = { labels: ["Video", "0 Replies. Reply", "2 reposts. Repost", "1 Like. Like", "0 Bookmarks. Bookmark", "Share post"], links: ["7:00 PM · Dec 7, 2026", "1.2K\nViews"] };
  assert.deepEqual(parseXLabel(xCountText(en)), { comments: 0, shares: 2, likes: 1, saves: 0, views: 1200 });
  assert.deepEqual(parseXLabel(xCountText({ labels: ["動画", "共有"], links: ["19:00 · 2026年12月7日"] })), {}, "only the player's label: no counts, not zeros");
});

test("post objects are found in a site's own data, with counts one level down and rates as percentages", () => {
  const tiktok = { data: { item_list: [
    { item_id: "7570000000000000001", create_time: 1762941600, desc: "不便だからこそ、景色がいい。 #cafekumo", statistics: { play_count: 1500, digg_count: 80, comment_count: 3, share_count: 4, collect_count: 9 }, finish_rate: 0.185 },
    { item_id: "7570000000000000002", create_time: 1762855200, desc: "別の動画", statistics: { play_count: 99 } },
  ] }, extra: { now: 1 } };
  const found = postObjects(tiktok);
  assert.equal(found.length, 2);
  assert.deepEqual(found[0], { id: "7570000000000000001", time: 1762941600000, text: "不便だからこそ、景色がいい。 #cafekumo",
    numbers: { views: 1500, likes: 80, comments: 3, shares: 4, saves: 9, completion_pct: 18.5 } });
  assert.deepEqual(postObjects({ pin: { id: "550494754478797558", impression_count: "1.2K", save_count: 3 } })[0].numbers, { saves: 3, reach: 1200 });
  // TikTok Studio's list as it really is (2026-11-09): counts as strings, favorite_count = saves, and the time that
  // matters is post_time (when it goes out), not create_time (the upload).
  const studio = postObjects({ item_list: [{ item_id: "7705964232126237972", create_time: "1794184621", post_time: "1794650400", schedule_time: "1794650400",
    desc: "不便だからこそ、景色がいい。", play_count: "12", like_count: "3", comment_count: "0", share_count: "1", favorite_count: "2" }] })[0];
  assert.equal(studio.time, Date.parse("2026-11-14T19:00+09:00"));
  assert.deepEqual(studio.numbers, { views: 12, likes: 3, comments: 0, shares: 1, saves: 2 });
  assert.deepEqual(postObjects({ user: { id: "1", name: "no counts" } }), []);
});

test("a log entry matches by id, else by time (20 min) with text breaking ties, else by unique text", () => {
  const at = "2026-11-12T19:00+09:00", t = Date.parse(at);
  const cands = [
    { id: "a", time: t + 60e3, text: "別の話" },
    { id: "b", time: t + 2 * 60e3, text: "不便だからこそ、景色がいい。" },
    { id: "c", time: t - 3 * 3600e3, text: "標高1,444m の朝" },
  ];
  assert.equal(matchPost(cands, { remoteId: "c", at }).id, "c");
  assert.equal(matchPost(cands, { at, text: "不便だからこそ、景色がいい。\n標高" }).id, "b", "the text breaks a tie in the window");
  assert.equal(matchPost(cands, { at }).id, "a", "else the closest in time");
  assert.equal(matchPost(cands, { at: "2026-11-20T19:00+09:00", text: "標高1,444m の朝" }).id, "c", "outside the window: a unique text");
  assert.equal(matchPost(cands, { at: "2026-11-20T19:00+09:00", text: "nothing like it" }), null);
});

test("labelled numbers in a stats panel's text, label before or after the number", () => {
  const text = "Pin stats\nImpressions\n1,234\nSaves\n12\n3\nComments\nOutbound clicks 4";
  assert.deepEqual(labelledNumbers(text, { reach: /^impressions/i, saves: /^saves/i, comments: /^comments/i }), { reach: 1234, saves: 12, comments: 3 });
  assert.deepEqual(labelledNumbers("表示回数 56", { views: /^(views|表示回数)/i }), { views: 56 });
});

/* ---------- time conversion ---------- */
test("19:00 JST is 18:00 on a Singapore PC, and X shows it the way it does", () => {
  const p = localParts("2026-11-13T19:00+09:00", "Asia/Singapore");
  assert.deepEqual([p.year, p.month, p.day, p.hour, p.minute, p.weekday, p.hour12, p.ampm], [2026, 11, 13, 18, 0, "Fri", 6, "pm"]);
  assert.equal(xLabel(p), "Will send on Fri, Nov 13, 2026 at 6:00 PM");
  assert.deepEqual(tiktokLabels(p), { date: "2026年11月13日", time: "18:00" });
  const tokyo = localParts("2026-11-13T19:00+09:00", "Asia/Tokyo");
  assert.equal(tokyo.hour, 19);
});

test("conversion crosses midnight and month ends, and keeps 12 AM / 12 PM right", () => {
  const late = localParts("2026-11-14T00:30+09:00", "Asia/Singapore");
  assert.equal(xLabel(late), "Will send on Fri, Nov 13, 2026 at 11:30 PM");
  const monthEnd = localParts("2026-12-01T00:00+09:00", "Asia/Singapore");
  assert.deepEqual([monthEnd.month, monthEnd.day, monthEnd.hour], [11, 30, 23]);
  assert.equal(xLabel(localParts("2026-11-13T01:05+09:00", "Asia/Singapore")), "Will send on Fri, Nov 13, 2026 at 12:05 AM");
  assert.equal(xLabel(localParts("2026-11-13T13:00+09:00", "Asia/Singapore")), "Will send on Fri, Nov 13, 2026 at 12:00 PM");
  assert.equal(localParts("2026-11-13T10:00Z", "Asia/Tokyo").hour, 19);
});

test("X's new picker (27 Nov 2026): the calendar's day label, the time list's label, and when an upload is done", () => {
  // 21:30 JST on a PC at +08:00 is 8:30 PM on Sunday 29 Nov, as X's calendar and list name them.
  assert.deepEqual(xPicker(localParts("2026-11-29T21:30+09:00", "Asia/Singapore")), { day: "Sunday, November 29, 2026", time: "8:30 PM", clock: "20:30" });
  assert.deepEqual(xPicker(localParts("2026-12-01T00:05+09:00", "Asia/Singapore")), { day: "Monday, November 30, 2026", time: "11:05 PM", clock: "23:05" });
  assert.equal(xPicker(localParts("2026-12-05T12:00+08:00", "Asia/Singapore")).time, "12:00 PM");
  // Seen in X's composer: "<file>: Uploading", then "<file>: Processing media", then no state once it is ready.
  const name = "ex-arrival-x.mp4";
  assert.equal(xUploaded(["What's happening?", `${name}: Uploading`, `Remove ${name}`], name), false);
  assert.equal(xUploaded([`${name}: Processing media`, `Remove ${name}`], name), false);
  assert.equal(xUploaded([`Retry ${name}`, `Edit ${name}`, `Remove ${name}`, "Schedule post"], name), true);
  assert.equal(xUploaded(["Schedule post"], name), false, "nothing attached is not done");
  assert.equal(xUploaded([`${name}: Ready`], name), true, "the old composer's label");
  // A box that names no file.
  assert.equal(xUploaded(["Media", "Edit media", "Remove media", "Add media"], name), true);
  assert.equal(xUploaded(["Media: Uploading", "Remove media"], name), false);
  assert.equal(xUploaded(["Remove media", "Uploading 42%"], name), false);
  // The helper passes the file's path; X shows only its name (27 Nov: a Windows path waited 10 minutes for nothing).
  assert.equal(xUploaded([`Preview of ${name}`, `Remove ${name}`], `D:\\studio\\renders\\story-ex-a\\x\\${name}`), true);
  assert.equal(xUploaded([`Remove ${name}`], `/home/me/renders/${name}`), true);
});

test("a time without a zone is refused, never guessed", () => {
  assert.throws(() => localParts("2026-11-13T19:00", "Asia/Tokyo"), /zone/);
});

test("Google Maps gets the time on this computer's clock, shown as DD/MM/YYYY", () => {
  assert.equal(gbpLabels(localParts("2026-11-13T12:00+09:00", "Asia/Singapore")).time, "11:00", "one hour behind Japan: 12:00 there is 11:00 here");
  assert.equal(gbpLabels(localParts("2026-11-13T08:00+09:00", "Europe/London")).date, "12/11/2026", "the day before, here");
  const p = localParts("2026-11-13T12:00+09:00", "Asia/Tokyo");
  assert.deepEqual(gbpLabels(p), { date: "13/11/2026", time: "12:00", listed: "Scheduled 13 Nov" });
  assert.equal(p.weekday, "Fri");
});

test("zonedIso puts the audience's offset on a local time, through daylight saving", () => {
  assert.equal(zonedIso("2026-11-16", "19:00", "Asia/Tokyo"), "2026-11-16T19:00+09:00");
  assert.equal(zonedIso("2026-07-01", "19:00", "Europe/London"), "2026-07-01T19:00+01:00");
  assert.equal(zonedIso("2026-12-01", "19:00", "Europe/London"), "2026-12-01T19:00+00:00");
});

/* ---------- what gets posted ---------- */
const DIR = join("I:", "drafts", "autumn");
const manifest = {
  slug: "autumn", title: "不便だからこそ、景色がいい。",
  channels: [
    { name: "x", dir: join(DIR, "x"), videos: [{ file: "a_1068x1900.mp4" }, { file: "a_1920x1080.mp4" }],
      post: "不便だからこそ。\nhttps://t.example/e?utm_source=threads&utm_medium=social\n#lunch #cafekumo\n" },
    { name: "tiktok", dir: join(DIR, "tiktok"), videos: [{ file: "a_1080x1920_no-music.mp4" }, { file: "a_1080x1920.mp4" }],
      post: "一行目\n二行目\n\n#cafekumo #lunch #紅葉\n" },
    { name: "gbp", dir: join(DIR, "gbp"), files: ["cover_1080x1920.jpg", "cover_1200x900.jpg", "post.txt", "a.mp4"], videos: [{ file: "a.mp4" }],
      post: "一行目\n\nフィールドだけ：¥5,200。\n\nボタン：予約 → https://t.example/events?utm_source=gbp&utm_medium=social\n" },
  ],
};

test("postFor takes the music cut, tags the link for the network, and turns the Maps button line into a URL", () => {
  const x = postFor(manifest, "x");
  assert.equal(x.file, join(DIR, "x", "a_1068x1900.mp4"));
  assert.match(x.text, /utm_source=x&/);
  assert.equal(x.headline, "不便だからこそ、景色がいい。");
  assert.equal(postFor(manifest, "tiktok").file, join(DIR, "tiktok", "a_1080x1920.mp4"));
  const g = postFor(manifest, "gbp");
  assert.equal(g.file, join(DIR, "gbp", "cover_1200x900.jpg"));
  assert.equal(g.extra.url, "https://t.example/events?utm_source=gbp&utm_medium=social");
  assert.equal(g.text, "一行目\n\nフィールドだけ：¥5,200。");
  assert.equal(postFor(manifest, "linkedin"), null);
});

test("30 Nov 2026: a borrowed text is re-tagged for its network and keeps the reel's utm_campaign", () => {
  const m = { ...manifest, channels: [{ ...manifest.channels[1], name: "facebook",
    post: "一行目\nhttps://t.example/e?utm_source=facebook&utm_medium=social&utm_campaign=autumn-1130\n" }] };
  const t = postFor(m, "line-oa").text;
  assert.match(t, /\?utm_source=line-oa&utm_medium=social&utm_campaign=autumn-1130$/m);
  const g = postFor({ ...manifest, channels: [{ ...manifest.channels[2], post: "一行目\n\nボタン：予約 → https://t.example/events?utm_source=gbp&utm_medium=social&utm_campaign=autumn-1130\n" }] }, "gbp");
  assert.equal(g.extra.url, "https://t.example/events?utm_source=gbp&utm_medium=social&utm_campaign=autumn-1130");
  // The review server's own download route uses the same rewrite (server/review.mjs).
  const server = serverSource();
  assert.match(server, /String\(ch\.post \|\| ""\)\.replace\(\/utm_source=\[a-z-\]\+\/g, `utm_source=\$\{net\}`\)/);
  assert.equal("x?utm_source=threads&utm_medium=social&utm_campaign=a-1".replace(/utm_source=[a-z-]+/g, "utm_source=bluesky"),
    "x?utm_source=bluesky&utm_medium=social&utm_campaign=a-1");
});

test("missingLines names every line of a caption the box does not hold", () => {
  const body = "12月の朝、除雪機で飛ばした雪です。\n何味にしますか？\n\nHow about  melon?";
  assert.deepEqual(missingLines("12月の朝、除雪機で飛ばした雪です。\n\n#雪 ", body), ["何味にしますか？", "How about  melon?"]);
  assert.deepEqual(missingLines("12月の朝、除雪機で飛ばした雪です。\n何味に\u200bしますか？\nHow about melon? #雪", body), []);
  assert.deepEqual(missingLines("", ""), []);
});

test("splitTags separates trailing hashtag lines for TikTok", () => {
  assert.deepEqual(splitTags("一行目\n二行目\n\n#cafekumo #lunch #紅葉\n"), { body: "一行目\n二行目", tags: ["#cafekumo", "#lunch", "#紅葉"] });
  assert.deepEqual(splitTags("no tags here"), { body: "no tags here", tags: [] });
});

/* ---------- refusals ---------- */
const NOW = Date.parse("2026-11-09T12:00+09:00");
const ok = { status: "approved", slug: "aerial-1108", network: "x", at: "2026-11-16T19:00+09:00", now: NOW };

test("only approved reels, on the three networks, at a zoned time inside the site's window", () => {
  assert.equal(scheduleRefusal({ ...ok }), null);
  assert.match(scheduleRefusal({ ...ok, status: "rendered" }), /not approved/);
  assert.match(scheduleRefusal({ ...ok, status: null }), /no review record/);
  assert.match(scheduleRefusal({ ...ok, network: "bluesky" }), /X, TikTok, Google Maps, LINE, LinkedIn, Pinterest only/);
  assert.match(scheduleRefusal({ ...ok, at: "2026-11-16T19:00" }), /zone/);
  assert.match(scheduleRefusal({ ...ok, at: "2026-11-09T12:05+09:00" }), /past or less than 15 minutes/);
  assert.match(scheduleRefusal({ ...ok, network: "tiktok", at: "2026-11-25T19:00+09:00" }), /10 days ahead/);
  assert.equal(scheduleRefusal({ ...ok, network: "tiktok", at: "2026-11-18T19:00+09:00" }), null);
});

test("never the same reel on the same network at the same time, however the time is written", () => {
  const posts = [{ id: 7, slug: "aerial-1108", network: "x", status: "scheduled", at: "2026-11-16T18:00+08:00" }];
  assert.match(scheduleRefusal({ ...ok, posts }), /already scheduled on x at that time \(post 7\)/);
  assert.match(scheduleRefusal({ ...ok, posts: [{ ...posts[0], status: "planned" }] }), /already planned/);
  // A dropped or failed post does not hold the slot; another network or another time is fine.
  assert.equal(scheduleRefusal({ ...ok, posts: [{ ...posts[0], status: "failed" }] }), null);
  assert.equal(scheduleRefusal({ ...ok, posts: [{ ...posts[0], network: "tiktok" }] }), null);
  assert.equal(scheduleRefusal({ ...ok, posts: [{ ...posts[0], at: "2026-11-17T19:00+09:00" }] }), null);
  assert.match(scheduleRefusal({ ...ok, busy: true }), /already being scheduled/);
});

/* ---------- plan a week ---------- */
const reels = [
  { slug: "a", headline: "景色", networks: ["x", "tiktok", "gbp"] },
  { slug: "b", headline: "焚き火", networks: ["x", "tiktok", "gbp"] },
  { slug: "c", headline: "星", networks: ["x", "tiktok", "gbp"] },
  { slug: "c2", headline: "星", networks: ["x", "tiktok", "gbp"] },  // a second cut with the same headline
  { slug: "d", headline: "冬", networks: ["x", "tiktok"] },           // no Maps cover
];

function checkPlan({ plan }, existing = []) {
  const seen = new Set();
  const byNet = {};
  for (const p of plan) {
    const key = `${p.network} ${p.day}`;
    assert.ok(!seen.has(key), `two posts on ${key}`);
    seen.add(key);
    (byNet[p.network] ||= []).push(p);
    const wd = new Date(`${p.day}T00:00:00Z`).getUTCDay();
    if (p.network === "gbp") {
      assert.ok(wd === 5 || wd === 6, `Maps only on Fri/Sat, got ${p.day}`);
      assert.equal(p.at, `${p.day}T12:00+09:00`);
    } else assert.equal(p.at, `${p.day}T19:00+09:00`);
  }
  for (const [net, rows] of Object.entries(byNet)) {
    const slugs = rows.map((r) => r.slug);
    assert.equal(new Set(slugs).size, slugs.length, `a reel twice on ${net}`);
    const heads = new Map([...existing.filter((e) => e.network === net).map((e) => [e.day, e.headline]), ...rows.map((r) => [r.day, r.headline])]);
    for (const r of rows) {
      const prev = new Date(Date.parse(`${r.day}T00:00:00Z`) - 86400e3).toISOString().slice(0, 10);
      assert.notEqual(heads.get(prev), r.headline, `same headline on ${net} on ${prev} and ${r.day}`);
    }
  }
}

test("plan a week (BL-186): a network never takes two reels sharing their clips a day apart, and worn reels go last", () => {
  // Day one: "a" (best score). "twin" shares a's clips and scores next; "other" scores lowest but shares nothing.
  const rs = [
    { slug: "a-1", headline: "一", networks: ["x"], score: 90, clips: ["p.mp4", "q.mp4", "r.mp4"], fresh: 80 },
    { slug: "b-1", headline: "二", networks: ["x"], score: 80, clips: ["p.mp4", "q.mp4", "s.mp4"], fresh: 80 },
    { slug: "c-1", headline: "三", networks: ["x"], score: 10, clips: ["t.mp4", "u.mp4"], fresh: 80 },
  ];
  const r = planWeek({ reels: rs, networks: ["x"], posts: [], now: NOW, timeZone: "Asia/Tokyo", days: 2, themeDays: 0 });
  assert.deepEqual(r.plan.map((p) => p.slug), ["a-1", "c-1"]);
  // A reel booked before counts through `footage` (its clips), even when it is not among the approved reels any more.
  const posts = [{ id: 1, slug: "old-1", network: "x", status: "scheduled", at: "2026-11-10T19:00+09:00" }];
  const r2 = planWeek({ reels: rs, networks: ["x"], posts, now: NOW, timeZone: "Asia/Tokyo", days: 2, themeDays: 0, footage: { "old-1": ["p.mp4", "q.mp4", "r.mp4"] } });
  assert.deepEqual(r2.plan.map((p) => p.slug), ["c-1"], "the 11th: a-1 and b-1 share old-1's clips");
  // With nothing else left, a clash still books (spacing orders, it never leaves a day empty).
  const r3 = planWeek({ reels: rs.slice(0, 2), networks: ["x"], posts: [], now: NOW, timeZone: "Asia/Tokyo", days: 2, themeDays: 0 });
  assert.deepEqual(r3.plan.map((p) => p.slug), ["a-1", "b-1"]);
  // A worn reel (freshness under STALE_FRESH) waits behind a fresh one with a lower score; equal scores go freshest first.
  const worn = [{ slug: "w-1", headline: "古", networks: ["x"], score: 90, fresh: 20 }, { slug: "f-1", headline: "新", networks: ["x"], score: 50, fresh: 70 },
    { slug: "g-1", headline: "別", networks: ["x"], score: 50, fresh: 95 }];
  const r4 = planWeek({ reels: worn, networks: ["x"], posts: [], now: NOW, timeZone: "Asia/Tokyo", days: 3, themeDays: 0 });
  assert.deepEqual(r4.plan.map((p) => p.slug), ["g-1", "f-1", "w-1"]);
});

test("plan a week: one post per network per day at 19:00 JST, Maps at 12:00 on Fri and Sat only", () => {
  const r = planWeek({ reels, posts: [], now: NOW, timeZone: "Asia/Tokyo" });
  assert.equal(r.start, "2026-11-10");
  checkPlan(r);
  const maps = r.plan.filter((p) => p.network === "gbp").map((p) => p.day);
  assert.deepEqual(maps, ["2026-11-13", "2026-11-14"]);
  // Five reels for X, two of them (c, c2) with one headline: four days filled (30 Nov 2026: no headline twice on one
  // network within HEADLINE_DAYS), then none left (each reel once per network).
  assert.equal(r.plan.filter((p) => p.network === "x").length, 4);
  assert.ok(r.skipped.some((s) => s.network === "x" && /no approved reel left/.test(s.why)));
  for (const net of ["x", "tiktok"]) assert.ok(r.plan.filter((p) => p.network === net && ["c", "c2"].includes(p.slug)).length <= 1, `${net}: 星 twice`);
});

test("plan a week: skips booked days, reels a network already had, skipped reels, and spaces headlines from existing posts", () => {
  const posts = [
    { id: 1, slug: "a", network: "x", status: "scheduled", at: "2026-11-10T19:00+09:00" },  // x on the 10th is taken
    { id: 2, slug: "b", network: "tiktok", status: "planned", at: "2026-11-10T10:00" },      // naive = this PC's time: the 10th in JST from UTC (CI) to UTC+9
    { id: 3, slug: "c", network: "tiktok", status: "dropped", at: "2026-11-11T19:00+09:00" }, // dropped frees the slot
    { id: 4, slug: "d", network: "all", status: "skipped", at: null },                       // d is not to be posted
    { id: 5, slug: "c", network: "gbp", status: "scheduled", at: "2026-11-13T12:00+09:00" },
  ];
  const r = planWeek({ reels, posts, now: NOW, timeZone: "Asia/Tokyo" });
  checkPlan(r, [{ network: "tiktok", day: "2026-11-10", headline: "焚き火" }, { network: "x", day: "2026-11-10", headline: "景色" }, { network: "gbp", day: "2026-11-13", headline: "星" }]);
  assert.ok(!r.plan.some((p) => p.network === "x" && p.day === "2026-11-10"));
  assert.ok(!r.plan.some((p) => p.network === "tiktok" && p.day === "2026-11-10"));
  assert.ok(r.plan.some((p) => p.network === "tiktok" && p.day === "2026-11-11"));
  assert.ok(!r.plan.some((p) => p.slug === "d"));
  assert.ok(!r.plan.some((p) => p.network === "x" && p.slug === "a"));
  // Maps had 星 (c) on Friday the 13th: Saturday must not be c2 (same headline), and c is not reused.
  const sat = r.plan.find((p) => p.network === "gbp" && p.day === "2026-11-14");
  assert.ok(sat && !["c", "c2"].includes(sat.slug));
  assert.ok(r.skipped.some((s) => s.network === "gbp" && s.day === "2026-11-13" && /already has a post/.test(s.why)));
});

test("plan a week: networks and start can be narrowed, past slots and TikTok's 10-day limit are respected", () => {
  const r = planWeek({ reels, networks: ["tiktok"], posts: [], start: "2026-11-09", days: 14, now: NOW, timeZone: "Asia/Tokyo" });
  assert.ok(r.plan.every((p) => p.network === "tiktok"));
  assert.equal(r.plan[0].day, "2026-11-09");  // 19:00 today is still ahead at noon
  assert.ok(r.plan.every((p) => Date.parse(p.at) <= NOW + 10 * 86400e3));
  const early = planWeek({ reels, networks: ["x"], start: "2026-11-09", days: 1, now: Date.parse("2026-11-09T18:50+09:00") });
  assert.deepEqual(early.plan, []);
  assert.match(early.skipped[0].why, /already past/);
});

test("plan a week: LINE gets one message a week, Saturday 10:00 JST, never within 7 days of another", () => {
  const lineReels = reels.map((r) => ({ ...r, networks: [...(r.networks || []), "line-oa"] }));
  const r = planWeek({ reels: lineReels, networks: ["line-oa"], posts: [], now: NOW, timeZone: "Asia/Tokyo", days: 14 });
  const line = r.plan.filter((p) => p.network === "line-oa");
  assert.ok(line.length >= 1 && line.length <= 2);
  for (const p of line) {
    assert.equal(new Date(`${p.day}T00:00:00Z`).getUTCDay(), 6);
    assert.equal(p.at, `${p.day}T10:00+09:00`);
  }
  const booked = planWeek({ reels: lineReels, networks: ["line-oa"], now: NOW, timeZone: "Asia/Tokyo",
    posts: [{ id: 9, slug: "a", network: "line-oa", status: "scheduled", at: "2026-11-09T19:00+09:00" }] });
  assert.ok(!booked.plan.some((p) => p.day === "2026-11-14"), "a message on the 9th: nothing again on the 14th");
});

test("plan a week: LinkedIn gets one post a week, Sunday 19:00 JST, never within 7 days of another", () => {
  const liReels = reels.map((r) => ({ ...r, networks: [...(r.networks || []), "linkedin"] }));
  const r = planWeek({ reels: liReels, networks: ["linkedin"], posts: [], now: NOW, timeZone: "Asia/Tokyo", days: 14 });
  const li = r.plan.filter((p) => p.network === "linkedin");
  assert.ok(li.length >= 1 && li.length <= 2);
  for (const p of li) {
    assert.equal(new Date(`${p.day}T00:00:00Z`).getUTCDay(), 0);
    assert.equal(p.at, `${p.day}T19:00+09:00`);
  }
});

test("LinkedIn's post box label: weekday, short month, day, 12-hour time in the PC's clock", () => {
  assert.equal(linkedinLabel(localParts("2026-11-15T19:00+09:00", "Asia/Singapore")), "Sun, Nov 15 at 6:00 PM");
  assert.equal(linkedinLabel(localParts("2026-11-30T09:05+09:00", "Asia/Singapore")), "Mon, Nov 30 at 8:05 AM");
});

test("a sign-in tab asked for by name opens even when the studio cannot read that network's sign-in (LINE)", async () => {
  const { signinTabs } = await import("../server/helper.mjs");
  const table = { x: { cookie: "auth_token" }, "line-oa": { cookie: null }, tiktok: { cookie: "sessionid" } };
  const now = { x: true, "line-oa": null, tiktok: false };
  assert.deepEqual(signinTabs(table, now, ["line-oa"]), ["line-oa"]);   // 12 Nov: nothing opened for LINE
  assert.deepEqual(signinTabs(table, now, ["x"]), []);                  // known signed in: no tab
  assert.deepEqual(signinTabs(table, now, []), ["tiktok"]);             // no names: only cookies that show signed out
  assert.deepEqual(signinTabs(table, now, ["nope"]), []);
});

test("LINE: a message delivered a minute after its booked time is that booking's row", async () => {
  const { lineRowFor } = await import("../server/helper.mjs");
  const rows = [{ state: "sent", text: "645329344 車で来て、車で寝る。 すべての友だち 17 2026/11/09 18:01" },
    { state: "booked", text: "645417725 山に… すべての友だち 2026/12/05 09:00 2026/11/09 22:16" }];
  const at = (year, month, day, hour, minute) => ({ year, month, day, hour, minute });
  assert.equal(lineRowFor(rows, at(2026, 11, 9, 18, 0))?.state, "sent");   // 12 Nov: shown as 18:01, booked 18:00
  assert.equal(lineRowFor(rows, at(2026, 12, 5, 9, 0))?.state, "booked");  // exact
  assert.equal(lineRowFor(rows, at(2026, 11, 9, 18, 30)), null);           // not within 5 minutes
});

test("a Google Maps post counts as out when its first line is on the listing's From the owner (carstay-1108, 13 Nov)", async () => {
  const { ownerPostSeen } = await import("../server/helper.mjs");
  const listing = "Cafe Kumo\n5.0 (15)\nFrom the owner\n車で来て、車で寝る。\nそれだけの日のため\n5 hours ago\nBook";
  assert.equal(ownerPostSeen(listing, "車で来て、車で寝る。それだけの日のために、ここへ。"), true);
  assert.equal(ownerPostSeen(listing, "暗いからこそ、空を仰ぐ。"), false, "another post's words");
  assert.equal(ownerPostSeen(listing, "  "), false, "no words: never a match");
  assert.equal(ownerPostSeen("Autumn at 1,444 m — the deck", "autumn at 1444m: the deck!"), true, "spaces, punctuation and case do not matter");
});

test("a TikTok reading's video id becomes the post's own link, not TikTok Studio's list (16 Nov)", async () => {
  const { tiktokVideoUrl } = await import("../server/helper.mjs");
  assert.equal(tiktokVideoUrl({ network: "tiktok", remote_id: "7706443056693710132" }), "https://www.tiktok.com/@/video/7706443056693710132");
  assert.equal(tiktokVideoUrl({ network: "tiktok", remote_id: 7706443056693710 }), "https://www.tiktok.com/@/video/7706443056693710");
  assert.equal(tiktokVideoUrl({ network: "tiktok", remote_id: null }), null, "no id: no link");
  assert.equal(tiktokVideoUrl({ network: "tiktok", remote_id: "abc/../x" }), null, "only digits");
  assert.equal(tiktokVideoUrl({ network: "x", remote_id: "7706443056693710132" }), null, "TikTok only");
});

test("TikTok's description is cleared with the keyboard and must start with the first line (file name left in front, 13 Nov)", async () => {

  const src = readFileSync(new URL("../server/helper.mjs", import.meta.url), "utf8");
  const fn = src.slice(src.indexOf("async function scheduleTikTok"), src.indexOf("step(`setting ${want.date}", src.indexOf("async function scheduleTikTok")));
  assert.ok(fn.length > 200, "found scheduleTikTok");
  assert.doesNotMatch(fn, /createRange\(\)/, "a DOM range: Draft.js ignores it and Backspace takes one letter");
  assert.match(fn, /Control\+A/, "select all with the keyboard");
  assert.match(fn, /\.trim\(\)\.startsWith\(firstLine\)/, "the text must start with the first line, not just contain it");
});

test("a post id carried by several objects reads the richest one, not the first (TikTok read 0 plays, 10-14 Nov)", async () => {
  const { postObjects, matchPost } = await import("../server/helper.mjs");
  const tree = { items: [
    { schedule: { item_id: "7706443056693710132", create_time: 1762768800, play_count: 0 } },
    { item_id: "7706443056693710132", create_time: 1762768800, desc: "carstay", statistics: { play_count: 312, digg_count: 9, comment_count: 1 } },
  ] };
  const hit = matchPost(postObjects(tree), { remoteId: "7706443056693710132" });
  assert.equal(hit.numbers.views, 312);
  assert.equal(hit.numbers.likes, 9);
});

/* Pinterest (24 Nov 2026): the business profile schedules; the text comes from the reel's pinterest post.txt. */
import { pinterestBoard, pinterestParts, pinterestLabels, PINTEREST_BOARDS, SCHEDULERS as SCHED, MAX_DAYS_AHEAD as AHEAD } from "../server/helper.mjs";

test("pinterest: books through the helper, at most 9 days ahead", () => {
  assert.ok(SCHED.includes("pinterest"));
  assert.equal(AHEAD.pinterest, 9);
});

test("pinterest: TITLE / DESCRIPTION / LINK split out of post.txt", () => {
  const t = "TITLE: 寒いからこそ、こたつがうれしい。｜Cafe Kumo\n\nDESCRIPTION:\n一行目\n二行目\n\nLINK: https://cafe-kumo.example/events?utm_source=pinterest&utm_medium=social\n";
  const p = pinterestParts(t);
  assert.equal(p.title, "寒いからこそ、こたつがうれしい。｜Cafe Kumo");
  assert.equal(p.description, "一行目\n二行目");
  assert.equal(p.link, "https://cafe-kumo.example/events?utm_source=pinterest&utm_medium=social");
  assert.equal([...pinterestParts(`TITLE: ${"あ".repeat(150)}`).title].length, 100);
});

// The owner's own boards are checked in test/ranch-helper.test.mjs, with the ranch overlay.
test("pinterest: board by the reel's theme, any owner prefix dropped; none without boards", () => {
  assert.equal(pinterestBoard("I:/x/pinterest/cafe-kumo_fire-1108-3_1080x1920.mp4"), PINTEREST_BOARDS.night || "");
  assert.equal(pinterestBoard("fire-1108-3"), PINTEREST_BOARDS.night || "");
  assert.equal(pinterestBoard("office-1108"), PINTEREST_BOARDS.work || "");
  assert.equal(pinterestBoard("carstay-1109-ridge"), PINTEREST_BOARDS.camp || "");
});

test("pinterest: date in the field's own order, time 12 h or 24 h as shown", () => {
  const p = { year: 2026, month: 11, day: 5, hour: 21, minute: 0, hour12: 9, ampm: "pm" };
  assert.deepEqual(pinterestLabels(p, "DD/MM/YYYY", "12:00 PM"), { date: "05/11/2026", time: "9:00 PM" });
  assert.deepEqual(pinterestLabels(p, "YYYY/MM/DD", "12:00"), { date: "2026/11/05", time: "21:00" });
  assert.deepEqual(pinterestLabels(p, "MM/DD/YYYY", "1:30 AM"), { date: "11/05/2026", time: "9:00 PM" });
});

// 6 Dec 2026: the placeholder said MM/DD/YYYY, the box took DD/MM, and a 14 Dec booking was refused as 07/12/2026.
test("pinterest: the date box's order is read from the near date it already holds", async () => {
  const { pinterestDateOrder } = await import("../server/helper.mjs");
  const today = { year: 2026, month: 12, day: 6 };
  assert.equal(pinterestDateOrder("07/12/2026", today), "DD/MM/YYYY");
  assert.equal(pinterestDateOrder("12/07/2026", today), "MM/DD/YYYY");
  assert.equal(pinterestDateOrder("2026-12-07", today), "YYYY-MM-DD");
  assert.equal(pinterestDateOrder("01/01/2027", { year: 2026, month: 12, day: 31 }), null, "day and month alike: the placeholder decides");
  assert.equal(pinterestDateOrder("", today), null);
  assert.equal(pinterestLabels({ year: 2026, month: 12, day: 14, hour: 21, minute: 0, hour12: 9, ampm: "pm" }, pinterestDateOrder("07/12/2026", today), "08:00 PM").date, "14/12/2026");
});

test("TikTok several a day (owner, 25 Nov): up to N posts a day at its listed hours, no reel twice, headlines and themes kept apart", () => {
  const themes = ["field", "fire", "aerial", "night", "autumn", "office", "pov", "warm", "loud"];
  const many = themes.flatMap((t) => [1, 2, 3].map((i) => ({ slug: `${t}-11${i}0`, headline: `${t} line ${i}`, networks: ["tiktok"], score: i })));
  const slots = { tiktok: { usual: "19:00", others: ["12:00", "21:30"] } };
  const posts = [{ id: 1, slug: "loud-1110", network: "tiktok", status: "scheduled", at: "2026-11-10T19:00+09:00" }];
  const r = planWeek({ reels: many, networks: ["tiktok"], posts, start: "2026-11-10", days: 3, now: NOW, timeZone: "Asia/Tokyo", slots, perDay: { tiktok: 3 } });
  const byDay = Object.groupBy(r.plan, (p) => p.day);
  assert.equal(byDay["2026-11-10"].length, 2, "the 19:00 already booked counts: two more that day");
  assert.deepEqual(byDay["2026-11-10"].map((p) => p.at.slice(11, 16)).sort(), ["12:00", "21:30"], "the free hours, not 19:00 twice");
  for (const d of ["2026-11-11", "2026-11-12"]) assert.deepEqual(byDay[d].map((p) => p.at.slice(11, 16)), ["12:00", "19:00", "21:30"], d);
  const slugs = r.plan.map((p) => p.slug);
  assert.equal(new Set(slugs).size, slugs.length, "no reel twice");
  assert.ok(!slugs.includes("loud-1110"), "nor one already booked");
  for (const [d, ps] of Object.entries(byDay)) {
    const themesThatDay = ps.map((p) => p.slug.split("-")[0]);
    assert.equal(new Set(themesThatDay).size, themesThatDay.length, `${d}: no theme twice in a day`);
  }
  const one = planWeek({ reels: many, networks: ["tiktok"], posts: [], start: "2026-11-10", days: 3, now: NOW, timeZone: "Asia/Tokyo", slots });
  assert.ok(Object.values(Object.groupBy(one.plan, (p) => p.day)).every((ps) => ps.length === 1), "without perDay: one a day as before");
  const capped = planWeek({ reels: many, networks: ["tiktok"], posts: [], start: "2026-11-10", days: 1, now: NOW, timeZone: "Asia/Tokyo", slots, perDay: { tiktok: 9 } });
  assert.ok(capped.plan.length <= 4, "never more than 4 a day");
});

test("Google Maps calendar (BL-196): the month it shows, and the day cell of that month", () => {
  // 29 Nov: an empty date box, the calendar on November, the booking for 4 Dec. The old code clicked 4 Nov (disabled).
  assert.deepEqual(calendarMonth("", ["M", "T", "Nov", "2026", "Clear", "Cancel", "OK", "4"], { year: 2026, month: 11 }), { mm: 11, yyyy: 2026 });
  assert.deepEqual(calendarMonth("04/12/2026", ["Nov", "2026"], { year: 2026, month: 11 }), { mm: 12, yyyy: 2026 }, "the box: DD/MM/YYYY (gbpLabels), as the 29 Nov rehearsal showed 11/12/2026");
  assert.deepEqual(calendarMonth("", ["OK"], { year: 2027, month: 1 }), { mm: 1, yyyy: 2027 }, "nothing to read: this month");
  assert.deepEqual(calendarMonth(undefined, ["December", "2026"], { year: 2026, month: 11 }), { mm: 12, yyyy: 2026 });
  assert.equal(gbpDayCell(4), "first");
  assert.equal(gbpDayCell(30), "last", "30 Nov shows in December's first row");
  // 23:30 UTC on 30 Nov is already 1 Dec in Japan.
  assert.deepEqual(todayAt("Asia/Tokyo", Date.parse("2026-11-30T23:30Z")), { year: 2026, month: 12 });
  assert.deepEqual(todayAt("UTC", Date.parse("2026-11-30T23:30Z")), { year: 2026, month: 11 });
});

test("a booking that hangs is stopped with a plain reason; one that finishes is untouched", async () => {
  assert.equal(SCHEDULE_LIMIT_MS, 30 * 60e3, "30 minutes by default: far above a booking's own capped steps");
  assert.equal(await capped(Promise.resolve("done"), 50, "x"), "done");
  const hung = new Promise(() => {});
  await assert.rejects(capped(hung, 20, "stopped after 30 minutes without finishing"), (e) => e.plain === true && /30 minutes/.test(e.message));
});

test("LINE: the audience and send-time radios are found by their labels, not by position", () => {
  // A small stand-in for the page: each radio sits in a <label> with its text, grouped by name.
  const page = (items) => {
    const radios = items.map(([name, text]) => {
      const lab = { textContent: text };
      return { getAttribute: (k) => (k === "name" ? name : null), closest: (s) => (s === "label" ? lab : null), id: "", parentElement: lab };
    });
    return { querySelectorAll: () => radios, querySelector: () => null };
  };
  // 30 Nov: an audience choice above the send-time choice; "the second radio" is now 絞り込み.
  const now = page([["target", "すべての友だち"], ["target", "絞り込み"], ["when", "今すぐ配信"], ["when", ""]]);
  assert.deepEqual(lineRadios(now), { all: 0, later: 3 });
  // Before: the send-time choice alone, no audience choice. Nothing to send to all friends with, so -1 (the helper stops).
  assert.deepEqual(lineRadios(page([["when", "今すぐ配信"], ["when", ""]])), { all: -1, later: 1 });
  // A page with neither: both -1.
  assert.deepEqual(lineRadios(page([["x", "a"], ["x", "b"]])), { all: -1, later: -1 });
});

test("X: the signed-in account from the profile link, else from the account button", () => {
  assert.equal(xHandle("/examplecamp", ""), "examplecamp");
  assert.equal(xHandle(null, "Mountain Camp\n@examplecamp"), "examplecamp", "the account button when the link is missing");
  assert.equal(xHandle("/i/flow/login", "Log in"), null, "a sign-in page names no account");
  assert.equal(xHandle("", ""), null);
});

test("X: a post's time from its id (X no longer shows a <time> on the profile)", () => {
  // 2126654841493786997: the profile showed it as "Nov 28" (2026).
  assert.equal(new Date(xIdTime("2126654841493786997")).toISOString().slice(0, 10), "2026-11-28");
  assert.equal(xIdTime(""), null);
  assert.equal(xIdTime("examplehandle"), null);
});

test("Pinterest: an unlinked pin is found on the account's page by its title, never by a guess", () => {
  const pins = [
    { id: "1", title: "区画がないから、好きな場所に張る。いちばん近い民家まで、道のりで約10km。｜Mountain Camp" },
    { id: "2", title: "区画がないからこそ、好きな場所を選べる。いちばん近い民家まで、道のりで約10km。｜Mountain Camp" },
    { id: "3", title: "浅間山は24時間見守られている火山｜標高2,568m #Shorts" },
  ];
  assert.equal(pinByTitle(pins, "TITLE: 区画がないから、好きな場所に張る。いちばん近い民家まで"), "1", "Pinterest's TITLE: prefix is allowed");
  assert.equal(pinByTitle(pins, "区画がないからこそ、好きな場所を選べる。"), "2");
  assert.equal(pinByTitle(pins, "浅間山は 24時間 見守られている火山"), "3", "spaces are ignored");
  assert.equal(pinByTitle([...pins, { id: "4", title: pins[2].title }], "浅間山は24時間見守られている火山"), null, "two pins with the title: no match");
  assert.equal(pinByTitle(pins, "短い"), null, "too short to tell");
  assert.equal(pinByTitle(pins, "まったく別のタイトルのピンです。"), null);
});

test("Pinterest: titles that share an opening still find their own pin", () => {
  const pins = [
    { id: "a", title: "区画がないからこそ、気の向くまま張れる。標高1,444m。｜Mountain Camp" },
    { id: "b", title: "区画がないからこそ、気の向くまま張れる。窓の外を眺めても、建物は見えません。｜Mountain Camp" },
  ];
  assert.equal(pinByTitle(pins, "TITLE: 区画がないからこそ、気の向くまま張れる。窓の外を眺めても、建物は見えません。｜Mountain Camp"), "b");
  assert.equal(pinByTitle(pins, "TITLE: 区画がないからこそ、気の向くまま張れる。標高1,444m。｜Mountain Camp"), "a");
});

/* 15 Dec 2026: three LinkedIn posts were "scheduled" here and never went out: the page was closed while the video was
   still uploading, and nothing read LinkedIn's list back. */
import { handOver, linkedinFailedRows, linkedinListed, retryable } from "../server/helper.mjs";
import { serverSource } from "./fixtures/server-source.mjs";
const LI_LIST = `A company’s scheduled posts
Sorry, an error occurred with your video and this post cannot be shared as scheduled. Please try again
This one lost its video.
A second line.
Scheduled by someone
Posting Sun, Dec 27 at 6:00 PM
A quiet place to work?
Fast internet in the lounge.`;
test("LinkedIn's own list decides whether a booking holds", () => {
  assert.equal(linkedinListed(LI_LIST, "Sun, Dec 27 at 6:00 PM", "A quiet place to work?\nFast"), "booked");
  assert.equal(linkedinListed(LI_LIST, "Sun, Dec 20 at 6:00 PM", "This one lost its video."), "error");
  assert.equal(linkedinListed(LI_LIST, "Sun, Dec 20 at 6:00 PM", "A quiet place to work?"), "unseen", "another day's row is not this booking");
  assert.equal(linkedinListed("", "Sun, Dec 20 at 6:00 PM", "a"), "unseen");
  assert.equal(linkedinListed(LI_LIST, "Sun, Dec 27 at 6:00 PM", ""), "unseen");
  const moved = `Sorry, an error occurred with your video and this post cannot be shared as scheduled. Please try again\nHello there\nPosting Sun, Jan 3, 2027 at 6:00 PM\nHello there`;
  assert.equal(linkedinListed(moved, "Sun, Jan 3 at 6:00 PM", "Hello there"), "booked", "a year in the label");
  assert.equal(linkedinListed(moved, "Mon, Jan 4 at 6:00 PM", "Hello there"), "unseen", "a good row at another time: never called lost");
  const both = `Sorry, an error occurred with your video and this post cannot be shared as scheduled. Please try again\nHello there\nPosting Sun, Dec 20 at 6:00 PM\nHello there`;
  assert.equal(linkedinListed(both, "Sun, Dec 20 at 6:00 PM", "Hello there"), "booked", "a new good row wins over the failed one");
});
test("an older failed row never condemns a new LinkedIn booking", () => {
  const sorry = "Sorry, an error occurred with your video and this post cannot be shared as scheduled. Please try again";
  const old = `${sorry}\nHello there`, want = "Sun, Dec 20 at 6:00 PM";
  assert.equal(linkedinFailedRows(old, "Hello there"), 1);
  assert.equal(linkedinListed(old, want, "Hello there", 1), "unseen", "booked again, its new row not listed yet");
  assert.equal(linkedinListed(`${old}\n${old}`, want, "Hello there", 1), "error", "one more failed row than before: this one");
  assert.equal(linkedinListed(old, want, "Hello there", Infinity), "unseen", "the list could not be read before: nothing is held against it");
  const other = `${sorry}\nNo fixed pitches, so camp where you like. Open the window to the lake.`;
  assert.equal(linkedinListed(other, want, "No fixed pitches, so camp where you like. Bring the dog."), "unseen", "another reel with the same opening");
  assert.equal(linkedinListed(`${sorry}\nNo fixed pitches, so camp …more`, want, "No fixed pitches, so camp where you like."), "error", "LinkedIn shortens a long text");
});
test("a swallowed click is tried again only before anything was pressed", () => {
  assert.equal(retryable("locator.click: Timeout 5000ms exceeded.", 2), true);
  assert.equal(retryable("locator.click: Timeout 5000ms exceeded.", 6), false, "the last button may have been pressed");
  assert.equal(retryable("LINE: the 追加 button to add the video bubble was not found.", 2), false);
  assert.equal(retryable("net::ERR_INTERNET_DISCONNECTED", 1), false);
});

test("a LinkedIn page says which days its posts are from, on the booking's clock", () => {
  const id = (iso) => String(BigInt(Date.parse(iso)) << 22n), page = `"urn:li:activity:${id("2026-12-20T16:00:00Z")}" x urn:li:ugcPost:${id("2026-12-06T10:00:00Z")} urn:li:activity:${id("2026-12-20T16:00:00Z")} urn:li:organization:142923144`;
  assert.deepEqual(linkedinDays(page, "2026-12-13T19:00+09:00"), ["2026-12-21"], "a ugcPost number is the day it was booked");
  assert.deepEqual(linkedinDays("", ""), []);
});
test("a site without a sign-in cookie is signed out when your Chrome was asked to sign in there, for a day", () => {
  const now = Date.parse("2026-12-27T08:00:00Z"), at = "2026-12-27T07:00:00Z";
  assert.deepEqual(seenSignedOut({ "line-oa": { signedIn: false, at, by: "extension" } }, now), { "line-oa": false });
  assert.deepEqual(seenSignedOut({ "line-oa": { signedIn: false, at } }, now), {}, "the helper's own old window says nothing about your Chrome");
  assert.deepEqual(seenSignedOut({ "line-oa": { signedIn: false, at: "2026-12-25T07:00:00Z", by: "extension" } }, now), {}, "too long ago to know");
  assert.deepEqual(seenSignedOut({ "line-oa": { signedIn: true, at, by: "extension" }, x: { signedIn: false, at, by: "extension" }, gone: { signedIn: false, at, by: "extension" } }, now), {}, "X has a cookie that says it");
});
test("a sign-out neither hides a network that could not be read nor is cleared by another one's read", () => {
  const line = { network: "line-oa", state: "signin" }, x = { network: "x", state: "unreadable", unread: true };
  assert.deepEqual(readOutcome([], [line, line]), { signin: [["line-oa", "LINE"]], blind: [], ok: [], failed: false }, "only signed out: its own line, no failed job");
  assert.deepEqual(readOutcome([], [line, x]), { signin: [["line-oa", "LINE"]], blind: ["x"], ok: [], failed: true }, "X is still named");
  assert.deepEqual(readOutcome([{ network: "tiktok" }], [line]).ok, ["tiktok"], "reading TikTok says nothing about LINE");
  assert.deepEqual(readOutcome([], [{ network: "line-oa", state: "found" }]).ok, ["line-oa"], "LINE opened: signed in again");
  assert.equal(readOutcome([], [{ network: "x", state: "failed" }]).failed, true);
});
test("a network that went unreadable is named, also in an hour when another network was read", () => {
  const left = [{ network: "x", unread: true }, { network: "x", unread: true }, { network: "tiktok", unread: true }, { network: "note", state: "missing" }];
  assert.deepEqual(blindNetworks([{ network: "tiktok" }], left), ["x"]);
  assert.deepEqual(blindNetworks([{ network: "x" }, { network: "tiktok" }], left), []);
});

test("a project never posts to another project's Google Maps listing", async () => {
  const { givenToOthers, listingFor, rememberListing } = await import("../server/helper.mjs");
  assert.deepEqual(listingFor({ given: 123456, project: "cafe", old: "999999" }), { id: "123456" }, "its own setting wins");
  assert.equal(listingFor({ old: "999999" }).id, "999999", "kept before projects had their own: the main one's");
  assert.equal(listingFor({ project: "cafe", old: "999999" }).id, null, "not the main project's: look first");
  assert.deepEqual(listingFor({ project: "cafe", old: "999999", found: ["999999"] }), { id: null, taken: true });
  assert.deepEqual(listingFor({ project: "cafe", old: "999999", found: ["555555"] }), { id: "555555", keep: true });
  assert.equal(listingFor({ project: "cafe", kept: { cafe: "555555", main: "999999" }, found: null }).id, "555555");
  assert.equal(listingFor({ project: "cafe", found: ["1", "2"] }).id, null, "two listings: a person has to say");
  assert.deepEqual(listingFor({ project: "cafe", others: ["111111"], found: ["111111"] }), { id: null, taken: true }, "the main project's own setting counts too");
  assert.deepEqual(listingFor({ project: "cafe", kept: { cafe: "111111" }, others: ["111111"], found: ["111111"] }), { id: null, taken: true }, "also when it was kept by mistake");
  const home = mkdtempSync(join(tmpdir(), "lazycow-listing-"));
  rememberListing(home, "main", "111111"); rememberListing(home, "main", ""); rememberListing(home, "bar", "222222");
  const state = () => readdirSync(home).map((f) => JSON.parse(readFileSync(join(home, f), "utf8")))[0]._values;
  assert.deepEqual(state().gbpGiven, { bar: "222222" }, "a setting that was taken out is forgotten at the next start");
  assert.equal(state().gbpLocations, undefined, "and a setting is never kept as a project's own listing, which would be used after it was taken out");
  rememberListing(home, "main", "111111");
  assert.deepEqual(givenToOthers(home, "cafe").sort(), ["111111", "222222"], "noted for studios that cannot see those settings");
  assert.deepEqual(givenToOthers(home, "main"), ["222222"], "its own is not another project's");
  assert.equal(listingFor({ project: "cafe", others: givenToOthers(home, "cafe"), found: ["111111"] }).taken, true);
  assert.equal(listingFor({ project: "cafe", kept: { cafe: "111111" }, others: givenToOthers(home, "cafe"), found: ["111111"] }).taken, true, "also when cafe found it before main's setting was noted");
  assert.deepEqual(listingFor({ project: "main", others: givenToOthers(home, "main"), found: ["111111"] }), { id: "111111", keep: true });
  rmSync(home, { recursive: true, force: true });
  assert.equal(listingFor({ given: "111111", project: "cafe", others: ["111111"] }).id, "111111", "two projects may be given the same one on purpose");
});

test("the plan leaves a reel alone where its post may be out already", () => {
  const reels = [{ slug: "one", theme: "a", status: "approved", networks: ["x"], headline: "One" }];
  const plan = (note) => planWeek({ reels, networks: ["x"], posts: [{ id: 1, slug: "one", network: "x", status: "failed", at: "2026-01-01T19:00:00+09:00", note }], now: NOW, timeZone: "Asia/Tokyo", days: 2, themeDays: 0 }).plan.length;
  assert.equal(plan("X refused it"), 1, "a plain failure is planned again");
  assert.equal(plan("maybe out: X did not say whether it has the post."), 0);
});

/* A booking made in your Chrome: its row is there before the press, and only "surely not" takes it away again. */
const handing = async (press, { postId } = {}) => {
  const said = [], ask = async (q) => { said.push(q); return q.action === "handing" ? { id: 7, note: postId ? "mine" : null } : []; };
  const r = await handOver({ ask, slug: "one", network: "x", at: "2027-01-20T19:00+09:00", postId, press }).catch((e) => ({ threw: e.message }));
  return { r, said, last: said.at(-1) };
};

test("a booking in your Chrome is written down before anything is pressed", async () => {
  let before;
  const { r, said } = await handing(async (step) => { before = 1; step(6); return { state: "scheduled", message: "ok", proof: { url: "https://x.com/1" } }; });
  assert.equal(before, 1); assert.equal(said[0].action, "handing"); assert.equal(r.postId, 7);
  assert.deepEqual([said[1].action, said[1].id, said[1].url], ["booked", 7, "https://x.com/1"]);
});

test("a press without an answer stays as maybe out; a booking surely not made leaves nothing", async () => {
  let { last } = await handing(async () => ({ state: "failed", unsure: true, message: "X: Schedule was pressed but the post box is still open." }));
  assert.deepEqual([last.action, last.unsure], ["handed", "X: Schedule was pressed but the post box is still open."]);
  ({ last } = await handing(async () => ({ state: "signin", message: "Sign in" }), { postId: 7 }));
  assert.deepEqual([last.action, last.unsure, last.note], ["handed", "", "mine"], "the planned row it came from is planned again");
  let got = await handing(async () => { throw new Error("no Chrome"); });
  assert.deepEqual([got.r.threw, got.last.unsure], ["no Chrome", ""]);
  got = await handing(async (step) => { step(6); step(1); throw new Error("the line dropped"); });
  assert.match(got.last.unsure, /X did not say/, "stage 6 is the press: from there on it may stand");
});

test("every 'may not have been scheduled' says so to the posting log too", () => {
  const src = readFileSync(new URL("../server/helper.mjs", import.meta.url), "utf8");
  const lines = src.split("\n").filter((l) => /may not have been scheduled|probably not go out/.test(l));
  assert.ok(lines.length >= 7);
  for (const l of lines) assert.match(l, /return unsure\(/, l.trim().slice(0, 100));
});

test("a network's own browser is read only from an address on this computer", () => {
  const env = { STUDIO_BROWSER_TIKTOK: "http://127.0.0.1:9444/", STUDIO_BROWSER_X: "http://192.168.1.9:9222", STUDIO_BROWSER_LINE_OA: "http://localhost:9333", STUDIO_BROWSER_LINKEDIN: "http://127.0.0.1:9222@evil:80" };
  assert.deepEqual(ownBrowsers((k) => env[k]), { tiktok: "http://127.0.0.1:9444", "line-oa": "http://localhost:9333" });
  assert.deepEqual(ownBrowsers(() => ""), {});
});

test("TikTok: another account than the project's is refused by name", () => {
  assert.equal(wrongTikTok("@cafe.yama", "@Cafe.Yama"), "");
  assert.equal(wrongTikTok("cafe.yama", "@cafe.yama"), "");
  assert.equal(wrongTikTok("", "@other"), "", "no account named: nothing to compare");
  assert.match(wrongTikTok("@cafe.yama", "@cafeyama"), /signed in as @cafeyama, and this project posts to @cafe\.yama/);
  assert.match(wrongTikTok("@cafe.yama", ""), /did not show which account/);
});

test("TikTok: a booking is found by its real time, with or without the zone, and never by a look-alike date", () => {
  const now = new Date("2026-12-31T00:00:00Z"), at = "2027-01-06T19:00+09:00";
  const is = (text, zone = "Asia/Tokyo") => tiktokRowAt(text, at, zone, now);
  assert.equal(is("DJ 2027年1月6日 午後7:00 誰でも 0 0 0"), true, "read in Japan: no zone shown");
  assert.equal(is("DJ 2027年1月6日 午後7:00 (GMT+9) Tokyo", "Asia/Singapore"), true, "read elsewhere: the zone it was booked in");
  assert.equal(is("DJ 2027年1月6日 午後6:00 (GMT+8) Singapore", "Asia/Singapore"), true);
  assert.equal(is("DJ 2027年1月6日 午後6:00", "Asia/Singapore"), true);
  assert.equal(is("DJ 2027年1月6日 午後7:00", "Asia/Singapore"), false, "an hour off");
  assert.equal(is("11月6日 午後7:00"), false, "11月6日 holds 1月6日");
  assert.equal(is("1月6日 午後7:00"), false, "this year's January is long past");
  assert.equal(is("2027年1月6日 午前7:00"), false);
  assert.equal(is("no date here"), false);
  assert.equal(tiktokRowAt("12月31日 午後7:00", "2026-12-31T19:00+09:00", "Asia/Tokyo", now), true);
  assert.equal(tiktokRowAt("12月31日 午後12:00", "2026-12-31T12:00+09:00", "Asia/Tokyo", now), true, "noon");
});

test("a booked time names the clock of the browser that was used, and only when it differs", () => {
  const at = "2026-12-31T12:00+09:00";
  assert.equal(onSite(at, "12:00", "Asia/Tokyo"), "2026-12-31 12:00 JST");
  assert.equal(onSite(at, "11:00", "Asia/Singapore"), "2026-12-31 12:00 JST (the site shows 11:00, its browser's clock)");
});

test("TikTok: its list is read to the end, though only a few rows are in the page at a time", async () => {
  const list = (n, fetched = n) => { let top = 0, have = fetched; return async (down) => {
    const rows = Array.from({ length: n }, (_, i) => ({ id: String(i), text: `row ${i}` })).slice(top, Math.min(have, top + 8)), from = top;
    if (down) { top = Math.min(top + 5, Math.max(0, have - 8)); if (top === from) have = n; }  // at the end the older rows are fetched
    return { rows, end: top === from };
  }; };
  const pause = async () => {}, named = (n) => () => ({ ended: true, ids: new Set(Array.from({ length: n }, (_, i) => String(i))) });
  const all = await tiktokRows(list(24), { pause, heard: named(24) });
  assert.deepEqual([all.all.size, all.whole], [24, true]);
  assert.equal((await tiktokRows(list(40, 20), { pause, heard: named(40) })).all.size, 40, "rows that are fetched only at the end");
  assert.deepEqual([...(await tiktokRows(list(3), { pause, heard: named(3) })).all.keys()], ["0", "1", "2"]);
  const found = await tiktokRows(list(24), { until: "17", pause });
  assert.equal(found.all.has("17"), true); assert.equal(found.whole, false);
  assert.equal((await tiktokRows(list(500), { steps: 4, pause, heard: named(500) })).whole, false, "not to the end: never called gone");
  assert.equal((await tiktokRows(async () => ({ rows: [], end: true }), { pause })).all.size, 0);
});

test("TikTok: a slow list is not the end of the list: only TikTok's own word and every post it named are", async () => {
  // 40 posts, 20 there at first; the older ones come some looks after the end was reached.
  const slow = (late) => { let top = 0, k = 0, rest = Infinity; const have = () => (k >= rest ? 40 : 20); return { look: async (down) => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ id: String(i), text: `row ${i}` })).slice(top, Math.min(have(), top + 8)), from = top;
    if (down) { k++; top = Math.min(top + 5, have() - 8); if (top === from && rest === Infinity) rest = k + late; }
    return { rows, end: top === from };
  }, heard: () => ({ ended: k >= rest, ids: new Set(Array.from({ length: have() }, (_, i) => String(i))) }) }; };
  const pause = async () => {};
  for (const late of [1, 3, 6, 30]) { const s = slow(late), got = await tiktokRows(s.look, { pause, heard: s.heard }); assert.deepEqual([late, got.all.size, got.whole], [late, 40, true]); }
  const never = slow(1e6), got = await tiktokRows(never.look, { pause, heard: never.heard });
  assert.deepEqual([got.all.size, got.whole], [20, false], "older posts never came: not whole, so nothing is called gone");
  assert.equal((await tiktokRows(async () => ({ rows: [{ id: "1", text: "" }], end: true }), { pause })).whole, false, "TikTok said nothing");
  assert.equal((await tiktokRows(async () => ({ rows: [{ id: "1", text: "" }], end: true }), { pause, heard: () => ({ ended: true, ids: new Set(["1", "2"]) }) })).whole, false, "a post it named was not seen");
});

test("TikTok: what its list says is heard, and the question for the newest post alone is not the list", async () => {
  /** @type {any} */ let on; const h = tiktokHeard({ on: (_, f) => { on = f; } });
  const say = (ask, answer, url = "https://www.tiktok.com/tiktok/creator/manage/item_list/v1/?a=1") => on({ url: () => url, request: () => ({ postData: () => JSON.stringify(ask) }), json: async () => answer });
  await say({ cursor: 0, size: 1 }, { item_list: [{ item_id: "9" }], has_more: false });
  assert.deepEqual([h.heard().ended, h.heard().ids.size], [false, 0]);
  await say({ cursor: 0, size: 50 }, { item_list: [{ item_id: "1" }, { item_id: "2" }], has_more: true });
  assert.deepEqual([h.heard().ended, [...h.heard().ids]], [false, ["1", "2"]]);
  await say({ cursor: 50, size: 50 }, { item_list: [{ item_id: "3" }], has_more: false });
  await say({ cursor: 0, size: 50 }, { item_list: [{ item_id: "1" }], has_more: true });
  assert.deepEqual([h.heard().ended, h.heard().ids.size], [true, 3], "it asks again every few seconds from the start");
  h.forget(); assert.deepEqual([h.heard().ended, h.heard().ids.size], [false, 0]);
});
