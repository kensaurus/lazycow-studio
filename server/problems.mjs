/**
 * FILE: server/problems.mjs
 * PURPOSE: What went wrong, kept until it is fixed. The bell's notes pass by (a page that was closed never sees them);
 *          a problem stays in <STUDIO_HOME>/problems.json and in the page's Problems list until its cause is gone.
 * OVERVIEW: findProblems() looks at the studio's data as it is now (bookings, approvals, long videos, sign-ins) and
 *           returns what is wrong; it is pure and tested. readErrors() reads the numbers collector's own files for the
 *           last sign-in error of each network (no new request), for the "signed out" check. A store merges those with one-off events (a version that could not be
 *           used, a project switch), keeps first/last seen, drops a checked problem once its cause is gone, and lets a
 *           person dismiss what may be dismissed.
 * ALERTS: a post that did not go out and a sign-in that ends carry `alert` {event, network, at, reel?}: server/notify.mjs
 *         tells the person about those away from the computer, without looking a second time.
 * LEVELS: red = broken: something will not happen (a post, a render) until it is fixed, or is about to; amber = it
 *         will become a problem (a sign-in that ends in two weeks) or happens worse than it could; info = worth
 *         knowing. A red problem about the future cannot be dismissed, only fixed (a sign-in, red or amber, neither).
 * Found 13 Nov: a reel left unapproved by a failed "Use the new version", 13 long videos that repeated days, and a
 * project switch, all of which the studio never showed.
 */
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { maybeOut } from "./helper.mjs";
import { netName as shortName } from "./networks.mjs";

const RANK = { red: 0, amber: 1, info: 2 };
const SENT = new Set(["scheduled", "queued", "planned"]);
const MISSED = new Set(["failed", "missed", "missing"]);  // "missing": booked, but not seen live hours later (py/studio/live.py)
const HOLDS = new Set(["scheduled", "queued", "posted"]);  // a booking made again after a miss that still stands (or went out)
const netName = (n) => (n === "instagram-story" || n === "photo-story" ? "Instagram Stories" : shortName(n));
// Where a person checks a post with their own eyes, per network (the post's own link wins when the studio has one).
const IG = "https://www.instagram.com/";
const LOOK = { instagram: IG, "instagram-story": IG, "photo-story": IG, "photo-facebook": "https://www.facebook.com/", "photo-bluesky": "https://bsky.app/profile/me", pinterest: "https://www.pinterest.com/", bluesky: "https://bsky.app/profile/me", gbp: "https://business.google.com/locations", x: "https://x.com/compose/post/unsent/scheduled",
  tiktok: "https://www.tiktok.com/tiktokstudio/content", linkedin: "https://www.linkedin.com/feed/", "line-oa": "https://manager.line.biz/",
  facebook: "https://business.facebook.com/latest/content_calendar", youtube: "https://studio.youtube.com/" };
// Where to see why a network shows nobody the posts.
const REACH = { tiktok: { label: "Open TikTok Studio", href: "https://www.tiktok.com/tiktokstudio" },
  facebook: { label: "Open Meta Business Suite insights", href: "https://business.facebook.com/latest/insights/" },
  bluesky: { label: "Open your Bluesky profile", href: "https://bsky.app/profile/me" },
  x: { label: "Open X analytics", href: "https://x.com/i/account_analytics" } };
const DAY = 86400e3;

/* Times are the audience's (STUDIO_TZ), like every booking on the page: a 21:00 booking in Japan read "20:00" here on a
   computer in Singapore (BL-171). Empty = this computer's zone. */
let zone;
export const setZone = (tz) => {
  zone = undefined;
  try { if (tz) { new Intl.DateTimeFormat("en", { timeZone: tz }); zone = tz; } } catch { /* a mistyped zone in .env: this computer's */ }
};
const when = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleString("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : String(iso || "");
};
/* The same in Japanese: every problem carries `ja` {title, detail, fix, also} and the page shows it when it is in Japanese. */
const whenJa = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleString("ja-JP", { timeZone: zone, month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit" }) : String(iso || "");
};
const REACH_JA = { tiktok: "TikTok Studioを開く", facebook: "Meta Business Suiteのインサイトを開く", bluesky: "Blueskyのプロフィールを開く", x: "Xのアナリティクスを開く" };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const listNums = (ns) => (ns.length <= 1 ? String(ns[0] ?? "") : `${ns.slice(0, -1).join(", ")} and ${ns[ns.length - 1]}`);

/** A reel's review status, as approvalRefusal reads it: "story-<slug>" first, then the bare slug. */
function statusOf(reviews, slug) {
  const row = reviews.find((r) => r?.slug === `story-${slug}`) || reviews.find((r) => r?.slug === slug);
  return row ? row.status : null;
}

/**
 * Booked, but the reel is not approved. A post the studio sends itself waits (`waits`); one that is booked on the network
 * goes out there with the video it was booked with (`old`: a reel that was changed since shows its old version); a reminder
 * is the person's own (`hand`). The soonest first. late: its time has passed and it still waits (up to 14 days). Long
 * videos and photo posts have no such review: a photo post's gate is the face check at booking (py/studio/stills.py).
 * @returns {{slug: string, status: string|null, days: number, late: boolean, posts: {id: number, network: string, at: string, what: string}[]}[]}
 */
export function bookedUnapproved(posts = [], reviews = [], now = Date.now()) {
  const bySlug = new Map();
  for (const p of posts) {
    const t = Date.parse(p.at), what = { scheduled: "old", queued: "waits", planned: "hand" }[p.status];
    if (!what || !(t > (what === "waits" ? now - 14 * DAY : now)) || /^vlog-/.test(p.slug || "") || /^photo-/.test(p.network) || p.network === "all") continue;
    const slug = String(p.slug || "").replace(/^story-/, "");
    (bySlug.get(slug) || bySlug.set(slug, []).get(slug)).push({ id: p.id, network: p.network, at: p.at, what });
  }
  const out = [];
  for (const [slug, list] of bySlug) {
    const status = statusOf(reviews, slug);
    if (status === "approved") continue;
    list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const left = Date.parse(list[0].at) - now;
    out.push({ slug, status, days: Math.max(0, Math.floor(left / DAY)), late: left <= 0, posts: list });
  }
  return out.sort((a, b) => Date.parse(a.posts[0].at) - Date.parse(b.posts[0].at));
}
const inDays = (n) => (n < 1 ? "within a day" : n === 1 ? "in 1 day" : `in ${n} days`), inDaysJa = (n) => (n < 1 ? "24時間以内" : `あと${n}日`);
const netsOf = (list, what) => [...new Set(list.filter((p) => p.what === what).map((p) => netName(p.network)))];

/**
 * The problems that are true now. posts: /api/posts rows; reviews: review-list rows; parts: /api/vlogs parts.
 * Returns [{ id, level, title, detail, fix: { label, href }, dismissable }].
 */
/* AI helpers by name (the same words as the Workflow page). */
const CAP = { voice: ["Voice-over", "ナレーション"], music: ["Music", "音楽"], sfx: ["Natural sound", "環境音"], upscale: ["Sharpen", "高画質化"],
  slowmo: ["Slow motion", "スローモーション"], img2video: ["Moving photo", "写真を動かす"], "bg-cut": ["Cut-out", "切り抜き"], llm: ["Writing help", "文章の手伝い"], vision: ["AI review", "AIチェック"] };
const capList = (caps, ja) => (caps || []).map((c) => (CAP[c] || [c, c])[ja ? 1 : 0]).join(ja ? "、" : ", ");
const nList = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** The helper's own "not found" note (server/helper.mjs notFoundWords) in Japanese; a person's words stay as they are. */
export const missedNoteJa = (note) => note.replace(/not found (\d\d\/\d\d \d\d:\d\d): [^:]+: the post was not found on its page/g, "$1に確認：ページに見つかりません")
  .replace(/: nothing of ([\d-]+), only of ([\d, -]+\d)/g, "。$1の投稿はなく、あるのは$2").replace(/\. It shows posts of ([\d, -]+\d)/g, "。あるのは$1");

/**
 * An AI service that is out of credit or whose key is refused, from py/studio/fallback.py's health view (problems):
 * amber when every block that uses it has a backup that takes over, red when some have none. Fixed, not dismissed:
 * "Try X again" (fix.action) clears the mark; "Top up" (also) opens the service's billing page.
 */
export function aiHealthProblems(health) {
  const out = [];
  for (const p of health?.problems || []) {
    const credit = p.kind === "out_of_credit", name = p.name || p.provider, red = p.level === "red";
    const used = (p.switched || []).map((s) => `${s.n} job${s.n === 1 ? "" : "s"} used ${s.name}`), usedJa = (p.switched || []).map((s) => `${s.n}件を${s.name}で`);
    const backups = (health?.providers || []).filter((x) => (p.backups || []).includes(x.id)).map((x) => x.name);
    const what = credit ? "is out of credit" : "did not accept its key", whatJa = credit ? "のクレジットがなくなりました" : "のキーが受け付けられませんでした";
    const title = red ? `${name} ${what} and no other service is set up for ${capList(p.noBackup, false)}`
      : used.length ? `${name} ${what}, so ${nList(used)} instead` : `${name} ${what}: ${nList(backups) || "a backup service"} takes over`;
    const titleJa = red ? `${name}${whatJa}。${capList(p.noBackup, true)}にはほかのサービスがありません`
      : usedJa.length ? `${name}${whatJa}。代わりに${usedJa.join("、")}作りました` : `${name}${whatJa}。${backups.join("、") || "予備のサービス"}が代わりに動きます`;
    const until = credit && p.until ? new Date(p.until * 1000) : null;
    const hm = (L) => until.toLocaleTimeString(L, { timeZone: zone, hour: "2-digit", minute: "2-digit" });
    const detail = `${capList(p.caps, false)} ${p.caps?.length === 1 ? "uses" : "use"} ${name}. ${red ? `Until it is back, ${capList(p.noBackup, false)} will not run: choose another service for them, give one a key, or turn them off on Settings › AI › AI helpers${(p.noBackup || []).includes("voice") ? " (Voice-over switches only when you turn it on, because another service changes the voice)" : ""}.` : "Every block that uses it goes straight to its backup."} ${credit ? `${name} is asked first again ${until ? `after ${hm("en-GB")}` : "later"}, or now with Try again.` : "Paste a fresh key on Settings › AI; the studio asks it again once the key changes."}`;
    const detailJa = `${capList(p.caps, true)}は${name}を使っています。${red ? `戻るまで${capList(p.noBackup, true)}は動きません。設定 › AI › AIの手伝いで、ほかのサービスを選ぶ、キーを入れる、またはオフにしてください${(p.noBackup || []).includes("voice") ? "（ナレーションは声が変わるので、自分でオンにしたときだけ切り替わります）" : ""}。` : "使っているブロックはすべて、そのまま予備のサービスで動きます。"}${credit ? `${until ? `${hm("ja-JP")}以降は` : "しばらくしたら"}また${name}を先に使います。「もう一度試す」ですぐ戻すこともできます。` : "設定 › AIで新しいキーを貼ってください。キーが変わると、また使います。"}`;
    // Red: some blocks have no other service, so "try again" leads nowhere. Send the person to AI helpers, where each
    // held-up block can be switched, given a key or turned off (21 Nov: fal ran dry and the strip only offered a retry).
    out.push({
      id: `ai:${p.provider}`, level: red ? "red" : "amber", title, detail,
      fix: red ? { label: "Choose another service", href: "#/keys/blocks" }
        : { label: `Try ${name} again`, href: "#/keys/blocks", action: { ai: "retry", provider: p.provider } },
      ...(p.billing ? { also: { label: credit ? "Top up" : `Open ${name}`, href: p.billing } } : {}),
      dismissable: false,
      ja: { title: titleJa, detail: detailJa, fix: red ? "ほかのサービスを選ぶ" : `${name}をもう一度試す`, ...(p.billing ? { also: credit ? "チャージする" : `${name}を開く` } : {}) },
    });
  }
  return out;
}

/**
 * Networks that show nobody the posts, by the planner's own rule (perf.reach `stalled`: 3+ measured posts, 2+ days out,
 * all at nothing, on the account in use now). One source, so Needs you and Plan posts never disagree (24 Nov: Needs you
 * said TikTok was unseen while planning kept booking it, and the 0s were on an account deleted that day).
 */
// What to check first when one network stops showing posts that it used to show.
const QUIET_HINT = {
  facebook: { en: "If your Meta app is still in development (developers.facebook.com › My apps shows its Mode), reels it posts can reach only the app's own people: open the app, press Publish, and check it says Mode: Live. Then compare one reel posted from the Facebook app by hand.",
    ja: "Metaアプリがまだ開発モードなら（developers.facebook.com › マイアプリ にモードが出ます）、そのアプリから投稿したリールはアプリの関係者にしか届かないことがあります。アプリを開いて「公開」を押し、モードが「ライブ」になったか確かめてください。そのあと、Facebookアプリから手で1本投稿して比べてください。",
    fix: { label: "Open my Meta apps", href: "https://developers.facebook.com/apps/" }, fixJa: "Metaのマイアプリを開く" },
  tiktok: { en: "TikTok shows a video first to people near where it was posted from: post one from the TikTok app on a phone in your own country and compare.",
    ja: "TikTokは、投稿した場所の近くの人に先に見せます。自分の国でスマホのTikTokアプリから1本投稿して比べてください。" },
};

const FAMILY = { "instagram-story": "instagram", "photo-story": "instagram", "photo-facebook": "facebook", "photo-bluesky": "bluesky" };
const SILENT_DAYS = 14, BLIND_POSTS = 5;
/**
 * A network that posts went to and where nothing has gone out for two weeks, with nothing booked: why, and what to press.
 * 30 Dec 2026: TikTok was taken out of the plan on 27 Nov and nobody asked again for five weeks (the owner did); X, which a
 * person posts by hand, had been silent for 20 days. A stop on purpose is dismissed, and asked about again after 30 days.
 * nets: {id: {off, hand, api}} (Accounts; api: the studio could send it once it is connected), plan: {on, networks}, told: networks another line speaks about already.
 */
const dayShort = (at, l) => new Date(at).toLocaleDateString(l, { day: "numeric", month: "short", timeZone: zone });
export function silentProblems(posts = [], { nets = {}, plan = {}, told = [] } = {}, now = Date.now()) {
  const seen = {};
  for (const p of posts) {
    const n = FAMILY[p.network] || p.network, at = Date.parse(p.at), s = (seen[n] ||= { out: 0, last: 0, next: false });
    if (!Number.isFinite(at)) continue;
    // (a booking past its time counts too: where nobody reads the network it is never marked "posted")
    if ((p.status === "posted" || p.status === "scheduled") && at <= now && now - at < 120 * DAY) { s.out++; s.last = Math.max(s.last, at); }
    if (SENT.has(p.status) && at > now) s.next = true;
  }
  return Object.entries(seen).filter(([n, s]) => s.out >= 3 && !s.next && now - s.last >= SILENT_DAYS * DAY && !told.includes(n)).map(([n, s]) => {
    const name = netName(n), c = nets[n] || {}, day = new Date(s.last).toISOString();
    const [en, ja, label, labelJa, href] = c.off ? [`${name} is switched off in Accounts.`, `${name}はアカウントの設定でオフになっています。`, "Open Accounts", "アカウントを開く", "#/accounts"]
      : c.hand && c.api ? [`You post ${name} yourself. The studio can do it through ${name}'s paid service, once you connect it.`, `${name}は自分で投稿する設定です。${name}の有料サービスにつなぐと、スタジオから投稿できます。`, "Open Accounts", "アカウントを開く", "#/accounts"]
      : c.hand ? [`You post ${name} yourself: the video and its words wait in Post.`, `${name}は自分で投稿する設定です。動画と文章は「投稿」にあります。`, "Open Post", "投稿を開く", "#/posting"]
        : plan.on === false ? ["The daily plan is off, so nothing is booked by itself.", "毎日の自動予約がオフなので、予約は入りません。", "Open Post", "投稿を開く", "#/posting"]
          : !(plan.networks || []).includes(n) ? [`The daily plan leaves ${name} out.`, `毎日の自動予約に${name}が入っていません。`, "Open Post", "投稿を開く", "#/posting"]
            : [`The daily plan found no video for ${name}.`, `毎日の自動予約で、${name}に出せる動画がありませんでした。`, "Open Review", "確認を開く", "#/review"];
    // net, row: the same in a few words, for the network's empty row in the week (16-lanes.js).
    const last = [`last post ${dayShort(s.last, "en-GB")}`, `最後の投稿は${dayShort(s.last, "ja-JP")}`];
    const row = c.off ? ["Switched off in Accounts", "アカウントの設定でオフ"] : c.hand ? ["You post here yourself", "自分で投稿する設定"] : plan.on === false ? ["The daily plan is off", "毎日の自動予約がオフ"]
      : !(plan.networks || []).includes(n) ? ["Not in the daily plan", "毎日の自動予約に入っていません"] : ["No approved video fits", "出せる承認済みの動画がありません"];
    return { id: `silent:${n}`, net: n, row: { en: `${row[0]} · ${last[0]}`, ja: `${row[1]}・${last[1]}` }, level: "amber", group: "posting", title: `Nothing goes out on ${name}`,
      detail: `The last post was on ${when(day)}, and none is booked. ${en} Start again, or press Dismiss if you stopped on purpose: the studio asks again in 30 days.`,
      fix: { label, href }, dismissable: true, again: 30,
      ja: { title: `${name}に投稿していません`, detail: `最後の投稿は${whenJa(day)}で、予約もありません。${ja}再開するか、わざと止めている場合は「閉じる」を押してください。30日後にもう一度お知らせします。`, fix: labelJa } };
  });
}
/** Networks the studio posts to without ever reading a number back: nobody can tell whether those posts work. */
export function blindProblems(reach) {
  const nets = (reach?.networks || []).filter((v) => !v.measured && v.out >= BLIND_POSTS).map((v) => v.network);
  if (!nets.length) return [];
  const names = nets.map(netName);
  return [{ id: `blind:${nets.join("+")}`, level: "info", group: "numbers", title: `No numbers come back from ${names.join(" and ")}`,
    detail: "The studio posts there but does not read the views or clicks, so it cannot tell you whether these posts work. Look at the network's own numbers once a month.",
    fix: { label: "See the numbers", href: "#/results" }, dismissable: true, again: 30,
    ja: { title: `${names.join("と")}の数字が届いていません`, detail: "投稿はしていますが、再生やクリックを読んでいないため、効果が分かりません。月に1度、そのサービスの画面で数字を確かめてください。", fix: "数字を見る" } }];
}

export function reachProblems(reach, { paused = true } = {}) {
  const out = [];
  for (const v of reach?.networks || []) {
    if (!v?.stalled && v?.quiet?.posts >= 3 && !v?.unearned?.posts) {  // paused by earn-your-place: that line says so instead
      // Went quiet (perf.reach "quiet"): the latest posts got nothing although earlier ones were seen. Not paused:
      // the next post is how to tell whether a fix worked.
      const n = v.network, name = netName(n), k = v.quiet.posts, h = QUIET_HINT[n] || {};
      const metric = v.hasViews === false ? "likes, reposts or replies" : "views", metricJa = v.hasViews === false ? "いいね・リポスト・返信" : "再生";
      out.push({
        id: `quiet:${n}`, level: "amber", group: "numbers",
        title: `${name} stopped showing your posts`,
        detail: `Your last ${k} ${name} posts (since ${when(v.quiet.since)}) have 0 ${metric}, although earlier ones were seen. That is the account or the way posts reach it, not the reels. ${h.en || `Check the account on ${name} and compare its own numbers.`}`,
        fix: h.fix || { label: "See the numbers", href: "#/results" }, ...(REACH[n] ? { also: REACH[n] } : {}), dismissable: true,
        ja: { title: `${name}が投稿を表示しなくなりました`,
          detail: `${name}の最近の投稿${k}件（${whenJa(v.quiet.since)}以降）は、どれも${metricJa}が0です。それより前の投稿は見られていました。リールではなく、アカウントか届け方の問題です。${h.ja || `${name}でアカウントを確かめ、そちらの数字と比べてください。`}`,
          fix: h.fixJa || "数字を見る", ...(REACH_JA[n] ? { also: REACH_JA[n] } : {}) },
      });
      continue;
    }
    if (!v?.stalled && v?.unearned?.posts) {
      // Earn your place (perf.reach "unearned", 30 Nov 2026): ten posts in a month that reached almost no one. Paused.
      // Without a view count nobody knows how many it reached: only that nobody reacted.
      const n = v.network, name = netName(n), u = v.unearned, views = u.metric === "views", again = v.again ? [dayShort(Date.parse(v.again), "en-GB"), dayShort(Date.parse(v.again), "ja-JP")] : null;
      const what = views ? `Almost nobody watches on ${name}` : `Almost nobody reacted on ${name}`, whatJa = views ? `${name}ではほとんど見られていません` : `${name}では反応がほとんどありません`;
      const unseen = views ? ["", ""] : [`The studio cannot read views there: ${name}'s own page shows them. `, `${name}の再生数はスタジオから読めません。${name}の画面で確かめられます。`];
      out.push({
        id: `earn:${n}`, net: n, level: "amber", group: "numbers",
        ...(paused ? { row: { en: `Paused: ${views ? "almost no views" : "nobody reacted"}${again ? ` · tries again ${again[0]}` : ""}`, ja: `休止中：${views ? "ほとんど再生なし" : "反応なし"}${again ? `・${again[1]}から再開` : ""}` } } : {}),
        title: paused ? `${what}: booking it is paused` : what,
        detail: `${u.posts} ${name} posts in ${u.days} days got about ${u.perPost} ${views ? "views" : "likes, saves or replies"} each. ${unseen[0]}${paused ? `Plan posts books no new ${name} posts for now and tries again ${again ? `from ${again[0]}` : `when fewer than 10 are in the last ${u.days} days`} (posts already booked stay). ` : ""}Your time goes further on the networks that show your reels; post here by hand when you have something made for it.`,
        fix: { label: "See the numbers", href: "#/results" }, dismissable: true,
        ja: { title: paused ? `${whatJa}：予約を止めています` : whatJa,
          detail: `${name}の投稿${u.posts}件（${u.days}日間）は、1件あたり約${u.perPost}${views ? "再生" : "件のいいね・保存・返信"}でした。${unseen[1]}${paused ? `いまは自動の予約で${name}に新しい投稿を入れません。${again ? `${again[1]}から` : `直近${u.days}日の投稿が10件を下回ったら`}、また試します（予約済みはそのまま）。` : ""}リールが届いているSNSに時間を使い、${name}にはそこ向けのものがあるときに手で投稿してください。`,
          fix: "数字を見る" },
      });
      continue;
    }
    if (!v?.stalled && v?.mostly) {  // most posts at 0 although one or two were seen (perf.reach "mostly", 30 Dec 2026: TikTok)
      const n = v.network, name = netName(n), { posts: all, zero } = v.mostly, h = QUIET_HINT[n] || {};
      out.push({
        id: `mostly:${n}`, level: "amber", group: "numbers",
        title: `${name} shows almost none of your posts`,
        detail: `${zero} of your ${all} ${name} posts have 0 views. Zero means the network did not hand them out, not that people skipped them. ${h.en || `Check the account on ${name} for a restriction.`}`,
        fix: { label: "See the numbers", href: "#/results" }, ...(REACH[n] ? { also: REACH[n] } : {}), dismissable: true, again: 30,
        ja: { title: `${name}は投稿をほとんど表示していません`, detail: `${name}の投稿${all}件のうち${zero}件は再生が0です。0は、飛ばされたのではなく、配信されていないという意味です。${h.ja || `${name}でアカウントの制限を確かめてください。`}`,
          fix: "数字を見る", ...(REACH_JA[n] ? { also: REACH_JA[n] } : {}) },
      });
      continue;
    }
    if (!v?.stalled) continue;
    const n = v.network, name = netName(n), m = Number(v.measured) || 0;
    const metric = v.hasViews === false ? "likes, reposts or replies" : "views", metricJa = v.hasViews === false ? "いいね・リポスト・返信" : "再生";
    const fresh = v.accountSince ? ` on the account in use since ${when(v.accountSince)}` : "", freshJa = v.accountSince ? `（${whenJa(v.accountSince)}からのアカウント）` : "";
    out.push({
      id: `reach:${n}`, level: "amber", group: "numbers",
      title: paused ? `${name} is not showing your posts: booking it is paused` : `${name} is not showing your posts`,
      detail: `All ${m} ${name} posts measured${fresh} have 0 ${metric}, the oldest ${Math.round((Number(v.oldestH) || 0) / 24)} days out. A new account, a restricted account or a missing profile often does this; so can a number the studio cannot read. ${paused ? `Plan posts books no new ${name} posts until one is seen (posts already booked stay). ` : ""}Check the account on ${name} and compare its own numbers.`,
      fix: { label: "See the numbers", href: "#/results" }, ...(REACH[n] ? { also: REACH[n] } : {}), dismissable: true,
      ja: { title: paused ? `${name}が投稿を表示していません：予約を止めています` : `${name}が投稿を表示していません`,
        detail: `計測した${name}の投稿${m}件${freshJa}は、どれも${metricJa}が0です（いちばん古いものは${Math.round((Number(v.oldestH) || 0) / 24)}日前）。新しいアカウント、制限されたアカウント、プロフィールが未設定のときによく起きます。スタジオが数字を読めていない場合もあります。${paused ? `1件でも見られるまで、自動の予約は${name}に新しい投稿を入れません（予約済みはそのまま）。` : ""}${name}でアカウントを確かめ、そちらの数字と比べてください。`,
        fix: "数字を見る", ...(REACH_JA[n] ? { also: REACH_JA[n] } : {}) },
    });
  }
  return out;
}

/* Jobs that read numbers (views, likes): when one stops, nothing you made is affected and nothing fails to post;
   the numbers wait for the next read. Their own group ("Numbers") and fix, not "Making stopped" with a render fix
   (24 Nov: "Reading view numbers did not finish" said "Open the reel and press Save & render again"). */
export const isNumbersJob = (slug = "") => /^(helper-perf|perf)(-|$)/.test(String(slug));
/** Your Chrome is signed out of a network: one thing to do, not a job that "did not finish" (27 Dec 2026: LINE, 14 times in a day).
    A line per network, so it neither hides a network that could not be read nor goes when only another one was read. */
export function signedOutProblem(network, name) {
  return {
    id: `job:helper-perf-signin-${network}`, level: "amber", group: "numbers",
    title: `Your Chrome is signed out of ${name}`,
    detail: `Sign in to ${name} in your Chrome. Until then the studio cannot check there whether your posts went out. What is booked there stays booked.`,
    fix: { label: "Sign in", href: "#/accounts" }, also: { label: "See the log", href: "#/log/activity" }, dismissable: true,
    ja: { title: `Chromeで${name}からサインアウトしています`, detail: `Chromeで${name}にサインインしてください。それまでは、投稿が出たかどうかをスタジオが確かめられません。予約済みの投稿はそのまま残ります。`, fix: "サインインする", also: "ログを見る" },
  };
}
/** The problem for a numbers job that ended in an error: amber (only numbers are late), see the log, check the Chrome link. */
export function numbersJobProblem(slug, { detail = "", detailJa = "" } = {}) {
  const chrome = slug === "helper-perf";
  return {
    id: `job:${slug}`, level: "amber", group: "numbers",
    title: chrome ? "Reading view numbers in your Chrome did not finish" : "Reading the numbers did not finish",
    detail: `${detail ? `${detail} ` : ""}Nothing you made or booked is affected: the numbers are read again next hour.${chrome ? " They are read in your Chrome, so keep it open with the helper linked (Settings › Accounts)." : ""}`.trim(),
    fix: { label: "See the log", href: "#/log/activity" },
    ...(chrome ? { also: { label: "Check the Chrome link", href: "#/accounts" } } : {}),
    dismissable: true,
    ja: { title: chrome ? "Chromeでの再生数の読み取りが終わりませんでした" : "数字の読み取りが終わりませんでした",
      detail: `${detailJa || detail ? `${detailJa || detail} ` : ""}作ったものや予約には影響ありません。数字は次の1時間でまた読みます。${chrome ? "読み取りはChromeで行うので、ヘルパーをつないだまま開いておいてください（設定 › アカウント）。" : ""}`.trim(),
      fix: "ログを見る", ...(chrome ? { also: "Chromeとのつながりを確かめる" } : {}) },
  };
}

/** A post to one network that ended in an error: which video, where, why, and what to do. swap: a booking was to get the new video. */
export function postJobProblem(slug, { title, name, reason = "", swap = false }) {
  const why = String(reason).replace(/^\w*(?:Error|Exception): /, "").trim() || "It stopped with an error.";
  const away = /not connected|sign(?:ed)? ?(?:in|out)|unauthori[sz]ed|invalid_grant|token.*(?:expired|revoked)|\b401\b/i.test(why);
  const next = `${swap ? "The booking is still there, with the old video. " : ""}${away ? `Connect ${name} under Settings › Accounts.` : "The log has the details."}${swap ? " The swap is tried again by itself, at most 3 times." : ""}`;
  const nextJa = `${swap ? "予約は前の動画のまま残っています。" : ""}${away ? `設定 › アカウントで${name}をつないでください。` : "くわしくはログにあります。"}${swap ? "差し替えは自動でやり直します（3回まで）。" : ""}`;
  return {
    id: `job:${slug}`, level: "red", dismissable: true,
    title: swap ? `“${title}” is not swapped on ${name} yet` : `“${title}” did not go to ${name}`,
    detail: `${why.replace(/[.。]?$/, ".")} ${next}`.slice(0, 400),
    fix: away ? { label: `Connect ${name}`, href: "#/accounts" } : { label: "See the log", href: "#/log/activity" },
    ja: { title: swap ? `「${title}」は${name}でまだ差し替わっていません` : `「${title}」を${name}に送れませんでした`,
      detail: `${away ? `${name}につながっていません。` : `${why.replace(/[.。]?$/, "。")}`}${nextJa}`.slice(0, 400), fix: away ? `${name}をつなぐ` : "ログを見る" },
  };
}

/** Is a backup due? `settings` is <data>/backup.json ({on}), `last` <data>/backup-last.json ({at, ok}). Once in 24 hours; a failed one again after 6. */
export function backupDue(settings = {}, last = {}, now = Date.now()) {
  if (settings.on === false) return false;
  const at = Date.parse(last.at || "");
  if (!Number.isFinite(at) || at > now + 60_000) return true;  // never, or a date from a clock that was wrong
  return now - at >= (last.ok === false ? 6 : 24) * 3600e3;
}

/** The projects whose daily backup is due. `projects`: [{id, dir}], dir = its data folder; `read(dir, name)` one of its JSON
 *  files; `has(dir)` whether there is anything in it yet. An id that is not one (a hand-edited list) is left out. */
export function backupsDue(projects, read, has, now = Date.now()) {
  return projects.filter((p) => /^[a-z0-9-]{1,60}$/.test(p.id) && has(p.dir) && backupDue(read(p.dir, "backup.json"), read(p.dir, "backup-last.json"), now));
}
/** The last backup failed (<data>/backup-last.json with `on`): there until one works or backups are turned off. */
export function backupProblem(backup) {
  if (!backup || backup.on === false || backup.ok !== false) return null;
  return {
    id: "backup", level: "amber", title: "The last backup did not work",
    detail: `${backup.error || "It stopped with an error."} Nothing is lost: the studio's own files are fine. It tries again by itself every few hours.`,
    fix: { label: "Open Backups", href: "#/keys/general" }, dismissable: false,
    ja: { title: "前回のバックアップができませんでした", detail: `${backup.error || "エラーで止まりました。"} 元のデータは無事です。数時間ごとに自動でやり直します。`, fix: "バックアップを開く" },
  };
}

const offsetMin = (tz, now) => {
  try {
    const m = /GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?/.exec(new Intl.DateTimeFormat("en", { timeZone: tz, timeZoneName: "longOffset" }).format(new Date(now)));
    return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2] || 0) * 60 + Number(m[3] || 0)) : null;
  } catch { return null; }
};
/** This computer's clock is not the audience's, and a network that posts through this computer's browser is on (BL-158:
 *  on 27 Nov 2026 TikTok Studio showed a Japanese account's bookings in Singapore time). A country with the same clock is
 *  not a problem. zone: {audience, here, networks}: networks are the ones posted through Chrome on this computer. */
export function zoneProblem(zone, now = Date.now()) {
  if (!zone?.audience || !zone.here || !zone.networks?.length) return null;
  const a = offsetMin(zone.audience, now), h = offsetMin(zone.here, now);
  if (a == null || h == null || a === h) return null;
  const hours = Math.abs(a - h) / 60, names = zone.networks.map(netName), list = names.join(", ");
  return {
    id: "zone", level: "info", title: "This computer's clock is not your audience's",
    detail: `It is on ${zone.here} time, ${hours} h ${h < a ? "behind" : "ahead of"} ${zone.audience}. The studio's own times are right, but ${list} post${names.length === 1 ? "s" : ""} through Chrome here, so the site shows its times in this computer's zone and sees a post coming from here. If a network keeps showing your posts to the wrong country, post there from a phone in your audience's country.`,
    fix: { label: "Open Accounts", href: "#/accounts" }, dismissable: true,
    ja: { title: "このパソコンの時計が、見る人の時間と違います",
      detail: `このパソコンは${zone.here}で、${zone.audience}より${hours}時間${h < a ? "遅れて" : "進んで"}います。スタジオの時刻は正しいままですが、${names.join("・")}はこのパソコンのChromeから投稿するため、サイトにはこのパソコンの時刻が表示され、投稿元もここになります。別の国の人にばかり表示されるときは、見てほしい国にあるスマホから投稿してください。`,
      fix: "アカウントを開く" },
  };
}

/** The catalog or a list of the person's own no longer reads (server/put-back.mjs damaged). */
export function damagedProblems(hurt) {
  const out = [], fix = { label: "Put a backup back", href: "#/keys/general" }, fixJa = "バックアップに戻す";
  if (hurt?.catalog) out.push({
    id: "damaged-catalog", level: "red", title: "The studio's catalog is damaged", dismissable: false, fix,
    detail: "It holds your footage list, approvals, bookings and results. It cannot be read, so pages look empty. Your footage and finished videos are not touched. Press a day under Backups to put that day's copy back.",
    ja: { title: "スタジオのカタログが壊れています", detail: "素材の一覧、承認、予約、結果が入っているファイルが読めないため、ページが空に見えます。素材と完成した動画は無事です。「バックアップ」で日を押すと、その日のコピーに戻せます。", fix: fixJa } });
  else if (hurt?.gone) out.push({
    id: "lost-catalog", level: "red", title: "Your earlier bookings and results are gone", dismissable: true, fix,
    detail: `The last good copy had ${hurt.gone === 1 ? "1 post" : `${hurt.gone} posts`}, and the catalog was made anew since: now it has ${hurt.now || 0}. Your footage and finished videos are not touched. Press a day under Backups to put that day's copy back.`,
    ja: { title: "これまでの予約と結果がなくなっています", detail: `前回の正常なコピーには投稿が${hurt.gone}件ありましたが、その後カタログが新しく作り直され、今は${hurt.now || 0}件です。素材と完成した動画は無事です。「バックアップ」で日を押すと、その日のコピーに戻せます。`, fix: fixJa } });
  if (hurt?.files?.length) { const list = hurt.files.join(", ");
    out.push({
      id: `damaged-files:${list}`, level: "red", title: hurt.files.length === 1 ? `A file of yours is damaged: ${list}` : `${hurt.files.length} files of yours are damaged`, dismissable: false, fix,
      detail: `${hurt.files.length === 1 ? "" : `${list}. `}The studio cannot read it, so what you saved there is missing. Nothing is deleted. Press a day under Backups to put that day's copy back.`,
      ja: { title: hurt.files.length === 1 ? `ファイルが壊れています：${list}` : `${hurt.files.length}個のファイルが壊れています`, detail: `${hurt.files.length === 1 ? "" : `${list}。`}読めないため、そこに保存した内容が表示されません。削除はされていません。「バックアップ」で日を押すと、その日のコピーに戻せます。`, fix: fixJa } }); }
  return out;
}

export function findProblems({ hurt = null, posts = [], reviews = [], parts = [], connections = {}, perf = null, reach = null, aiHealth = null, readErrors = {}, backup = null, zone = null, asks = null, nets = null, plan = null, now = Date.now() } = {}) {
  const out = [...damagedProblems(hurt), hurt?.catalog ? null : backupProblem(backup), zoneProblem(zone, now)].filter(Boolean);
  // 1. Booked, but the reel is not approved (bookedUnapproved): what waits, and what goes out with its old video.
  for (const { slug, days, late, posts: list } of bookedUnapproved(posts, reviews, now)) {
    const first = list[0], old = netsOf(list, "old"), waits = netsOf(list, "waits"), n = list.length;
    out.push({
      id: `unapproved:${slug}`, level: "red",
      title: `${slug} is booked but not approved`,
      detail: `${n} booked post${n === 1 ? "" : "s"}, the ${late ? "first" : "next"} on ${netName(first.network)} at ${when(first.at)} (${late ? "late" : inDays(days)}). `
        + (waits.length ? `${nList(waits)}: ${n === 1 ? "it waits" : "waits"} until you approve it. ` : "") + (old.length ? `${nList(old)}: goes out with the video it was booked with. ` : "")
        + (old.length ? "Watch the video and approve it, then swap the booking for this version." : "Watch the video and approve it: it goes out as booked."),
      fix: { label: "Open the reel", href: `#/reel/${slug}` }, dismissable: false,
      ja: { title: `${slug}は予約済みですが、まだ承認されていません`,
        detail: `予約済みの投稿${n}件、${late ? "最初" : "次"}は${netName(first.network)}で${whenJa(first.at)}（${late ? "時間を過ぎています" : inDaysJa(days)}）。`
          + (waits.length ? `${waits.join("・")}は、承認するまで待ちます。` : "") + (old.length ? `${old.join("・")}は、予約したときの動画のまま公開されます。` : "") + (old.length ? "動画を見て承認し、そのあと予約をこの動画に差し替えてください。" : "動画を見て承認すると、予約どおりに公開されます。"),
        fix: "リールを開く" },
    });
  }
  // 2. Posts that did not go out in the last two weeks, unless the same reel was booked again on the same network and
  //    that booking stands or went out (24 Nov: focus-1108-3 stayed red on Bluesky after it was booked again as row 343).
  // Booked again: for the same time or later, or logged later (a booking refused before its day can be moved to an earlier one).
  const rebooked = (p, o) => o !== p && o.slug === p.slug && o.network === p.network && HOLDS.has(o.status) && (Date.parse(o.at) >= Date.parse(p.at) || Number(o.id) > Number(p.id));
  for (const p of posts) {
    const t = Date.parse(p.at);
    // A booking the network already refused ("failed" before its day: live.refused) shows now, while it can be booked again.
    if (!MISSED.has(p.status) || !(t > now - 14 * DAY) || (t > now && p.status !== "failed")) continue;
    if (posts.some((o) => rebooked(p, o))) continue;
    const maybe = maybeOut(p), photo = /^photo-/.test(p.network), long = /^vlog-\d+$/.test(p.slug), ahead = t > now, missing = maybe || p.status === "missing", look = /^https?:\/\//.test(p.url || "") ? p.url : LOOK[p.network];
    out.push({
      id: `missed:${p.id ?? `${p.slug}:${p.network}:${p.at}`}`, level: "red",
      alert: { event: p.status === "failed" ? "post.failed" : "post.missed", reel: p.slug, network: p.network, at: p.at },
      title: maybe ? `${p.slug} may be ${ahead ? "booked" : "live"} on ${netName(p.network)} already` : missing ? `${p.slug} may not be live on ${netName(p.network)}` : `${p.slug} did not go out on ${netName(p.network)}`,
      detail: missing
        ? maybe ? `${String(p.note).slice(11, 300)} ${long ? 'Look there, then press "It is there" or "It is not there" on Long videos.' : `If it is there, ${ahead ? `press "Scheduled on ${netName(p.network)}" on Posting` : `press "Mark posted" on ${photo ? "Photo posts" : "Posting"}`}; if not, press ${photo ? '"Not there: book again"' : '"It is not there"'} in the same place.`}` : `It was booked for ${when(p.at)}, and the studio has not found it live since${p.note ? ` (${String(p.note).slice(0, 240)})` : ""}. Look on ${netName(p.network)}: if it is there, press "Mark posted" on Posting; if not, book it again.`
        : `It was booked for ${when(p.at)}${p.note ? `: ${String(p.note).slice(0, 160)}` : ""}. Book it again, or post it by hand.`,
      fix: photo ? { label: "Open the photo post", href: `#/reel/${p.slug}` } : long ? { label: "Long videos", href: "#/videos" } : { label: "See the schedule", href: "#/posting" },
      ...(missing && look ? { also: { label: `Look on ${netName(p.network)}`, href: look } } : {}),
      dismissable: true,
      ja: { title: maybe ? `${p.slug}はもう${netName(p.network)}に${ahead ? "予約されて" : "出て"}いるかもしれません` : missing ? `${p.slug}は${netName(p.network)}で公開されていないかもしれません` : `${p.slug}は${netName(p.network)}に投稿されませんでした`,
        detail: missing
          ? maybe ? `${whenJa(p.at)}の投稿は、${netName(p.network)}からの返事が届かず、${ahead ? "予約された" : "公開された"}か分かりません。${netName(p.network)}で確かめて、${long ? "「長い動画」で「ありました」か「ありませんでした」を押してください。" : `${ahead ? `予約されていれば「投稿」で「${netName(p.network)}で予約済み」` : `出ていれば「${photo ? "写真投稿" : "投稿"}」で「投稿済みにする」`}を押し、なければ同じ場所で「${photo ? "出ていないので予約し直す" : "ありませんでした"}」を押してください。`}` : `${whenJa(p.at)}に予約していましたが、公開を確認できていません${p.note ? `（${missedNoteJa(String(p.note)).slice(0, 240)}）` : ""}。${netName(p.network)}で確かめて、出ていれば「投稿」で「投稿済みにする」を押し、出ていなければ予約し直してください。`
          : `${whenJa(p.at)}に予約していました${p.note ? `：${String(p.note).slice(0, 160)}` : ""}。予約し直すか、手動で投稿してください。`,
        fix: photo ? "写真投稿を開く" : long ? "長い動画" : "投稿を見る", also: `${netName(p.network)}で見る` },
    });
  }
  // 2b. A network that keeps losing posts. Booking the same reel again hides each single miss above, so three losses in
  //     a row on LinkedIn raised nothing (22 Nov to 13 Dec 2026).
  const lost = new Map();
  for (const p of posts) {
    const t = Date.parse(p.at);
    if (!MISSED.has(p.status) || !(t > now - 30 * DAY) || t > now) continue;
    const again = posts.filter((o) => rebooked(p, o));
    // Only what nothing else shows: booked again and still waiting. A reel that went out the second time is not lost.
    if (again.length && !again.some((o) => o.status === "posted")) lost.set(p.network, [...(lost.get(p.network) || []), p]);
  }
  for (const [network, list] of lost) {
    if (list.length < 2) continue;
    const tried = posts.filter((p) => p.network === network && (MISSED.has(p.status) || p.status === "posted") && Date.parse(p.at) > now - 30 * DAY && Date.parse(p.at) <= now).length;
    if (list.length / tried < 0.25) continue;
    const days = list.map((p) => String(p.at).slice(0, 10)).sort().join(", ");
    out.push({
      id: `losing:${network}:${list.length}`, level: "red",
      title: `${netName(network)} lost ${list.length} of ${tried} posts in 30 days`,
      detail: `Booked but never out: ${days}. Something keeps going wrong there, not just once: check its sign-in and its own list of scheduled posts before booking more.`,
      fix: { label: "See the schedule", href: "#/posting" },
      ...(LOOK[network] ? { also: { label: `Look on ${netName(network)}`, href: LOOK[network] } } : {}),
      dismissable: true,
      ja: { title: `${netName(network)}：30日間で${tried}件中${list.length}件が公開されませんでした`,
        detail: `予約したのに出ていない日：${days}。一度きりではないので、次を予約する前に、ログイン状態と${netName(network)}側の予約一覧を確かめてください。`,
        fix: "投稿を見る", also: `${netName(network)}で見る` },
    });
  }
  // 3. Long videos that repeat the same days, or vary a lot in length: viewers see the same moments again, and a
  //    series reads as random (a travel series' parts, 13 Nov).
  const built = parts.filter((p) => Array.isArray(p.days) && p.days.length);
  if (built.length >= 2) {
    const seen = new Map();
    for (const p of built) for (const d of p.days) seen.set(d, [...(seen.get(d) || []), p.n]);
    const shared = [...new Set([...seen.values()].filter((ns) => ns.length > 1).flat())].sort((a, b) => a - b);
    const secs = built.map((p) => Number(p.built?.seconds) || 0).filter((s) => s > 0);
    const lo = Math.min(...secs), hi = Math.max(...secs);
    const uneven = secs.length >= 3 && lo > 0 && hi / lo >= 2;
    if (shared.length || uneven) {
      const why = [], whyJa = [];
      if (shared.length) { why.push(`parts ${listNums(shared)} show some of the same days`); whyJa.push(`パート${shared.join("・")}に同じ日が入っています`); }
      if (uneven) { why.push(`lengths run from ${mmss(lo)} to ${mmss(hi)}`); whyJa.push(`長さが${mmss(lo)}から${mmss(hi)}までばらばらです`); }
      out.push({
        id: "vlog-shape", level: "amber",
        title: "Your long videos do not read as one series",
        detail: `${why.join("; ").replace(/^./, (c) => c.toUpperCase())}. Plan them as a series: each day once, in order, about the same length.`,
        fix: { label: "Long videos", href: "#/videos" }, dismissable: true,
        ja: { title: "長い動画がひとつのシリーズになっていません", detail: `${whyJa.join("。")}。シリーズとして計画してください：各日を一度ずつ、順番に、同じくらいの長さで。`, fix: "長い動画" },
      });
    }
  }
  // 4. A sign-in that ends while posts are still booked after it: those posts would not go out (Bluesky's session
  //    lasts about two weeks; the studio's own check warned only a day ahead, with 29 posts queued past it, 13 Nov).
  for (const [n, c] of Object.entries(connections || {})) {
    const end = Date.parse(c?.until || "");
    if (!c?.connected || !Number.isFinite(end) || end - now > 14 * DAY) continue;
    const after = posts.filter((p) => p.network === n && SENT.has(p.status) && Date.parse(p.at) > end);
    const days = Math.max(0, Math.ceil((end - now) / DAY));
    if (!after.length && end - now > 3 * DAY) continue;
    out.push({
      // Red only once it is broken or about to be (signed out, or 3 days left with posts booked after it, or a day left):
      // two weeks ahead it is amber, a heads-up (owner, 17 Nov: "Bluesky signs out in 14 days" was red). Either way it
      // is about the future and cannot be dismissed, only fixed.
      id: `signin:${n}`, level: end <= now || end - now < DAY || (after.length && end - now <= 3 * DAY) ? "red" : "amber",
      alert: { event: end <= now ? "signin.expired" : "signin.expiring", network: n, at: c.until },
      title: end <= now ? `${netName(n)} is signed out` : `${netName(n)} signs out in ${days} day${days === 1 ? "" : "s"}`,
      detail: `${end <= now ? "The sign-in ended" : "The sign-in ends"} ${when(c.until)}.${after.length ? ` ${after.length} booked post${after.length === 1 ? "" : "s"} after that will not go out until you sign in again.` : ""} Sign in again on Settings › Accounts: it takes a minute.${n === "bluesky" ? " Signing in with an App password instead (Bluesky › Settings › Privacy and security › App passwords) does not run out." : ""}`,
      fix: { label: `Sign in to ${netName(n)} again`, href: "#/accounts" }, dismissable: false,
      ja: { title: end <= now ? `${netName(n)}のサインインが切れています` : `${netName(n)}のサインインはあと${days}日で切れます`,
        detail: `サインインは${whenJa(c.until)}に${end <= now ? "切れました" : "切れます"}。${after.length ? `それ以降の予約投稿${after.length}件は、サインインし直すまで投稿されません。` : ""}設定 › アカウントでサインインし直してください（1分ほどです）。${n === "bluesky" ? "代わりにアプリパスワード（Bluesky › 設定 › プライバシーとセキュリティ › アプリパスワード）でサインインすると、期限切れになりません。" : ""}`,
        fix: `${netName(n)}にもう一度サインイン` },
    });
  }
  // 5. A network where the posts measured so far reached nobody: worth a look on the network itself (a new or
  //    restricted account, or a number the studio cannot read). With `reach` (py/studio/perf.py reach(): the rule the
  //    planner skips a network by, counting only the account in use now) this says exactly what Plan posts does.
  if (reach?.networks) out.push(...reachProblems(reach, { paused: reach.paused !== false }));
  else for (const [n, v] of Object.entries(perf?.networks || {})) {
    // A median of 0 is not "nobody": the summary's `silent` says whether every measured post got nothing (17 Nov: one
    // Facebook reel at 100 views, six at 0-1, and this said all seven had 0 views).
    if (!(Number(v?.posts) >= 2) || Number(v?.median) !== 0 || v?.silent === false) continue;
    const metric = v.metric === "engagements" ? "likes, reposts or replies" : "views";
    out.push({
      id: `reach:${n}`, level: "amber",
      title: `Your ${netName(n)} posts are not being seen yet`,
      detail: `The ${v.posts} ${netName(n)} posts measured so far have 0 ${metric} about three days after they went out. A new account, a restricted account or a missing profile often does this; so can a number the studio cannot read. Check the account on ${netName(n)}, and compare its own numbers.`,
      fix: { label: "See the numbers", href: "#/results" }, ...(REACH[n] ? { also: REACH[n] } : {}), dismissable: true,
      ja: { title: `${netName(n)}の投稿がまだ見られていません`,
        detail: `これまでに計測した${netName(n)}の投稿${v.posts}件は、公開から約3日たっても${v.metric === "engagements" ? "いいね・リポスト・返信" : "再生"}が0です。新しいアカウント、制限されたアカウント、プロフィールが未設定のときによく起きます。スタジオが数字を読めていない場合もあります。${netName(n)}でアカウントを確かめ、そちらの数字と比べてください。`,
        fix: "数字を見る", ...(REACH_JA[n] ? { also: REACH_JA[n] } : {}) },
    });
  }
  // 6. An AI service that ran out of credit or refused its key (py/studio/fallback.py): which blocks switched, which
  //    have no backup (owner, 18 Nov: "if I run out of fal.ai auto switch to others for all workflow in the block").
  out.push(...aiHealthProblems(aiHealth));
  // 7. A connected account whose sign-in stopped working: nothing new goes out there and no numbers are read.
  //    24 Nov: YouTube's refresh token died (invalid_grant: the Google app was in Testing mode, 7-day sign-ins) and
  //    Results said so, but this list said nothing.
  out.push(...signedOut(connections, readErrors, posts, now).filter((x) => !out.some((o) => o.id === x.id)));
  // 8. A Meta app that is still in development (py/studio/connectors/facebook.py app_mode: no privacy policy URL, so
  //    Meta cannot have published it). 27 Nov: every reel from 18 Nov on read 0 plays from such an app.
  const fbApp = connections?.facebook?.connected && connections.facebook.appMode;
  if (fbApp?.mode === "development") {
    out.push({
      id: "fbapp:development", level: "amber",
      title: "Your Meta app is still in development",
      detail: `Facebook reels the studio posts through "${fbApp.name}" may be shown to almost nobody until the app is published. On developers.facebook.com add a privacy policy URL (App settings › Basic), press Publish, and check it says Mode: Live. Your Page stays connected: the studio's Page token keeps working. To connect again later, use Other way and paste a token from Graph API Explorer (the sign-in window works only in development).`,
      fix: { label: "Publish the Meta app", href: fbApp.publish || "https://developers.facebook.com/apps/" }, dismissable: true,
      ja: { title: "Metaアプリがまだ開発モードです",
        detail: `スタジオが「${fbApp.name}」から投稿するFacebookのリールは、アプリを公開するまでほとんど誰にも表示されないことがあります。developers.facebook.comで、アプリの設定 › ベーシック にプライバシーポリシーのURLを入れ、「公開」を押して、モードが「ライブ」になったか確かめてください。ページの接続はそのままで、スタジオのページトークンは使えます。あとでつなぎ直すときは「別の方法」でグラフAPIエクスプローラーのトークンを貼り付けてください（サインイン画面は開発モードでしか使えません）。`,
        fix: "Metaアプリを公開する" },
    });
  }
  out.push(...asksProblems(asks));
  // 9. Silence: a network nothing has gone out on for two weeks, and one whose numbers never come back.
  if (nets && plan) out.push(...silentProblems(posts, { nets, plan, told: (reach?.networks || []).filter((v) => reach.paused !== false && (v.stalled || v.unearned)).map((v) => v.network) }, now));
  out.push(...blindProblems(reach));
  return sort(out);
}

/**
 * Ask, then answer (py/studio/asking.py): questions a reel asked that no reel answers yet (all in one row, the one asked
 * first by name), an answer booked before its question, and an answer to a question nobody will see.
 * asks: GET /api/asks {ledger: [{slug, ja, state, early, answer}], stray: [{slug, of}]}.
 */
export function asksProblems(asks) {
  const out = [], owed = (asks?.ledger || []).filter((r) => r.state === "owed"), q = (r) => String(r.ja || "").replace(/\n/g, "");
  if (owed.length) {
    const more = owed.length - 1;
    out.push({
      id: "asks:owed", level: "amber", dismissable: true, title: owed.length === 1 ? "A question waits for its answer" : `${owed.length} questions wait for their answers`,
      detail: `"${q(owed[0])}", asked in ${owed[0].slug}${more ? `, and ${more} more` : ""}. Choose a reel that shows the answer.`,
      fix: { label: "Answer it", href: "#/words/questions" },
      ja: { title: owed.length === 1 ? "答えを待っている問いがあります" : `答えを待っている問いが${owed.length}つあります`,
        detail: `「${q(owed[0])}」（${owed[0].slug}）${more ? `ほか${more}件` : ""}。答えが映っているリールを選んでください。`, fix: "答える" },
    });
  }
  for (const r of (asks?.ledger || []).filter((x) => x.early?.length)) out.push({
    id: `asks:early:${r.slug}`, level: "amber", dismissable: true, title: `The answer goes out before the question: ${r.answer}`,
    detail: `On ${r.early.map(netName).join(", ")}, ${r.answer} is booked before ${r.slug}, which asks "${q(r)}". Move ${r.answer} to a later day.`,
    fix: { label: "Open the calendar", href: "#/posting" },
    ja: { title: `問いより先に答えが出ます：${r.answer}`, detail: `${r.early.map(netName).join("、")}では、「${q(r)}」と問う${r.slug}より先に${r.answer}が予約されています。${r.answer}を後の日に移してください。`, fix: "カレンダーを開く" },
  });
  for (const r of asks?.stray || []) out.push({
    id: `asks:stray:${r.slug}`, level: "amber", dismissable: true, title: `${r.slug} answers a question nobody will see`,
    detail: `${r.of}, which asks it, is not going out. ${r.slug} still makes sense by itself: it shows the question again. Reject it if you do not want that.`,
    fix: { label: "Open the reel", href: `#/reel/${r.slug}` },
    ja: { title: `${r.slug}は、誰も見ない問いに答えています`, detail: `問いを出す${r.of}は投稿されません。${r.slug}は問いももう一度映すので、このままでも伝わります。やめるときは却下してください。`, fix: "リールを開く" },
  });
  return out;
}

const AUTH_RX = /invalid_grant|expired|revoked/i;
/**
 * Networks whose sign-in no longer works: a connection that holds an account but says it is not connected and why
 * (connections: Facebook, Bluesky, Instagram Stories), or the numbers collector's last error there being a sign-in
 * error (readErrors, from readErrors(): YouTube's token refresh). Red, not dismissable: fixed by connecting again.
 */
export function signedOut(connections = {}, readErrors = {}, posts = [], now = Date.now()) {
  const dead = new Map();
  for (const [n, c] of Object.entries(connections || {})) if (c && !c.connected && c.account && c.error) dead.set(n, { error: String(c.error), at: null });
  for (const [n, e] of Object.entries(readErrors || {})) {
    if (e?.error && !dead.has(n) && (e.code === "auth" || AUTH_RX.test(e.error))) dead.set(n, { error: String(e.error), at: e.at || null, tools: e.tools });
  }
  if (dead.has("facebook")) dead.delete("instagram-story");  // Stories use the Facebook sign-in: one fix, one problem
  const out = [];
  if (dead.has("google-tools")) { out.push(toolsSignedOut(dead.get("google-tools"))); dead.delete("google-tools"); }
  for (const [n, e] of dead) {
    const yt = n === "youtube", name = netName(n), grant = /invalid_grant/i.test(e.error);
    const nets = n === "facebook" ? ["facebook", "instagram-story", "photo-story", "photo-facebook"] : n === "bluesky" ? ["bluesky", "photo-bluesky"] : [n];
    const ahead = posts.filter((p) => nets.includes(p.network) && Date.parse(p.at) > now);
    const onNet = ahead.filter((p) => p.status === "scheduled").length;  // already handed to the network's own scheduler
    const waiting = ahead.filter((p) => p.status === "queued").length;   // the studio sends these itself, at their time
    const err = e.error.replace(/\s+/g, " ").slice(0, 200);
    const thing = yt ? "Short" : "post", s = (k) => (k === 1 ? "" : "s");
    const detail = `The studio's ${name} sign-in stopped working${e.at ? ` (${when(e.at)})` : ""}: ${err}. `
      + (onNet ? `${onNet} ${thing}${s(onNet)} already booked on ${name} itself still ${onNet === 1 ? "publishes" : "publish"} at ${onNet === 1 ? "its" : "their"} time. `
        : yt ? "Shorts already booked on YouTube itself still publish at their time. " : "")
      + `${waiting ? `${waiting} booked ${thing}${s(waiting)} waiting to ${yt ? "upload" : "go out"} will not, ` : `Nothing new ${yt ? "uploads" : "goes out"}, `}and no numbers are read, until you connect ${name} again on Settings › Accounts.`
      + (n === "facebook" ? " Instagram Stories use the same sign-in, so they stop too." : "")
      + (grant && yt ? " The usual cause: the Google app is still in Testing mode, where Google ends every sign-in after 7 days. To stop it happening again, open Google Cloud › Google Auth Platform › Audience and press Publish app, then press Connect YouTube again." : "");
    const detailJa = `スタジオの${name}へのサインインが使えなくなりました${e.at ? `（${whenJa(e.at)}）` : ""}：${err}。`
      + (onNet ? `${name}側で予約済みの${onNet}件は、予定どおり公開されます。` : yt ? "YouTube側で予約済みのショートは、予定どおり公開されます。" : "")
      + `${waiting ? `${yt ? "アップロード" : "投稿"}を待っている予約${waiting}件は出ず、` : `新しい${yt ? "アップロード" : "投稿"}は出ず、`}数字も読めません。設定 › アカウントで${name}にもう一度接続してください。`
      + (n === "facebook" ? "Instagramストーリーズも同じサインインを使うので止まります。" : "")
      + (grant && yt ? "よくある原因：Googleアプリが「テスト」モードのままだと、サインインは7日で切れます。Google Cloud › Google Auth Platform › 対象 で「アプリを公開」を押してから、もう一度「YouTubeに接続」を押すと、切れなくなります。" : "");
    out.push({
      id: `signin:${n}`, level: "red", alert: { event: "signin.expired", network: n, at: e.at },
      title: `${name} is signed out: nothing new ${yt ? "uploads" : "goes out"} and no numbers are read`,
      detail, fix: { label: yt ? "Connect YouTube again" : `Sign in to ${name} again`, href: "#/accounts" },
      ...(grant && yt ? { also: { label: "Open Google Auth Platform", href: "https://console.cloud.google.com/auth/audience" } } : {}),
      dismissable: false,
      ja: { title: `${name}のサインインが切れています：新しい${yt ? "アップロード" : "投稿"}は出ず、数字も読めません`, detail: detailJa,
        fix: yt ? "YouTubeにもう一度接続" : `${name}にもう一度サインイン`, ...(grant && yt ? { also: "Google Auth Platformを開く" } : {}) },
    });
  }
  return out;
}

/* The person's own Google account, kept beside a Brand Account channel for the Maps listing and Search Console only
   (py/studio/youtube.py TOOL_SCOPES). Amber: every post still goes out; only what these two show stops. */
function toolsSignedOut({ at, tools }) {
  const has = (t) => !Array.isArray(tools) || !tools.length || tools.includes(t), maps = has("gbp"), site = has("search");
  const what = [maps && "Google Maps reviews and listing numbers", site && "Search Console"].filter(Boolean).join(", and ");
  const whatJa = [maps && "Googleマップのクチコミと数字", site && "Search Console"].filter(Boolean).join("、");
  return {
    id: "signin:google-tools", level: "amber", alert: { event: "signin.expired", network: "gbp", at },
    title: `Google is signed out: ${maps ? "Maps reviews are" : "Search Console is"} not read`,
    detail: `Google ended the sign-in of the account you use for ${what}${at ? ` (${when(at)})` : ""}, so nothing new is read there. Posts still go out. Sign in again with the same Google account.`,
    fix: { label: "Sign in to Google again", href: `/api/youtube/connect?extra=${[site && "search", maps && "gbp"].filter(Boolean).join(",")}` },
    dismissable: false,
    ja: { title: `Googleのサインインが切れています：${maps ? "マップのクチコミ" : "Search Console"}を読めません`,
      detail: `${whatJa}に使うGoogleアカウントのサインインが切れました${at ? `（${whenJa(at)}）` : ""}。新しい内容は読めません。投稿はこれまでどおり出ます。同じGoogleアカウントでもう一度サインインしてください。`,
      fix: "Googleにもう一度サインイン" },
  };
}

/* Which token file under <data>/secrets holds each network's sign-in (py/studio/youtube.py, connectors/*.py). */
const TOKEN = { youtube: "youtube_token.bin", facebook: "facebook.bin", "instagram-story": "facebook.bin", bluesky: "bluesky.bin" };
/**
 * The last error each network's numbers read hit, from the collector's own files (py/studio/perf.py): perf/state.json
 * `problems` (kept until a read of that network works) and perf/channel.json (the YouTube channel read, per account).
 * No new request. An error is dropped when the network's token file is gone (disconnected on purpose) or newer than
 * the error (connected again since), and YouTube's when a later channel read worked. Returns { network: { error, code, at } }.
 */
export function readErrors(dataDir) {
  const json = (f) => { try { return JSON.parse(readFileSync(join(dataDir, "perf", f), "utf8")); } catch { return null; } };
  const out = { ...(json("state.json")?.problems || {}) };
  const ch = json("channel.json");
  if (ch?.at && Array.isArray(ch.channels) && ch.channels.length && !(Date.parse(out.youtube?.at) > Date.parse(ch.at))) {
    const bad = ch.channels.find((c) => c?.error);
    if (bad) out.youtube = { error: String(bad.error), code: AUTH_RX.test(String(bad.error)) ? "auth" : null, at: ch.at, account: bad.account };
    else delete out.youtube;
  }
  // The sign-in kept for Google tools is no channel, so no numbers read ever meets it: py/studio/youtube.py notes its end.
  const tools = Object.values(json("google-signin.json") || {}).find((e) => e?.tools?.length && /^a\d{1,3}$/.test(e.account));
  if (tools) out["google-tools"] = tools;
  for (const [n, e] of Object.entries(out)) {
    if (!TOKEN[n] && n !== "google-tools") continue;
    const file = (n === "youtube" || n === "google-tools") && e?.account && e.account !== "main" ? `youtube_token-${e.account}.bin` : TOKEN[n];
    let mtime;
    try { mtime = statSync(join(dataDir, "secrets", file)).mtimeMs; } catch { delete out[n]; continue; }
    if (mtime > Date.parse(e?.at || "")) delete out[n];
  }
  return out;
}

/**
 * Chrome scheduling runs that failed and are over (2 Dec 2026: 20 runs from 29-30 Nov still said "did not finish",
 * while the 09:00 planner had since booked those networks fine). A failed run writes no booking, and the planner retries
 * the week every day, so once the same network has a booking scheduled or posted after the failure, the failure is
 * history: its id is returned to be cleared. posts: the posts table ({network, status, created "YYYY-MM-DD HH:MM:SS",
 * this computer's clock}).
 */
export const HELPER_RUN_RX = /^job:helper-(?!perf)(.+)-(x|tiktok|gbp|line-oa|linkedin|pinterest)$/;
export function supersededHelperRuns(items = [], posts = []) {
  const latest = {};
  for (const p of posts) {
    if (!["scheduled", "posted"].includes(p.status) || !p.created) continue;
    const at = Date.parse(String(p.created).replace(" ", "T"));
    if (Number.isFinite(at) && at > (latest[p.network] || 0)) latest[p.network] = at;
  }
  return items.filter((it) => {
    const m = HELPER_RUN_RX.exec(it.id || "");
    return m && it.last && latest[m[2]] > Date.parse(it.last);
  }).map((it) => it.id);
}

export function sort(items) {
  return [...items].sort((a, b) => (RANK[a.level] ?? 3) - (RANK[b.level] ?? 3) || String(a.title).localeCompare(String(b.title)));
}

/** The kept list: checks replaced every run, events kept until they expire or are dismissed.
    saveTo: keep the list in another file, starting from `file` (a look-only studio on the same data must not rewrite
    the running studio's list: STUDIO_QUIET, 24 Nov). */
export function createStore(file, { now = () => Date.now(), saveTo = null } = {}) {
  let state = { items: {} };
  const own = saveTo || file;
  try { state = JSON.parse(readFileSync(file, "utf8")); if (!state.items) state = { items: {} }; } catch { /* first run */ }
  const save = () => {
    mkdirSync(dirname(own), { recursive: true });
    writeFileSync(`${own}.tmp`, JSON.stringify(state, null, 1));
    renameSync(`${own}.tmp`, own);
  };
  const stamp = () => new Date(now()).toISOString();
  return {
    /** Replace every checked problem with what the checks found now. Returns true when the open list changed. */
    checked(found) {
      const before = JSON.stringify(this.open());
      const ids = new Set(found.map((f) => f.id));
      for (const [id, it] of Object.entries(state.items)) if (it.source === "check" && !ids.has(id)) delete state.items[id];
      for (const f of found) {
        const old = state.items[f.id];
        state.items[f.id] = { ...f, source: "check", first: old?.first || stamp(), last: stamp(), dismissed: old?.dismissed && old.detail === f.detail && !(f.again && now() - Date.parse(old.dismissed) > f.again * DAY) ? old.dismissed : null };
      }
      save();
      return JSON.stringify(this.open()) !== before;
    },
    /** A one-off problem (it has no check to clear it): kept for `days`, or until dismissed. */
    record(item, days = 7) {
      const old = state.items[item.id];
      state.items[item.id] = { dismissable: true, ...item, source: "event", first: old?.first || stamp(), last: stamp(), count: (old?.count || 0) + 1,
        expires: new Date(now() + days * DAY).toISOString(), dismissed: null };
      save();
    },
    /** An event that is over (the same job finished fine later): gone from the list. Returns whether it was there. */
    clear(id) {
      if (!state.items[id] || state.items[id].source !== "event") return false;
      delete state.items[id]; save();
      return true;
    },
    dismiss(id) {
      const it = state.items[id];
      if (!it) return "missing";
      if (!it.dismissable) return false;
      it.dismissed = stamp(); save();
      return true;
    },
    open() {
      const t = now();
      return sort(Object.values(state.items).filter((it) => !it.dismissed && !(it.expires && Date.parse(it.expires) < t)));
    },
  };
}
