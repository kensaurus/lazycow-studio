/**
 * FILE: server/setup.mjs
 * PURPOSE: One prompt setup (docs/one-prompt-standard.md): a person says in one sentence what they want, their AI agent proposes
 *          the settings, the person looks at before and after and presses once, and one undo puts everything back.
 * OVERVIEW: SETTINGS is the whole list of what an agent may propose, each with its limits; YOURS is what stays with the person.
 *           createSetup() keeps the plan that waits and the last ones in <data>/setup.json: state(), options(), propose(),
 *           apply(), undo(), drop(). What the settings are now, and how each is written, comes from server/review.mjs, so a
 *           plan goes through the same saving, with the same checks, as the page's own forms.
 * DEPENDENCIES: node:crypto, node:fs, node:path
 * USAGE: createSetup({ file, facts, write, remove, check })  (server/review.mjs, server/routes/setup.mjs)
 * NOTES: A new setting is one line in SETTINGS and, when it is saved in a new way, one in review.mjs. Never add one that signs
 *        in, holds a key, spends, approves, posts, deletes or lets somebody in: test/one-prompt.test.mjs refuses them.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, posix, win32 } from "node:path";

export class SetupError extends Error { constructor(message, code = "bad_input", status = 400) { super(message); this.code = code; this.status = status; } }
const T = (en, ja) => ({ en, ja });

/** @type {Record<string, {group: string, type: string, what: {en: string, ja: string}, does: {en: string}, min?: number, max?: number, of?: string[], own?: boolean, adds?: boolean, last?: boolean}>} */
export const SETTINGS = {
  "project.name": { group: "project", type: "text", min: 1, max: 60, what: T("Name", "名前"), does: { en: "The project's name: the last picture of every video, and its posts." } },
  "project.nameEn": { group: "project", type: "text", max: 60, what: T("Second name", "もう一つの名前"), does: { en: "The name in a second language, small under the first." } },
  "project.about": { group: "project", type: "text", max: 160, what: T("What it is", "何についてか"), does: { en: "One line on what this place or product is, in the person's own words." } },
  "project.link": { group: "project", type: "link", max: 300, what: T("Link", "リンク"), does: { en: "The web address that posts lead to. Only one the person gave." } },
  "project.handle": { group: "project", type: "text", max: 40, what: T("Account name", "アカウント名"), does: { en: "The @name shown at the end of a video. It signs in nowhere." } },
  "project.hashtags": { group: "project", type: "tags", max: 8, what: T("Hashtags", "ハッシュタグ"), does: { en: "Hashtags of the project's own, under every post. Two or three are enough." } },
  "project.place": { group: "project", type: "place", what: T("Home place", "拠点の場所"), does: { en: "Where footage must have been filmed to be used: {lat, lon, radiusKm}. Leave it alone unless the person's library holds footage from other places too; null uses everything." } },
  "project.banned": { group: "project", type: "words", max: 200, what: T("Words never used", "使わない言葉"), does: { en: "Words that may never be in a video or a post. The whole list: what is left out is allowed again." } },
  "project.noPrices": { group: "project", type: "switch", what: T("No prices in videos", "動画に値段を出さない"), does: { en: "true: a line with a price is refused." } },
  "project.timezone": { group: "project", type: "timezone", last: true, what: T("Time zone", "時間帯"), does: { en: "The viewers' time zone, such as Europe/Paris. Posting times follow it. The studio restarts by itself." } },
  "page.level": { group: "project", type: "choice", of: ["simple", "full"], what: T("Tools shown", "表示する道具"), does: { en: "simple: the few pages most people need. full: every tool." } },
  networks: { group: "post", type: "networks", what: T("Networks used", "使うSNS"), does: { en: "The networks this project makes and books posts for: the whole list. Turning one on signs in nowhere; the person does that." } },
  "plan.on": { group: "post", type: "switch", what: T("Book approved videos by itself", "承認した動画を自動で予約"), does: { en: "Every day the studio books videos the person has approved. Nothing goes out that a person did not approve." } },
  "plan.hour": { group: "post", type: "number", min: 0, max: 23, what: T("Hour of the daily plan", "毎日の計画の時刻"), does: { en: "When that daily booking runs, not when posts go out: the studio picks good hours for those." } },
  "plan.aheadDays": { group: "post", type: "number", min: 1, max: 60, what: T("Days booked ahead", "何日先まで予約するか"), does: { en: "How many days ahead it books." } },
  "plan.themeDays": { group: "post", type: "number", min: 0, max: 14, what: T("Days between videos on one theme", "同じ話題をあける日数"), does: { en: "The same theme rests this many days." } },
  "plan.tiktokPerDay": { group: "post", type: "number", min: 1, max: 4, what: T("TikTok posts a day", "TikTokの1日の投稿数"), does: { en: "At most this many a day on TikTok. One is a good start." } },
  "plan.tiktokEvery": { group: "post", type: "number", min: 1, max: 14, what: T("Days between TikTok posts", "TikTokの投稿の間隔（日）"), does: { en: "How many days to leave between two videos on TikTok. 1 is every day." } },
  "drafts.kinds": { group: "make", type: "kinds", max: 3, what: T("Kinds of video", "動画の種類"), does: { en: "What the project's videos are, one to three: new videos are made as each in turn, and the cut, pace, sound and words follow. Settle it first." } },
  "drafts.on": { group: "make", type: "switch", what: T("Make drafts from new footage", "新しい素材から下書きを作る"), does: { en: "New footage becomes drafts by itself. They wait for the person." } },
  "drafts.perDay": { group: "make", type: "number", min: 1, max: 10, what: T("Drafts a day", "1日の下書きの数"), does: { en: "At most this many a day." } },
  "drafts.queueDays": { group: "make", type: "number", min: 1, max: 60, what: T("Stop when this many days are covered", "何日分たまったら休むか"), does: { en: "No new drafts while approved and booked videos already cover this many days." } },
  "learn.steer": { group: "make", type: "switch", what: T("Use what worked", "うまくいった形を使う"), does: { en: "New videos lean towards what people watched." } },
  "learn.explore": { group: "make", type: "number", min: 0, max: 60, what: T("Percent that try something new", "新しい試みの割合（%）"), does: { en: "How many of 100 videos try something else." } },
  "goals.on": { group: "week", type: "switch", what: T("Weekly goals", "今週の目標"), does: { en: "Three small goals a week on Today." } },
  "goals.film": { group: "week", type: "number", own: true, min: 1, max: 50, what: T("Clips to film a week", "週に撮る数"), does: { en: "null: the person's own pace." } },
  "goals.make": { group: "week", type: "number", own: true, min: 1, max: 20, what: T("Videos to make a week", "週に作る数"), does: { en: "null: the person's own pace." } },
  "goals.post": { group: "week", type: "number", own: true, min: 1, max: 20, what: T("Posts a week", "週に出す数"), does: { en: "null: the person's own pace." } },
  "goals.filmDay": { group: "week", type: "filmday", what: T("Next filming day", "次の撮影日"), does: { en: "{day: YYYY-MM-DD, time: HH:MM, what: a few words}, or null for none." } },
  "theme.preset": { group: "make", type: "preset", adds: true, what: T("New theme, ready-made", "新しいテーマ（既製）"), does: { en: "Adds a ready-made story as a theme the person can edit." } },
  "theme.add": { group: "make", type: "theme", adds: true, what: T("New theme", "新しいテーマ"), does: { en: "Adds a theme: {title, hook, lines, shots, tags}. hook is the headline the video opens with: 3 to 8 words (at most 20 Japanese letters). lines: 2 to 4, each as short. shots: 4 to 12 plain things to film, one picture each. When hook, lines or shots are not in English, add hookEn, linesEn and shotsEn (as many as there are lines and shots). Only what the person said: no prices, numbers or promises of your own." } },
  "footage.folder": { group: "make", type: "folder", adds: true, what: T("Footage folder", "素材のフォルダー"), does: { en: "A folder on the studio's computer with the person's own videos: its full path. Only one the person named. It is read, never changed." } },
};
const GROUPS = { project: T("Your project", "プロジェクト"), make: T("Making videos", "動画づくり"), post: T("Posting", "投稿"), week: T("Each week", "毎週のこと") };

/* What no agent sets up: the person does it, on this page. */
export const YOURS = [
  { id: "accounts", page: "#/accounts", what: T("Sign in to the networks", "SNSにサインインする") },
  { id: "keys", page: "#/keys/keys", what: T("Add an AI key, or change what may be spent", "AIのキーを入れる、費用の上限を変える") },
  { id: "footage", page: "#/footage/sources", what: T("Add videos from a phone, a camera or another computer", "スマホ・カメラ・別のパソコンの動画を足す") },
  { id: "review", page: "#/review", what: T("Watch the drafts and approve the good ones", "下書きを見て、良いものを承認する") },
  { id: "projects", page: "#/projects", what: T("Start another project", "別のプロジェクトを始める") },
];

/* What looks like a key or a password: it belongs in the settings page's own box, never in a plan that is shown and kept. */
/** "My password is …", as a person writes it in a chat. */
const TOLD = /\b(?:pass ?(?:word|code|phrase)|passwd|pin(?: code)?|api[ _-]?key|access token)\b\s*(?:is|was|[:=])\s*\S{4,}|(?:パスワード|暗証番号|認証コード|(?:API|api) ?キー)\s*(?:は|が|[:：=＝])\s*[!-~]{4,}/i;
const SECRET = /\b(?:sk|pk|rk)[-_][\w-]{12,}|\bgh[a-z]_\w{16,}|github_pat_\w{16,}|\bAKIA[0-9A-Z]{12,}|\bxox[a-z]-[\w-]{10,}|\bAIza[\w-]{20,}|-----BEGIN |\beyJ[\w-]{16,}\.[\w-]{16,}/;
const DAY = /^\d{4}-\d\d-\d\d$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const line = (/** @type {any} */ v, max = 400) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
/** A folder's path in one spelling, as py/studio/sources.py compares them: C:/Films/ and c:\films are one folder. */
const folderKey = (/** @type {string} */ v) => { const win = /^[A-Za-z]:/.test(v), p = (win ? win32 : posix).normalize(v).replace(/[\\/]+$/, ""); return win ? p.toLowerCase() : p; };
const isObject = (/** @type {any} */ v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const list = (/** @type {any} */ v, /** @type {string} */ id) => { if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) throw new SetupError(`${id}: a list of texts`); return [...new Set(v.map((x) => line(x, 200)).filter(Boolean))]; };
/** The same value whatever the order of its keys; for a list where order means nothing, of its items too. */
const same = (/** @type {any} */ a, /** @type {any} */ b, /** @type {string} */ type) => {
  const flat = (/** @type {any} */ v) => JSON.stringify(v ?? null, (_k, x) => (isObject(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1))) : x));
  return type === "networks" ? flat([...(a || [])].sort()) === flat([...(b || [])].sort()) : flat(a) === flat(b);
};

/** One value, checked by its setting's type and tidied. Throws a SetupError that names the setting. */
function fit(/** @type {string} */ id, /** @type {any} */ v, /** @type {any} */ f) {
  const s = SETTINGS[id], bad = (/** @type {string} */ m) => new SetupError(`${id}: ${m}`);
  switch (s.type) {
    case "switch": if (typeof v !== "boolean") throw bad("true or false"); return v;
    case "number": if (s.own && v === null) return null; if (!Number.isInteger(v) || v < /** @type {number} */ (s.min) || v > /** @type {number} */ (s.max)) throw bad(`a whole number from ${s.min} to ${s.max}${s.own ? ", or null" : ""}`); return v;
    case "choice": if (!s.of?.includes(v)) throw bad(s.of?.join(" or ") || ""); return v;
    case "text": { if (typeof v !== "string") throw bad("a text"); const t = line(v, 2000); if (t.length < (s.min || 0) || t.length > /** @type {number} */ (s.max)) throw bad(`${s.min || 0} to ${s.max} letters`); return id === "project.handle" && t ? `@${t.replace(/[^\p{L}\p{N}_.]/gu, "")}` : t; }
    case "link": { const t = typeof v === "string" ? v.trim() : "?"; if (t && (!/^https?:\/\/[^\s"'<>]+$/.test(t) || t.length > /** @type {number} */ (s.max))) throw bad("a web address that starts with https://, or empty"); return t; }
    case "tags": { const t = list(v, id).map((x) => (x.startsWith("#") ? x : `#${x}`)); if (t.length > /** @type {number} */ (s.max) || t.some((x) => !/^#[^\s#]{1,60}$/.test(x))) throw bad(`at most ${s.max} hashtags, without spaces`); return t; }
    case "words": { const t = list(v, id); if (t.length > /** @type {number} */ (s.max)) throw bad(`at most ${s.max}`); return t; }
    case "networks": { const t = list(v, id), known = f.networks.map((/** @type {any} */ n) => n.id), odd = t.find((x) => !known.includes(x)); if (odd) throw bad(`there is no network ${odd.slice(0, 40)}. There are: ${known.join(", ")}`); return t; }
    case "kinds": { const t = list(v, id), odd = t.find((x) => !f.kinds.some((/** @type {any} */ k) => k.id === x)); if (odd || t.length > /** @type {number} */ (s.max)) throw bad(odd ? `there is no kind ${odd.slice(0, 40)}. There are: ${f.kinds.map((/** @type {any} */ k) => k.id).join(", ")}` : `at most ${s.max}`); return t; }
    case "timezone": try { if (typeof v !== "string" || !/^[A-Za-z]/.test(v)) throw 0; new Intl.DateTimeFormat("en", { timeZone: v }); return v; } catch { throw bad("a time zone such as Asia/Tokyo"); }
    case "place": {
      if (v === null) return null;
      const { lat, lon, radiusKm = 2, names = [] } = isObject(v) ? v : {};
      if (![lat, lon, radiusKm].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || radiusKm <= 0 || radiusKm > 500) throw bad("{lat: -90 to 90, lon: -180 to 180, radiusKm: up to 500}, or null");
      return { lat, lon, radiusKm, awayEvents: f.now[id]?.awayEvents || [], names: list(names, id).slice(0, 10) };
    }
    case "filmday": {
      if (v === null) return null;
      const { day, time = "10:00", what = "" } = isObject(v) ? v : {};
      if (typeof day !== "string" || !DAY.test(day) || Number.isNaN(Date.parse(day)) || day < f.today) throw bad(`day: today (${f.today}) or later, like 2027-01-09`);
      if (typeof time !== "string" || !TIME.test(time)) throw bad("time: like 09:30");
      return { day, time, what: line(what, 120) };
    }
    case "preset": if (!f.presets.some((/** @type {any} */ p) => p.id === v)) throw bad(`one of ${f.presets.map((/** @type {any} */ p) => p.id).join(", ")}`); return v;
    case "folder": if (typeof v !== "string" || !/^([A-Za-z]:[\\/]|\/)/.test(v.trim())) throw bad("the full path of a folder on the studio's computer"); if (f.folders.some((/** @type {string} */ x) => folderKey(x) === folderKey(v.trim()))) throw bad("the studio has that folder already"); return v.trim();
    case "theme": {
      if (!isObject(v)) throw bad("{title, hook, lines, shots, tags}");
      const { key, title, hook, hookEn = "", lines = [], linesEn = [], shots = [], shotsEn = [], tags = [], ...more } = v;
      if (Object.keys(more).length) throw bad(`no ${Object.keys(more)[0].slice(0, 40)}; only title, hook, hookEn, lines, linesEn, shots, shotsEn, tags, key`);
      if (key !== undefined && (typeof key !== "string" || !/^[a-z][a-z0-9-]{0,23}$/.test(key))) throw bad("key: small letters, numbers and dashes");
      if (key && Object.hasOwn(f.themes, key)) throw bad(`there is a theme called ${key} already`);
      if (!line(hook)) throw bad("hook: the headline");
      const t = { ...(key ? { key } : {}), title: line(title) || line(hook), hook: line(hook), hookEn: line(hookEn), lines: list(lines, id), linesEn: list(linesEn, id), shots: list(shots, id), shotsEn: list(shotsEn, id), tags: list(tags, id) };
      if (t.shots.length < 4 || t.shots.length > 12) throw bad("shots: 4 to 12 things to film");
      if (t.lines.length > 6) throw bad("lines: at most 6");
      if (t.linesEn.length && t.linesEn.length !== t.lines.length) throw bad("linesEn: one for each line");
      if (t.shotsEn.length ? t.shotsEn.length !== t.shots.length : t.shots.some((x) => /[^\x00-\u024f\u2010-\u2027]/.test(x))) throw bad("shotsEn: each shot in English too, one for each");
      return t;
    }
  }
  throw bad("this cannot be set");
}

/**
 * @typedef {{key: string, set: string, was: any, to: any, why: string, show?: {title?: any, hook?: any}, state?: "set"|"failed"|"changed"|"out"|"back"|"kept", problem?: string, made?: any}} Row
 * @typedef {{id: string, wish: string, summary: string, by: string, at: number, rows: Row[], questions: {ask: string, choices: string[], many?: boolean, why?: string, best?: string[], because?: string, hint?: string, sets?: string}[], had?: Row[], talk?: {who: string, say: string, go?: string[]}[], said?: number, used?: boolean, ready?: boolean, left: {id: string, why: string}[], done?: number, undone?: number}} Plan
 * @param {{file: string, facts: () => Promise<any>, write: (set: string, to: any, lang?: string) => Promise<any>, remove: (set: string, made: any) => Promise<any>, check?: (set: string, to: any) => Promise<any>, changed?: () => void, now?: () => number}} use
 */
export function createSetup({ file, facts, write, remove, check = async (_s, to) => to, changed = () => {}, now = Date.now }) {
  /** @type {{waiting: Plan|null, past: Plan[], away?: Plan|null}} */ let kept = { waiting: null, past: [] };
  try { const v = JSON.parse(readFileSync(file, "utf8")); kept = { waiting: v.waiting || null, past: Array.isArray(v.past) ? v.past : [], away: v.away || null }; } catch { /* the first time */ }
  const save = () => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(`${file}.part`, JSON.stringify(kept, null, 1)); renameSync(`${file}.part`, file); changed(); };
  const problem = (/** @type {any} */ e) => line(e?.message || String(e), 300);
  let busy = false;
  /** One at a time: a second press while the first still writes is refused. */
  async function alone(/** @type {() => Promise<any>} */ work) {
    if (busy) throw new SetupError("The studio is setting this up now.", "busy", 409);
    busy = true;
    try { return await work(); } finally { busy = false; }
  }
  const dress = (/** @type {Row[]} */ rows) => rows.map((r) => ({ ...r, what: SETTINGS[r.set]?.what || T(r.set, r.set), group: SETTINGS[r.set]?.group || "project", type: SETTINGS[r.set]?.type || "text", adds: Boolean(SETTINGS[r.set]?.adds) }));
  const dressed = (/** @type {Plan|null} */ p) => p && { ...p, rows: dress(p.rows), ...(p.had ? { had: dress(p.had) } : {}),
    left: p.left.map((l) => ({ ...YOURS.find((y) => y.id === l.id), ...l })) };
  const state = () => ({ waiting: dressed(kept.waiting), last: dressed(kept.past[0] || null), away: kept.away ? { id: kept.away.id, n: kept.away.rows.length } : null, groups: GROUPS });

  /** What a project that is set up already has, as rows for the page. `used`: it has made videos, or has its own project file, whatever was never written into Settings. Nothing for a new one: the networks and the clock have a value from the start. */
  const HAS = ["project.name", "project.about", "project.noPrices", "project.timezone", "networks", "drafts.kinds", "goals.make", "goals.post"];
  /** Is this a project in use? Settled with the first word of a plan and kept with it: a video that gets ready in the middle, or a studio that starts again, ends nobody's
   *  first setup. Left alone for half a day it is looked at anew: a setup that somebody began and forgot asks a studio in use nothing (30 Dec 2026). */
  const inUse = (/** @type {any} */ f, p = kept.waiting) => (p?.used === false && now() - (p.said || p.at) < 12 * 3600_000 ? false : Boolean(f.used));
  const has = (/** @type {any} */ f) => (inUse(f) || f.now["project.about"] || f.now["drafts.kinds"]?.length ? dress(HAS.filter((id) => { const v = f.now[id]; return Array.isArray(v) ? v.length : v; }).map((id) => ({ key: `had-${id}`, set: id, was: f.now[id], to: f.now[id], why: "" }))) : []);

  /** Everything that can be set, with its value now. */
  async function options(/** @type {any} */ had = null) {
    const f = had || await facts();
    return { settings: Object.entries(SETTINGS).map(([id, s]) => ({ id, group: s.group, what: s.what, does: s.does.en, type: s.type,
      ...(s.adds ? { adds: true } : { now: f.now[id] ?? null }), ...(s.min !== undefined ? { min: s.min } : {}), ...(s.max !== undefined ? { max: s.max } : {}),
      ...(s.of ? { choices: s.of } : s.type === "kinds" ? { choices: (f.kinds || []).map((/** @type {any} */ k) => ({ id: k.id, what: `${k.name.en}. ${k.about.en}`, name: k.name })) } : s.type === "networks" ? { choices: f.networks } : s.type === "preset" ? { choices: f.presets } : {}),
      ...(s.type === "theme" ? { there: Object.entries(f.themes).map(([key, t]) => ({ key, title: /** @type {any} */ (t).title })) } : s.type === "folder" ? { there: f.folders } : {}),
      ...(id === "project.name" && f.others?.length ? { taken: f.others } : {}),  // names of other projects here: refused
      ...(f.fixed.includes(id) ? { fixed: true } : {}) })), yours: YOURS, today: f.today, used: inUse(f), ...(f.viewOnly ? { viewOnly: true } : {}), has: has(f), ...state() };
  }

  const secret = (/** @type {any} */ v) => { if (SECRET.test(typeof v === "string" ? v : JSON.stringify(v))) throw new SetupError("There is something that looks like a key or a password in it. Leave it out: the person types keys into Settings themselves.", "secret"); };
  const blank = (/** @type {string} */ wish, /** @type {string} */ by) => /** @type {Plan} */ ({ id: randomBytes(5).toString("hex"), wish, summary: "", by: line(by, 40), at: now(), rows: [], questions: [], left: [], talk: [] });
  /** A question as the page shows it: the answers to press, which of them is the best guess and why, why it is asked, an example to type from, and the setting it is about. */
  const asked = (/** @type {any[]} */ list_) => list_.map((q) => {
    const choices = Array.isArray(q?.choices) ? [...new Set(q.choices.map((/** @type {any} */ x) => line(String(x), 60)).filter(Boolean))].slice(0, 24) : [];
    const best = (Array.isArray(q?.best) ? q.best : [q?.best]).map((/** @type {any} */ x) => line(x, 60)).filter((/** @type {string} */ x) => choices.includes(x)).slice(0, q?.many ? 24 : 1), more = { why: line(q?.why, 160), because: best.length ? line(q?.because, 120) : "", hint: line(q?.hint, 120), sets: Object.hasOwn(SETTINGS, String(q?.sets)) ? String(q.sets) : "" };
    return { ask: line(q?.ask, 200), choices, ...(q?.many ? { many: true } : {}), ...(best.length ? { best } : {}), ...Object.fromEntries(Object.entries(more).filter(([, v]) => v)) };
  }).filter((q) => q.ask);
  const twin = (/** @type {Row} */ a, /** @type {Row} */ b) => a.set === b.set && (!SETTINGS[a.set].adds || same(a.to, b.to, SETTINGS[a.set].type) || (a.to?.title && a.to.title === b.to?.title));

  /** Pages of the studio an answer leads to, by their address without "#/". */
  const goes = (/** @type {any} */ list_) => (Array.isArray(list_) ? list_ : []).map(String).filter((x) => /^[a-z][\w./-]{0,80}(?:\?[\w.=&%+-]{1,120})?$/i.test(x)).slice(0, 2);

  /** Take a plan, or with `add` more of the one that waits: a setting named again takes the place of the first. All of it or
   *  nothing. `f`: facts read a moment ago, for a chat that sends one line at a time. */
  async function propose(/** @type {any} */ b = {}, by = "", f = /** @type {any} */ (null)) {
    const old = b.add && kept.waiting, wish = line(b.wish, 2000) || (old ? old.wish : ""), changes = b.changes ?? [], questions = b.questions ?? [], left = b.left ?? [], out = b.take_out ?? [];
    if (!wish) throw new SetupError("wish: what the person asked for, in their own words");
    if (!Array.isArray(changes) || changes.length > 40) throw new SetupError("changes: a list of at most 40 {set, to, why}");
    if (!Array.isArray(questions) || questions.length > 3) throw new SetupError("questions: at most three");
    if (!Array.isArray(left)) throw new SetupError("left: a list of {id, why}");
    if (!Array.isArray(out)) throw new SetupError("take_out: a list of settings");
    if (!changes.length && !questions.length && !(old && (out.length || b.say || b.ready))) throw new SetupError("changes: at least one {set, to, why}, or a question");
    secret(b);
    if (!b.add && kept.waiting?.by === "chat" && kept.waiting.rows.length) throw new SetupError("The person is building a plan on the page right now. Send add: true to add to it; a new one would erase their answers.", "conflict", 409);
    f ||= await facts();
    const seen = /** @type {Row[]} */ ([]), already = /** @type {string[]} */ ([]);
    for (const c of changes) {
      const id = isObject(c) ? String(c.set) : "";
      if (!Object.hasOwn(SETTINGS, id)) throw new SetupError(`${id.slice(0, 60) || "set"}: not something that can be set up this way. setup_options lists what can.`);
      if (f.fixed.includes(id)) throw new SetupError(`${id}: fixed in this project`);
      const s = SETTINGS[id];
      let to = fit(id, c.to, f);
      const r = /** @type {Row} */ ({ key: randomBytes(3).toString("hex"), set: id, was: s.adds ? null : f.now[id] ?? null, to, why: line(c.why, 240) });
      if (seen.some((x) => twin(x, r))) throw new SetupError(`${id}: twice in one plan`);
      if (!s.adds && same(f.now[id], to, s.type)) { already.push(id); continue; }
      try { r.to = to = await check(id, to); } catch (e) { throw e?.code === "name_taken" ? new SetupError(problem(e), e.code, 409) : new SetupError(`${id}: ${problem(e)}`); }
      if (s.type === "preset") { const p = f.presets.find((/** @type {any} */ x) => x.id === to); r.show = { title: p?.name, hook: p?.hook, ...(p?.shots ? { shots: p.shots } : {}) }; }
      if (s.type === "kinds") r.show = { names: Object.fromEntries(f.kinds.map((/** @type {any} */ k) => [k.id, k.name])) };
      seen.push(r);
    }
    if (busy) throw new SetupError("The studio is setting up the plan before this one.", "busy", 409);
    if (old && kept.waiting?.id !== old.id) throw new SetupError("That plan is not waiting any more.", "conflict", 409);  // put away while its values were checked
    // Read again here: while the values were checked, the person may have said more.
    const before = b.add ? kept.waiting : null, rows = (before?.rows || []).filter((r) => !out.includes(r.set) && !out.includes(r.key) && !already.includes(r.set));
    for (const r of seen) { const n = rows.findIndex((x) => twin(x, r)); if (n < 0) rows.push(r); else if (!same(rows[n].to, r.to, SETTINGS[r.set].type)) rows[n] = r; }
    // What they said and is so already: no change, but the page shows it, so an answer is never met with nothing.
    const had = [...(before?.had || []).filter((h) => !already.includes(h.set)), ...already.map((id) => ({ key: `had-${id}`, set: id, was: f.now[id], to: f.now[id], why: "" }))].filter((h) => !out.includes(h.set) && !rows.some((r) => r.set === h.set));
    if (!rows.length && !questions.length && !b.say && !before) throw new SetupError(`Everything in it is set that way already: ${already.join(", ")}.`, "already");
    const p = before ? { ...before } : blank(wish, by); p.used = inUse(f, before);
    // In the chat (keep) a question stays until it is answered: a setting that came after it in the same
    // breath wiped it, and the page went to the list with the question unanswered (filmed, 30 Dec 2026).
    const open = !b.keep || b.questions || b.ready ? [] : (before?.questions || []).filter((q) => !q.sets || !seen.some((r) => r.set === q.sets));
    Object.assign(p, { rows, had, questions: b.questions ? asked(questions) : open, ...(line(b.summary, 400) ? { summary: line(b.summary, 400) } : {}), ...(b.ready ? { ready: true } : { ready: questions.length || open.length ? false : p.ready || false }) });
    const mine = left.map((/** @type {any} */ l) => ({ id: String(l?.id), why: line(l?.why, 200) })).filter((/** @type {any} */ l) => YOURS.some((y) => y.id === l.id));
    p.left = [...p.left.filter((x) => !mine.some((/** @type {any} */ l) => l.id === x.id)), ...mine].slice(0, YOURS.length);
    p.talk = [...(p.talk || []), ...(line(b.say, 400) ? [{ who: "agent", say: line(b.say, 400), ...(goes(b.go).length ? { go: goes(b.go) } : {}) }] : []), ...(b.questions ? p.questions : []).map((q) => ({ who: "agent", say: q.ask }))].slice(-60);
    kept.waiting = p; save();
    return { plan: dressed(p), same: already };
  }

  /** The person's own words, on the page: part of the plan's wish and of the chat. */
  function hear(/** @type {string} */ text, by = "", f = /** @type {any} */ (null)) {
    const say = line(text, 600);
    if (!say) throw new SetupError("text: what you want to say");
    if (SECRET.test(say) || TOLD.test(say)) throw new SetupError("That looks like a password or a key, so it went nowhere. Keep those out of the chat: you type them into Settings yourself.", "secret");
    if (busy) throw new SetupError("The studio is setting this up now.", "busy", 409);
    const p = kept.waiting ? { ...kept.waiting } : blank("", by);
    if (by) p.by = line(by, 40);
    if (f) p.used = inUse(f);
    const last = p.talk?.at(-1), again = last?.who === "you" && last.say === say;
    if (!again) p.wish = line(p.wish ? `${p.wish}\n${say}`.slice(-2000) : say, 2000); p.questions = []; p.ready = false;
    if (!again) p.talk = [...(p.talk || []), { who: "you", say }].slice(-60);
    p.said = now(); kept.waiting = p; save();
    return state();
  }

  /** Whose chat the plan is from now on. */
  const mine = (/** @type {string} */ by) => { if (kept.waiting) { kept.waiting = { ...kept.waiting, by: line(by, 40) }; save(); } };

  const apply = (/** @type {string} */ id, /** @type {(number|string)[]|undefined} */ only = undefined) => alone(async () => {
    const p = kept.waiting;
    if (!p || p.id !== id) throw new SetupError("That plan is not waiting any more. Look at the newest one.", "conflict", 409);
    if (only !== undefined && !Array.isArray(only)) throw new SetupError("only: the keys of the rows to set");
    // By its key a row is exactly the one the person saw: a chat may have changed the plan while they looked.
    if (only?.some((k) => (typeof k === "number" ? !p.rows[k] : !p.rows.some((r) => r.key === k)))) throw new SetupError("The plan has changed since. Look at it once more.", "conflict", 409);
    if (!p.rows.length || only?.length === 0) throw new SetupError("Nothing in it is chosen.");
    const f = await facts();
    p.done = now(); kept.waiting = null; delete p.talk; delete p.had;
    kept.past = [p, ...kept.past].slice(0, 10);
    for (const [n, r] of p.rows.entries()) r.state = only && !only.includes(n) && !only.includes(r.key) ? "out" : !SETTINGS[r.set]?.adds && !same(f.now[r.set], r.was, SETTINGS[r.set]?.type) ? "changed" : undefined;
    const todo = p.rows.filter((r) => !r.state).sort((a, b) => Number(SETTINGS[a.set].last || false) - Number(SETTINGS[b.set].last || false));
    for (const r of todo) {
      // Said before the last one is written: that one restarts the studio, and the page has to find the result afterwards.
      if (SETTINGS[r.set].last) { r.state = "set"; save(); }
      try { const made = await write(r.set, r.to, /[\u3040-\u30ff\u4e00-\u9fff]/.test(p.wish) ? "ja" : "en"); if (made !== undefined && SETTINGS[r.set].adds) r.made = made; r.state = "set"; }
      catch (e) { r.state = "failed"; r.problem = problem(e); }
    }
    save();
    return state();
  });

  const undo = (/** @type {string} */ id) => alone(async () => {
    const p = kept.past[0];
    if (!p || p.id !== id) throw new SetupError("Only the last setup can be undone.", "conflict", 409);
    if (p.undone) throw new SetupError("It is undone already.", "conflict", 409);
    const todo = p.rows.filter((r) => r.state === "set").reverse().sort((a, b) => Number(SETTINGS[a.set].last || false) - Number(SETTINGS[b.set].last || false));
    if (!todo.length) throw new SetupError("There is nothing to undo.", "conflict", 409);
    const f = await facts();
    p.undone = now();
    for (const r of todo) {
      const s = SETTINGS[r.set];
      if (!s.adds && !same(f.now[r.set], r.to, s.type)) { r.state = "kept"; continue; }
      if (s.last) { r.state = "back"; save(); }
      try {
        if (s.adds) await remove(r.set, r.made);
        else await write(r.set, s.type === "filmday" && r.was && r.was.day < f.today ? null : r.was);
        r.state = "back";
      } catch (e) { r.state = "kept"; r.problem = problem(e); }
    }
    save();
    return state();
  });

  function drop(/** @type {string} */ id) {
    if (kept.waiting?.id !== id) throw new SetupError("That plan is not waiting any more.", "conflict", 409);
    kept.away = kept.waiting; kept.waiting = null; save();
    return state();
  }
  /** A chat that only asked and changes nothing: it goes, and the plan that was thrown away before it can still come back. */
  function fold(/** @type {string} */ id) { if (kept.waiting?.id === id && !kept.waiting.rows.length) { kept.waiting = null; save(); } return state(); }
  /** The plan that was thrown away last, back again: one press is quickly made. */
  function back(/** @type {string} */ id) {
    if (kept.away?.id !== id || kept.waiting) throw new SetupError("That plan cannot come back any more.", "conflict", 409);
    kept.waiting = kept.away; kept.away = null; save();
    return state();
  }
  return { facts, has, inUse, options, state, propose, hear, mine, apply, undo, drop, fold, back };
}
