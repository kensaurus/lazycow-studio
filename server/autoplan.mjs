/*
 * FILE: server/autoplan.mjs
 * PURPOSE: The rules of "Runs by itself › Plan posts": which approved reels the studio books on its own, on which
 *          network and when. Kept apart from the server so the rules can be tested without a browser or a network.
 * OVERVIEW: One reel per network per day (and an explainer every other day in a slot of its own: helper.mjs explainerHour) at the network's hour (helper.mjs planWeek: the usual hour from channels.json
 *           postTimesJst, 19:00 when listed, and every 4th booking at one of its other listed hours as a test, BL-102;
 *           the weekday slots written there, e.g. "Sat 10:00" for LINE: helper.mjs WEEKLY), never the same reel twice on one
 *           network, each site only as far ahead as it accepts a booking. Which reel may go where follows the
 *           page planner (server/editor.html planFits): a long cut only where the channel takes explainers and on
 *           LinkedIn only long cuts; Google Maps never shows people (Google refused one post); a network switched
 *           off in Settings is never planned.
 * USAGE: fitsNetwork(manifest, network, spec) · postSlots(spec, timeZone) · bookingHours(spec, timeZone) · planAhead({reels, networks, posts, slots, ...}) · todayIn(timeZone)
 * NOTES: Only approved reels reach here (the server filters); approving stays with a person (explainers that pass every check, when the person turns that on: review.mjs approveExplainers).
 */
import { planWeek, PER_WEEK, THEME_DAYS_ALL, weeklySlots } from "./helper.mjs";
import { BOOKED, channelId, CHROME, LIMITS, netName, networkId, OPTIONAL } from "./networks.mjs";

/* The networks the studio can book by itself, and how many days ahead each accepts: `ahead` in shared/channels.json
   (Facebook refuses reels beyond 29 days; YouTube, Bluesky and Instagram reels have no limit of their own, so two months
   keeps the queue honest). Live lists: a plugin that is turned on joins them (server/networks.mjs). */
export const AUTO_LIMITS = LIMITS;
export const AUTO_NETS = BOOKED;
export const CHROME_NETS = CHROME;
/* 30 Nov 2026 (an outside review; docs/network-rules.md): driving a signed-in Chrome is against several networks' own
   terms. X's automation rules name "scripting the X website" and permanent suspension, so the helper never posts there:
   X is "You post it", or the studio's through X's paid API (py/studio/connectors/x.py). The others go through your Chrome only where you turned that on (networks.json "chrome"); a new
   install starts with none, and a project from before this rule keeps the ones it had, except X. */
export const NO_CHROME = ["x"];
export const NET_RULES = {
  x: { says: "Don't use non-API-based forms of automation, such as scripting the X website. The use of these techniques may result in the permanent suspension of your account.", url: "https://help.x.com/en/rules-and-policies/x-automation" },
  tiktok: { says: "You may not use automated scripts to collect information from or otherwise interact with the Services.", url: "https://www.tiktok.com/legal/page/row/terms-of-service/en" },
  linkedin: { says: "You agree that you will not use bots or other unauthorized automated methods to access the Services.", url: "https://www.linkedin.com/legal/user-agreement" },
  pinterest: { says: "You agree not to access data or content from Pinterest in unauthorized ways, such as by using automated means, without express prior permission.", url: "https://policy.pinterest.com/en/terms-of-service" },
  gbp: { says: "Google offers posts through the Business Profile API to approved projects; posting through a script in the browser is not that API.", url: "https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts/create" },
  "line-oa": { says: "A broadcast to all friends counts one message per friend; the free plan in Japan includes 200 a month. LINE's Messaging API is the supported door.", url: "https://developers.line.biz/en/docs/messaging-api/pricing/" },
};
/* LINE (30 Nov 2026): a broadcast to all friends counts one message per friend, and the free plan in Japan includes 200 a
   month (LINE_FREE). With the friend count known (Settings › Accounts › LINE), a broadcast that would go past the month's
   messages is not booked. Unknown: booked as before, and the panel says what each one costs once it is known. */
export const LINE_FREE = 200;
/** The LINE bookings of `plan` that fit the month's messages: {keep, over: [{...p, why}]}. posts: the posting log. */
export function lineRoom(plan, posts = [], { friends = 0, quota = LINE_FREE, timeZone = "Asia/Tokyo" } = {}) {
  const n = Math.floor(Number(friends) || 0);
  if (n <= 0) return { keep: plan, over: [] };
  const month = (at) => new Date(at).toLocaleDateString("sv", { timeZone }).slice(0, 7);
  const used = {};
  for (const r of posts) if (r.network === "line-oa" && ["queued", "scheduled", "posted"].includes(r.status) && r.at) used[month(r.at)] = (used[month(r.at)] || 0) + n;
  const keep = [], over = [];
  for (const p of plan) {
    if (p.network !== "line-oa") { keep.push(p); continue; }
    const m = month(p.at), after = (used[m] || 0) + n;
    if (after > quota) { over.push({ ...p, why: `LINE: this message would use ${n} messages (one per friend) and ${used[m] || 0} of the ${quota} free in ${m} are already used` }); continue; }
    used[m] = after; keep.push({ ...p, cost: n, of: quota, usedAfter: after });
  }
  return { keep, over };
}
/** Does your Chrome post on this network? o: networks.json (or {}); existed: it was there before (a project from
    before this rule keeps every Chrome network it had, except the ones in NO_CHROME). */
export function chromeOn(network, o = {}, existed = false) {
  if (!CHROME_NETS.includes(network) || NO_CHROME.includes(network)) return false;
  return Array.isArray(o?.chrome) ? o.chrome.includes(network) : !!existed;
}
/** networks.json after the Chrome switch of one network is set (the list is written out in full the first time). */
export function withChrome(o = {}, network, on, existed = false) {
  const now = CHROME_NETS.filter((n) => chromeOn(n, o, existed) && n !== network);
  if (on && chromeOn(network, { chrome: [network] })) now.push(network);
  return { ...o, chrome: now };
}
/* 1 Jan 2027: reading view counts is a choice of its own. Until then a linked Chrome read TikTok, X, LinkedIn, Pinterest and Google Maps every
   hour, whatever "Your Chrome posts it" said, while the page promised otherwise. The networks' rules name collecting information by script
   as well as posting, so it is off until a person turns it on for that network (networks.json "reads"), and X is never opened. */
export const READ_NETS = ["tiktok", "linkedin", "pinterest", "gbp"];
/** May your Chrome read the view counts on this network? Only what was turned on; an older project gets no exception. */
export const readOn = (network, o = {}) => READ_NETS.includes(network) && Array.isArray(o?.reads) && o.reads.includes(network);
/** networks.json after the reading switch of one network is set. */
export function withReads(o = {}, network, on) {
  const now = READ_NETS.filter((n) => readOn(n, o) && n !== network);
  return { ...o, reads: on && READ_NETS.includes(network) ? [...now, network] : now };
}
/** The networks your Chrome may look at for how posts did. LINE shows no counts: its message list only says whether a booking the helper
    made was sent, which is part of posting there, so it follows "Your Chrome posts it". channels: channelsView().channels. */
export const mayRead = (channels = []) => channels.filter((c) => !c.off && (c.reads === true || (c.id === "line-oa" && c.chrome === true))).map((c) => c.id);
/* Instagram reels go out through the Facebook connection's Instagram account (py/studio/connectors/instagram_reel.py,
   queued and sent by the studio at their time) only while that connection can publish there (instagram_content_publish).
   Until then Instagram stays as it was: a reminder you post by hand, not a network the plan books or waits on. */
export const OPTIONAL_NETS = OPTIONAL;  // "optional" in shared/channels.json: Mastodon, the webhook and plugins too

/** Which networks the daily plan can book on now: {network: true|false}. conns: the studio's connections (GET
    /api/connections); chrome: the helper is linked to your Chrome; chromeNets: the networks your Chrome posts (chromeOn). An optional network (Instagram) is left out
    altogether while it is not connected, so nothing waits on it and Review does not ask to connect it. */
export function readyMap({ conns = {}, ytConnected = false, chrome = false, chromeNets = CHROME_NETS, own = {}, ownUp = [] } = {}) {
  const out = {};
  for (const n of AUTO_NETS) {
    if (CHROME_NETS.includes(n) && !chromeNets.includes(n)) continue;  // "You post it": nothing books it or waits on it
    // A network with a browser of its own waits for that one, never for your Chrome (helper.mjs ownBrowsers).
    const ok = own[n] ? ownUp.includes(n) : CHROME_NETS.includes(n) ? !!chrome : n === "youtube" ? !!ytConnected : !!conns?.[n]?.connected;
    if (ok || !OPTIONAL_NETS.includes(n)) out[n] = ok;
  }
  return out;
}

/** When a queued post that failed on a passing error may be tried again (ms), from its note "retry 1/2 after
    <ISO time>: ..." (py/studio/posting.py requeue, BL-156); NaN for any other note. */
export function retryAfter(note) {
  const m = /^retry \d+\/\d+ after (\S+?): /.exec(String(note || ""));
  return m ? Date.parse(m[1]) : NaN;
}

export const isLong = (slug) => /-long(-\d+)?$/.test(slug || "");

/* Networks an explainer is never made for: they need words or shapes it has not got. The same list as
   py/studio/explainer.py NOT_FOR (a test keeps them in step). 30 Nov: Plan posts kept choosing an explainer for Google
   Maps and refusing it every day ("its files for this network could not be made"). */
export const EXPLAINER_NOT_FOR = ["xiaohongshu", "gbp", "linkedin", "kensaurus", "zenn", "note"];

/** May this reel go out on this network? spec: channels.json as this project sees it (channelsView). */
export function fitsNetwork(manifest, network, spec) {
  const ch = (spec?.channels || []).find((c) => c.id === channelId(network));
  if (!ch || ch.off) return false;
  if (manifest?.kind === "explainer" && EXPLAINER_NOT_FOR.includes(network)) return false;
  const long = isLong(manifest?.slug);
  if (long && ch.variant !== "b-explainer") return false;
  if (network === "linkedin" && !long) return false;
  if (network === "gbp" && (manifest?.stats?.faces || 0) > 0) return false;
  // Longer than the network takes (channels.json maxSec, e.g. Google Maps 30 s): packaging makes no files for it, so
  // Plan posts chose it and refused it every day (6 Dec 2026, a 33 s site walk on Maps).
  if (ch.maxSec && Number(manifest?.durationSec) > ch.maxSec) return false;
  return true;
}

/** Is this network switched off in Settings (its channel `off` in channels.json as this project sees it)? Such a
    network is left out of the plan altogether: no bookings and no "skipped" rows saying no reel fitted (29 Nov:
    Instagram Reels switched off, so that account gets Stories only, still showed up as skipped every day). */
export function switchedOff(network, spec) {
  const ch = (spec?.channels || []).find((c) => c.id === channelId(network));
  return !!ch?.off;
}

/** Each daily network's hours from channels.json postTimesJst (BL-070): {network: {usual, others}}. The usual hour is
    19:00 when listed (the hour the studio always used), else the first; an entry with a weekday ("Sun 19:00") is a
    weekday slot (helper.mjs WEEKLY). The hours are Japan time, so another audience zone gets {} and
    keeps 19:00. bestBand (BL-250): the hour band the project's own readings found probably better ("10-13", from
    studio.learn best_times, only with enough posts a side); a listed hour inside it becomes the usual one, marked
    learned. The other hours stay as test hours, so the finding keeps being checked. */
export function postSlots(spec, timeZone = "Asia/Tokyo", bestBand = "") {
  if (timeZone !== "Asia/Tokyo") return {};
  const out = {};
  for (const ch of spec?.channels || []) {
    const hours = [...new Set((ch.postTimesJst || []).filter((h) => /^\d{2}:\d{2}$/.test(h)))];
    if (ch.off || !hours.length) continue;
    const net = networkId(ch.id);
    const band = /^(\d{2})-(\d{2})$/.exec(bestBand || "");
    const learned = band && hours.find((h) => +h.slice(0, 2) >= +band[1] && +h.slice(0, 2) <= +band[2]);
    const usual = learned || (hours.includes("19:00") ? "19:00" : hours[0]);
    out[net] = { usual, others: hours.filter((h) => h !== usual), ...(learned ? { learned: bestBand } : {}) };
  }
  return out;
}

/** When the plan posts on every channel of `spec`, for the console to show (BL-070: it worked this out again by itself, and
    did not know the learned hour): {channel id: {usual, others, days?, learned?}}. days: the weekdays (0 Sunday) of a
    network that posts on set days only. */
export function bookingHours(spec, timeZone = "Asia/Tokyo", bestBand = "") {
  const all = { channels: (spec?.channels || []).map((c) => ({ ...c, off: false })) };
  const daily = postSlots(all, timeZone, bestBand), weekly = weeklySlots(all), out = {};
  for (const { id } of all.channels) {
    const net = networkId(id), days = weekly[net] && Object.keys(weekly[net].at).map(Number);
    out[id] = days ? { usual: weekly[net].at[days[0]], others: [], days } : daily[net] || { usual: "19:00", others: [] };
  }
  return out;
}

/** networks.json after a network's account name is set: a different name than before (an account replaced, 24 Nov:
    the Singapore-region TikTok deleted for a Japan one) starts that network's "since", so whether the network shows
    the posts (perf.reach, Plan posts' stalled rule, Needs you) is judged on the new account's posts only. The first
    name, the same name, or a cleared one keeps the old date. Returns a new object. */
export function withAccount(o = {}, id, account, now = new Date()) {
  const next = { ...o, accounts: { ...(o.accounts || {}) }, since: { ...(o.since || {}) } };
  const before = String(o.accounts?.[id] || "").trim().replace(/^@/, "").toLowerCase();
  const name = String(account || "").trim();
  if (name) next.accounts[id] = name; else delete next.accounts[id];
  const after = name.replace(/^@/, "").toLowerCase();
  if (before && after && before !== after) next.since[id] = new Date(now).toISOString();
  if (!Object.keys(next.since).length) delete next.since;
  return next;
}

/** The audience's calendar day now, YYYY-MM-DD. */
export function todayIn(timeZone, now = Date.now()) {
  return new Date(now).toLocaleDateString("sv", { timeZone });
}

/** {the reel that answers: the reel that asks} from the service's plan_inputs (py/studio/asking.py must_follow). */
export const asksFirst = (inputs) => Object.fromEntries(Object.entries(inputs || {}).filter(([, v]) => v?.after).map(([k, v]) => [k, v.after]));

/** The bookings to make: planWeek over every chosen network from today, `aheadDays` long, each network capped at
    its own limit (TikTok at `tiktokAheadDays`, a day inside its 10 so a slow upload never lands past it).
    YouTube takes at most `youtubeLeft` new uploads (its daily upload allowance, shared with the automatic swap).
    stalled: networks Learn › Reach marks stalled (every measured post at 0 views, days out: perf.reach), not booked
    at all (BL-055: TikTok showed nobody anything and kept being booked). unearned: perf.reach's `unearned` rows
    ({network, posts, perPost, metric, days}): ten posts in a month that reached almost no one, paused the same way. themeDays: the theme rule for every network.
    slots: each network's hours (postSlots); a booking at a test hour carries test: "hour", usual and why. perWeek: posts a
    week per network at most (helper.mjs PER_WEEK, 5). explainerSlot: an explainer beside the day's reel, a second post
    that day; off since 30 Nov 2026 (one post per network per day, as the wizard promises). seen: what each network's
    viewers have seen (py/studio/seen.py book()): a reel that repeats too much there, or is out of season, is not booked.
    after: which reel waits for which (asksFirst): a reel that answers a question goes out on a later day than the question. */
export function planAhead({ reels = [], networks = AUTO_NETS, posts = [], timeZone = "Asia/Tokyo", now = Date.now(),
  line = {}, aheadDays = 14, tiktokAheadDays = 9, youtubeLeft = Infinity, stalled = [], unearned = [], unseen = [], themeDays = THEME_DAYS_ALL, slots = {}, perDay = {}, explainerSlot = false, footage = {}, after = {}, perWeek = PER_WEEK, seen = null, gaps = {} } = {}) {
  const limits = { ...AUTO_LIMITS, tiktok: Math.min(AUTO_LIMITS.tiktok, tiktokAheadDays) };
  const earn = Object.fromEntries((unearned || []).filter((u) => u?.network && !stalled.includes(u.network)).map((u) => [u.network, u]));
  const quiet = new Set([...stalled, ...Object.keys(earn)]);
  const nets = networks.filter((n) => n in limits && !quiet.has(n));
  const start = todayIn(timeZone, now);
  // Not seen yet (BL-157): an account whose measured posts all have nothing, before the stalled rule's two days, books
  // one a day. 27 Nov: a new TikTok account with 1 view in 7 days had 22 posts booked, three a day.
  const fresh = new Set(unseen.filter((n) => nets.includes(n)));
  const daily = { ...perDay };
  for (const n of fresh) daily[n] = 1;
  const r = planWeek({ reels, networks: nets, posts, start, days: aheadDays, timeZone, now, limits, themeDays, slots, perDay: daily, explainerSlot, footage, after, perWeek, seen, gaps });
  let yt = 0;
  // Said the same way as Needs you (server/problems.mjs reachProblems): one rule, one sentence, so the page shows why.
  const plan = [], skipped = [...networks.filter((n) => n in limits && quiet.has(n)).map((n) => earn[n] ? ({ day: start, network: n, unearned: true,
    why: `${netName(n)} paused: ${earn[n].posts} posts in ${earn[n].days} days got about ${earn[n].perPost} ${earn[n].metric} each (Learn › Reach); the studio tries it again when fewer than 10 of its posts are in the last ${earn[n].days} days` })
    : ({ day: start, network: n, stalled: true,
    why: `${netName(n)} paused until a post is seen: every post measured on the account in use now is at 0 views (Learn › Reach: stalled); the studio books it again when one is seen` })),
  ...[...fresh].filter((n) => (perDay[n] ?? 1) > 1).map((n) => ({ day: start, network: n, unseen: true,
    why: `${netName(n)}: one post a day until a post there is seen (every measured post on the account in use now has nothing yet)` })),
  ...r.skipped.filter((s) => s.why !== "already past" && s.why !== "already has a post that day")];
  const room = lineRoom(r.plan, posts, { ...line, timeZone });
  skipped.push(...room.over.map((p) => ({ day: p.day, network: p.network, why: p.why })));
  for (const p of room.keep) {
    if (p.network === "youtube" && ++yt > youtubeLeft) { skipped.push({ day: p.day, network: "youtube", why: "YouTube's uploads for today are used; the next run books it" }); continue; }
    plan.push(p);
  }
  return { ...r, plan, skipped };
}
