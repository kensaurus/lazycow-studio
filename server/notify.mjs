/**
 * FILE: server/notify.mjs
 * PURPOSE: Alerts: the studio tells a person, away from the computer, when something needs them. One place of their
 *          choice: an ntfy topic (a push on the phone; ntfy.sh or their own server) or a webhook (a JSON POST for
 *          Zapier, n8n, Make or their own program). Off until someone gives an address.
 * OVERVIEW: No detector of its own. alertsNow() turns what the studio already knows into alerts: the Problems list
 *           (server/problems.mjs marks its posts and sign-ins with `alert`), the reels that wait for a yes or no
 *           (server/counts.mjs), the next filming day (server/game.mjs) and film-next.json (py/studio/service.py). createAlerts() remembers what was sent and
 *           sends what is new: tick() after each problems check, test() for the button.
 *           Each problem is sent once. A problem that ended and comes back more than BACK_MS later is a new one; a
 *           shorter gap is a check that could not look. What went on before an event was switched on is not sent, except a
 *           sign-in that is ending, which is still to be acted on.
 * FILES: <data>/alerts.json (the choices, no secret), <data>/alerts-state.json (what was sent, by key),
 *        <data>/secrets/alerts.bin (the address and the key, sealed: py/studio/alert_key.py).
 * PRIVACY: Whoever has the address can read or fake the alerts, so it is a secret: it never leaves in an answer (only
 *          its host), an error or a log line. clean() takes e-mail addresses, file paths, link paths and keys out of every text.
 * NOTES: Nothing waits for a send and a failed one never throws: posting goes on. docs/integrations.md documents the
 *        JSON (version 1) and the signature; change WEBHOOK_VERSION when a field goes away or changes its meaning.
 * DEPENDENCIES: node:crypto, node:fs, node:path, ./counts.mjs, ./problems.mjs
 */
import { createHash, createHmac } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { join } from "node:path";
import { isShelved, waitsForReview } from "./counts.mjs";
import { HELPER_RUN_RX } from "./problems.mjs";

export const WEBHOOK_VERSION = 1;
/** The switches a person sees; a sign-in is one switch and two events (signin.expiring, signin.expired). */
export const SWITCHES = ["post.failed", "post.missed", "signin", "reel.ready", "film.plan", "film.next"];
const switchOf = (/** @type {string} */ event) => (event.startsWith("signin.") ? "signin" : event);
const HOUR = 3600e3, BACK_MS = 12 * HOUR, FORGET_MS = 60 * 24 * HOUR;
const FILM_HOUR = 9;  // the weekly list goes out from this hour, in the audience's time
// After one alert, the next of the same kind waits this long, so ten reels made one after another are one or two messages.
const gapOf = (/** @type {string} */ event) => (event === "reel.ready" ? HOUR : 10 * 60e3);
const fail = (/** @type {string} */ message, code = "bad_input", status = 400) => Object.assign(new Error(message), { status, code });

/* ---------- what a message may hold ---------- */

/** A text without e-mail addresses, file paths, keys, or more of a link than its host. */
export function clean(/** @type {unknown} */ text, max = 400) {
  const s = String(text ?? "")
    .replace(/\bhttps?:\/\/([^\s/?#"'<>]*@)?([^\s/?#"'<>()]+)[^\s"'<>]*/gi, "$2")
    .replace(/\bfile:\/\/\S+/gi, "…")
    .replace(/(?:\b[A-Za-z]:|\\)[\\/](?:[^\\/:*?"<>|\r\n]+[\\/])*[^\\/:*?"<>|\r\n\s]*/g, "…")
    .replace(/(^|[\s"'(=:])~?\/(?:[^\s/"'<>|][^/\r\n"'<>|]*\/)+[^\s"'<>|)]*/g, "$1…")
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, "…")
    .replace(/\b(bearer|basic)\s+[\w.~+/=-]{6,}/gi, "$1 …")
    .replace(/\b([\w-]*(?:token|secret|password|passwd|api[_-]?key|signature))(["']?\s*[=:]\s*["']?)[^\s"'&,;]+/gi, "$1$2…")
    // A long run of mixed letters and digits is a key; a reel's own name is all lower case with dashes.
    .replace(/[A-Za-z0-9_+/=.-]{20,}/g, (w) => (/[A-Z]/.test(w) && /\d/.test(w)) || /[0-9a-f]{32}/i.test(w) ? "…" : w)
    .replace(/[^\S\n]+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Text cut to at most `bytes` of UTF-8 (ntfy turns a longer message into a file). */
function fits(/** @type {string} */ text, bytes = 3500) {
  let s = text;
  while (Buffer.byteLength(s) > bytes) s = s.slice(0, Math.floor(s.length * 0.9));
  return s === text ? s : `${s}…`;
}

/** The address a person typed, checked: {address, host}. For ntfy a bare topic name means ntfy.sh. Says why when refused. */
export function checkAddress(/** @type {string} */ kind, /** @type {unknown} */ typed) {
  let raw = String(typed ?? "").trim();
  if (kind === "ntfy" && /^[A-Za-z0-9_-]{1,64}$/.test(raw)) raw = `https://ntfy.sh/${raw}`;
  /** @type {URL} */ let u;
  try { u = new URL(raw); } catch { throw fail(kind === "ntfy" ? "address: your ntfy topic, or its full https:// address" : "address: a full https:// or http:// address"); }
  if (!["https:", "http:"].includes(u.protocol)) throw fail("address: only https:// or http://");
  if (raw.length > 2000) throw fail("address: at most 2000 characters");
  if (u.username || u.password) throw fail("address: without a name and password in it. Put an access token in the key field.");
  if (kind === "ntfy" && (!/^\/(?:[^/]+\/)*[A-Za-z0-9_-]{1,64}$/.test(u.pathname) || u.search)) throw fail("address: an ntfy address ends with the topic, like https://ntfy.sh/your-topic");
  u.hash = "";
  return { address: u.href, host: u.host };
}

/* ---------- what is worth an alert now ---------- */

/**
 * @typedef {{key: string, event: string, level: string, title: string, detail: string, reel?: string|null, network?: string|null, at?: string|null, page?: string|null}} Alert
 */

/** The alerts in the Problems list. `ja`: in Japanese. @returns {Alert[]} */
export function problemAlerts(/** @type {any[]} */ problems, ja = false) {
  return problems.flatMap((p) => {
    // A booking through Chrome that stopped wrote no row in the posting log: only its job says so.
    const run = HELPER_RUN_RX.exec(p.id || "");
    const a = p.alert || (run ? { event: "post.failed", reel: run[1], network: run[2] } : null);
    if (!a) return [];
    const words = (ja && p.ja) || p;
    return [{ key: a.event.startsWith("signin.") ? `${a.event}:${p.id}` : p.id, event: a.event, level: p.level, title: clean(words.title, 160), detail: clean(words.detail),
      reel: a.reel || null, network: a.network || null, at: a.at || null, page: p.fix?.href?.startsWith("#/") ? p.fix.href : null }];
  });
}

/** The reels that wait for a yes or no (the same rule as Today's number). @returns {Alert[]} */
export function reelAlerts(/** @type {any[]} */ reels, /** @type {any[]} */ posts, /** @type {string[]} */ busy, ja = false) {
  const shelved = new Set(posts.filter((p) => p.status === "skipped").map((p) => p.slug));
  return reels.filter((r) => waitsForReview(r, { busy: busy.includes(r.slug), shelved: shelved.has(r.slug) && isShelved(posts.filter((p) => p.slug === r.slug)) }))
    .map((r) => ({ key: `reel:${r.slug}`, event: "reel.ready", level: "info", title: clean(ja ? `${r.slug}の確認をお願いします` : `${r.slug} is ready to review`, 160),
      detail: clean(r.title || r.headline || "", 120), reel: r.slug, page: `#/reel/${r.slug}` }));
}

/** The filming day a person set on the pasture, from an hour before it to an hour after. @returns {Alert[]} */
export function planAlerts(/** @type {{day: string, time: string, what: string, at: number}|null|undefined} */ plan, /** @type {number} */ now, ja = false) {
  if (!plan || now < plan.at - HOUR || now > plan.at + HOUR) return [];
  return [{ key: `plan:${plan.day}T${plan.time}`, event: "film.plan", level: "info", title: ja ? `${plan.time}から撮影です` : `Time to film at ${plan.time}`, detail: clean(plan.what, 120), at: new Date(plan.at).toISOString(), page: "#/pasture" }];
}

/** The film-next list: themes without a fresh opening shot. @returns {Alert[]} */
export function filmAlerts(/** @type {any} */ file, ja = false) {
  return (Array.isArray(file?.data) ? file.data : []).map((/** @type {any} */ t) => ({ key: `film:${t.theme}`, event: "film.next", level: "info",
    title: clean((ja && t.needJa) || t.need || t.title || t.theme, 160), detail: ja ? `未使用のクリップ：${Number(t.left) || 0}本` : `fresh clips left: ${Number(t.left) || 0}`, page: "#/footage" }));
}

/** The latest day (YYYY-MM-DD) on which the weekly list was due by now: `day` 0 Sunday to 6 Saturday, from 9:00 in `tz`. */
export function filmDay(/** @type {number} */ now, day = 5, tz = "") {
  const at = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { ...(tz ? { timeZone: tz } : {}), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(now).map((p) => [p.type, p.value]));
  const today = Date.UTC(+at.year, +at.month - 1, +at.day);
  const back = (new Date(today).getUTCDay() - day + 7) % 7 || (+at.hour < FILM_HOUR ? 7 : 0);
  return new Date(today - back * 24 * HOUR).toISOString().slice(0, 10);
}

/* ---------- the message ---------- */

const MANY = /** @type {Record<string, [string, string]>} */ ({
  "post.failed": ["{n} posts did not go out", "投稿{n}件ができませんでした"], "post.missed": ["{n} posts were missed", "投稿{n}件が出ていません"],
  "signin.expiring": ["{n} sign-ins end soon", "サインイン{n}件がもうすぐ切れます"], "signin.expired": ["{n} sign-ins ended", "サインイン{n}件が切れました"],
  "reel.ready": ["{n} reels are ready to review", "リール{n}本の確認をお願いします"], "film.plan": ["{n} filming days", "撮影の予定が{n}件"], "film.next": ["What to film next ({n})", "次に撮るもの（{n}）"],
});
const TEST = [["This is a test", "Alerts from Lazycow Studio arrive here."], ["テストです", "Lazycow Studioのお知らせがここに届きます。"]];
const SHOWN = 10;

/** One message about alerts of one event: the version 1 JSON that a webhook gets; ntfy gets its title and body. */
export function messageOf(/** @type {string} */ event, /** @type {Alert[]} */ alerts, /** @type {{ja?: boolean, now: number, project: {id: string, name: string}, studio: string}} */ { ja = false, now, project, studio }) {
  const test = event === "test", list = event === "film.next" || alerts.length > 1;
  const title = test ? TEST[+ja][0] : list ? MANY[event][+ja].replace("{n}", String(alerts.length)) : alerts[0].title;
  const body = test ? TEST[+ja][1] : !list ? alerts[0].detail
    : [...alerts.slice(0, SHOWN).map((a) => `・${a.title}${event === "film.next" ? ` (${a.detail})` : ""}`), ...(alerts.length > SHOWN ? [ja ? `ほか${alerts.length - SHOWN}件` : `and ${alerts.length - SHOWN} more`] : [])].join("\n");
  const id = createHash("sha256").update(JSON.stringify([project.id, event, test ? now : alerts.map((a) => a.key).sort()])).digest("hex").slice(0, 24);
  return { version: WEBHOOK_VERSION, id, event, test, at: new Date(now).toISOString(), language: ja ? "ja" : "en",
    studio: { name: "Lazycow Studio", version: studio }, project: { id: project.id, name: clean(project.name, 80) },
    title, body, text: body ? `${title}\n${body}` : title,
    items: alerts.map((a) => ({ id: a.key, level: a.level, title: a.title, detail: a.detail, reel: a.reel || null, network: a.network || null, at: a.at || null, page: a.page || null })) };
}

/** The signature of a webhook: HMAC-SHA256 over "<timestamp>.<body>", in hex. The receiver works out the same and compares. */
export const signature = (/** @type {string} */ secret, /** @type {string} */ stamp, /** @type {string} */ body) => createHmac("sha256", secret).update(`${stamp}.${body}`).digest("hex");

const ICONS = /** @type {Record<string, string>} */ ({ test: "wave", "reel.ready": "clapper", "film.next": "movie_camera" });
/** The HTTP request for a message: {url, headers, body}. */
export function requestOf(/** @type {string} */ kind, /** @type {{address: string, key?: string}} */ { address, key = "" }, /** @type {ReturnType<typeof messageOf>} */ m) {
  const headers = /** @type {Record<string, string>} */ ({ "content-type": "application/json; charset=utf-8", "user-agent": `LazycowStudio/${m.studio.version}` });
  if (kind === "ntfy") {  // JSON to the server's own address, so a title in any language arrives whole (docs.ntfy.sh/publish, "Publish as JSON")
    const at = address.lastIndexOf("/") + 1;
    if (key) headers.authorization = `Bearer ${key}`;
    const loud = m.items.some((i) => i.level === "red");
    return { url: address.slice(0, at), headers, body: JSON.stringify({ topic: address.slice(at), title: m.title, message: fits([m.body, m.project.name].filter(Boolean).join("\n— ")) || m.title,
      priority: loud ? 4 : m.event === "film.next" ? 2 : 3, tags: [ICONS[m.event] || "warning"] }) };
  }
  const body = JSON.stringify(m);
  Object.assign(headers, { "x-lazycow-event": m.event, "x-lazycow-delivery": m.id });
  if (key) {
    const stamp = String(Math.floor(Date.parse(m.at) / 1000));
    Object.assign(headers, { "x-lazycow-timestamp": stamp, "x-lazycow-signature": `sha256=${signature(key, stamp, body)}` });
  }
  return { url: address, headers, body };
}

/* Why a send failed, in words that never hold the address: [English, 日本語]. */
const WHY = /** @type {Record<string, [string, string]>} */ ({
  timeout: ["No answer in time.", "時間内に返事がありませんでした。"], ENOTFOUND: ["There is no such address.", "そのアドレスは見つかりません。"], EAI_AGAIN: ["This computer looks offline.", "このパソコンはオフラインのようです。"],
  ECONNREFUSED: ["Nothing answers at that address.", "そのアドレスからは返事がありません。"], network: ["The connection failed.", "接続できませんでした。"],
  redirect: ["The address leads to another one, which the studio does not follow. Give the final address.", "別のアドレスへ転送されました。スタジオは転送先へは送りません。最終的なアドレスを入れてください。"],
  denied: ["It was refused ({s}): check the address and the key.", "拒否されました（{s}）。アドレスとキーを確かめてください。"], busy: ["It takes no more messages now ({s}).", "今はこれ以上受け付けていません（{s}）。"], answer: ["It answered with an error ({s}).", "エラーが返りました（{s}）。"],
});

/** Errors where nothing can have arrived: this computer is offline, or nobody is at the address. */
const NOT_SENT = ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ENETUNREACH", "EHOSTUNREACH"];

/** Whether anybody takes a connection there: after a timeout it tells a machine that is off (nothing arrived) from a slow one. */
export function reachable(/** @type {string} */ url, ms = 3000) {
  return /** @type {Promise<boolean>} */ (new Promise((done) => {
    const u = new URL(url), s = connect({ host: u.hostname.replace(/^\[|\]$/g, ""), port: Number(u.port) || (u.protocol === "https:" ? 443 : 80) });
    const end = (/** @type {boolean} */ yes) => { s.destroy(); done(yes); };
    s.setTimeout(ms, () => end(false)).once("connect", () => end(true)).once("error", () => end(false));
  }));
}

/**
 * One message sent, with up to two more tries when the other side did not answer or had an error of its own. Never throws.
 * `unsent`: nothing can have arrived (after a timeout it may have).
 * @returns {Promise<{ok: boolean, status: number|null, error: string|null, ja: string|null, unsent?: boolean}>}
 */
export async function deliver(/** @type {{url: string, headers: Record<string, string>, body: string}} */ request, { fetch: ask = fetch, reach = reachable, timeoutMs = 8000, waits = [1000, 4000] } = {}) {
  /** @type {{ok: boolean, status: number|null, error: string|null, ja: string|null, unsent?: boolean}} */ let last;
  for (let n = 0; ; n++) {
    let status = null, why = "", unsent = false;
    try {
      const r = await ask(request.url, { method: "POST", headers: request.headers, body: request.body, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
      status = r.status;
      r.body?.cancel().catch(() => {});  // its answer is not read, kept or shown
      if (status >= 200 && status < 300) return { ok: true, status, error: null, ja: null };
      why = status >= 300 && status < 400 ? "redirect" : [401, 403, 404, 410].includes(status) ? "denied" : status === 429 ? "busy" : "answer";
    } catch (/** @type {any} */ e) {
      const code = e?.name === "TimeoutError" ? "timeout" : String(e?.cause?.code || "");
      why = WHY[code] ? code : "network";
      unsent = NOT_SENT.includes(code) || (code === "timeout" && !(await reach(request.url)));
    }
    const [en, ja] = WHY[why].map((w) => w.replace("{s}", String(status)));
    last = { ok: false, status, error: en, ja, ...(unsent ? { unsent } : {}) };
    if (n >= waits.length || (status !== null && status < 500)) return last;
    await new Promise((r) => setTimeout(r, waits[n]));
  }
}

/* ---------- the choices, the memory and the round ---------- */

const read = (/** @type {string} */ file) => { try { return JSON.parse(readFileSync(file, "utf8")) || {}; } catch { return {}; } };
function write(/** @type {string} */ file, /** @type {unknown} */ data) {
  writeFileSync(`${file}.tmp`, `${JSON.stringify(data, null, 1)}\n`);
  renameSync(`${file}.tmp`, file);
}

/**
 * The alerts of one project. `vault(action, input)` runs py/studio/alert_key.py; `known()` gives what the studio knows
 * now: {problems, reels, posts, busy} (reels null: could not be read, so nothing is said about them).
 * @param {{data: string, vault: (action: "read"|"save"|"drop", input: any) => Promise<any>, known: () => Promise<any>, project: () => {id: string, name: string},
 *   studio: string, tz?: string, quiet?: boolean, now?: () => number, send?: typeof deliver}} use
 */
export function createAlerts({ data, vault, known, project, studio, tz = "", quiet = false, now = Date.now, send = deliver }) {
  const file = join(data, "alerts.json"), memory = join(data, "alerts-state.json"), sealed = join(data, "secrets", "alerts.bin");
  const sealedAt = () => { try { return statSync(sealed).mtimeMs; } catch { return 0; } };

  function settings() {
    const s = read(file), kind = s.kind === "webhook" ? "webhook" : "ntfy";
    return { on: s.on === true && sealedAt() > 0, kind, host: String(s.host || ""), hasKey: s.hasKey === true, lang: s.lang === "ja" ? "ja" : "en",
      filmDay: Number.isInteger(s.filmDay) && s.filmDay >= 0 && s.filmDay <= 6 ? s.filmDay : 5,
      events: /** @type {Record<string, boolean>} */ (Object.fromEntries(SWITCHES.map((e) => [e, s.events?.[e] !== false]))) };
  }
  /** What the page, the API and the MCP tool see: never the address or the key. */
  function view() {
    const { host, hasKey, ...s } = settings(), last = read(memory).last || null, there = !!host && sealedAt() > 0;
    return { ...s, address: { set: there, host: there ? host : null }, key: { set: there && hasKey }, last };
  }

  /** The address and key, unsealed once and kept until the sealed file changes. */
  let kept = /** @type {{at: number, secret: {address: string, key: string}}|null} */ (null);
  async function secret() {
    const at = sealedAt();
    if (!at) throw fail("Add an address first.", "no_address", 409);
    if (kept?.at !== at) kept = { at, secret: await vault("read", {}) };
    return kept.secret;
  }

  /** Change the choices. An address or key left out stays as it is; an empty address takes both away and turns alerts off. */
  async function save(/** @type {any} */ b) {
    const cur = settings(), next = { ...cur, events: { ...cur.events } };
    if (b.on !== undefined) { if (typeof b.on !== "boolean") throw fail("on: true or false"); next.on = b.on; }
    if (b.kind !== undefined) { if (!["ntfy", "webhook"].includes(b.kind)) throw fail("kind: ntfy or webhook"); next.kind = b.kind; }
    if (b.lang !== undefined) { if (!["en", "ja"].includes(b.lang)) throw fail("lang: en or ja"); next.lang = b.lang; }
    if (b.filmDay !== undefined) { if (!Number.isInteger(b.filmDay) || b.filmDay < 0 || b.filmDay > 6) throw fail("filmDay: 0 (Sunday) to 6 (Saturday)"); next.filmDay = b.filmDay; }
    if (b.events !== undefined) {
      if (!b.events || typeof b.events !== "object" || Array.isArray(b.events)) throw fail("events: {name: true or false}");
      for (const [k, v] of Object.entries(b.events)) { if (!SWITCHES.includes(k) || typeof v !== "boolean") throw fail(`events: ${SWITCHES.join(", ")}, each true or false`); next.events[k] = v; }
    }
    if (b.key !== undefined && (typeof b.key !== "string" || b.key.length > 400 || /[^\x21-\x7e]/.test(b.key.trim()))) throw fail("key: one line of plain letters, digits and signs, at most 400");
    const typed = b.address === undefined ? undefined : String(b.address ?? "").trim(), had = view().address.set;
    if (typed === "") { await vault("drop", {}); Object.assign(next, { host: "", hasKey: false, on: false }); }
    else if (typed !== undefined) {
      const { address, host } = checkAddress(next.kind, typed), key = String(b.key ?? "").trim();  // a new place never gets the old key
      await vault("save", { address, key });
      Object.assign(next, { host, hasKey: !!key });
    } else {
      if (next.kind !== cur.kind && had) throw fail("address: give the new address too when you change the kind.");
      if (b.key !== undefined) {
        const key = b.key.trim();
        await vault("save", { address: (await secret()).address, key });
        next.hasKey = !!key;
      }
    }
    if (next.on && !(typed || (had && typed === undefined))) throw fail("Add an address first.", "no_address", 409);
    mkdirSync(data, { recursive: true });
    write(file, next);
    if (typed !== undefined || b.key !== undefined || (next.on && !cur.on)) { const m = read(memory); delete m.retry; write(memory, m); }
    return view();
  }

  /** @returns {Promise<{ok: boolean, error: string|null, ja?: string|null, status?: number|null, unsent?: boolean}>} */
  async function sendOne(/** @type {string} */ event, /** @type {Alert[]} */ alerts, /** @type {ReturnType<typeof settings>} */ s) {
    const m = messageOf(event, alerts, { ja: s.lang === "ja", now: now(), project: project(), studio });
    let r;
    try { r = await send(requestOf(s.kind, await secret(), m)); }
    catch { r = { ok: false, status: null, error: "The saved address can no longer be read on this computer. Type it again.", ja: "保存したアドレスをこのパソコンで読めません。もう一度入れてください。" }; }
    const st = read(memory);
    st.last = { at: m.at, event, ok: r.ok, error: r.error, ...(r.ja ? { ja: { error: r.ja } } : {}) };
    if (r.ok) delete st.retry;  // it works again, a test too: what waits goes out at the next round
    write(memory, st);
    return r;
  }

  let running = /** @type {Promise<void>|null} */ (null);
  async function round() {
    const s = settings(), at = now(), st = read(memory);
    st.sent ||= {}; st.base ||= {}; st.went ||= {};
    const before = JSON.stringify(st);
    // An event that is off, or all of them: it starts afresh when it is switched on again.
    for (const e of SWITCHES) if (!s.on || !s.events[e]) delete st.base[e];
    if (!s.on) { if (JSON.stringify(st) !== before) write(memory, st); return; }
    const k = await known(), ja = s.lang === "ja";
    /** @type {Alert[]} */ const found = [...(k.problems ? problemAlerts(k.problems, ja) : []), ...(k.reels ? reelAlerts(k.reels, k.posts || [], k.busy || [], ja) : []), ...planAlerts(k.plan, at, ja)]
      .filter((a) => s.events[switchOf(a.event)]);
    const here = new Set(found.map((a) => a.key));
    for (const [key, x] of Object.entries(/** @type {Record<string, {at: number, gone?: number}>} */ (st.sent))) {
      if (here.has(key)) { if (x.gone && at - x.gone > BACK_MS) delete st.sent[key]; else delete x.gone; }
      else if (!(key.startsWith("reel:") ? k.reels : k.problems)) continue;  // it could not be looked at
      else if (!x.gone) x.gone = at;
      else if (at - x.gone > FORGET_MS) delete st.sent[key];
    }
    for (const e of SWITCHES) {
      if (!s.events[e] || st.base[e] || (e === "reel.ready" && !k.reels)) continue;
      st.base[e] = at;
      if (e === "film.next") st.film = filmDay(at, s.filmDay, tz);
      else if (e !== "signin") for (const a of found) if (a.event === e) st.sent[a.key] ||= { at };
    }
    const fresh = /** @type {Map<string, Alert[]>} */ (new Map());
    for (const a of found) if (!st.sent[a.key]) fresh.set(a.event, [...(fresh.get(a.event) || []), a]);
    const due = filmDay(at, s.filmDay, tz);
    if (s.events["film.next"] && due > (st.film || "")) {
      const list = filmAlerts(read(join(data, "film-next.json")), ja);
      if (list.length) fresh.set("film.next", list); else st.film = due;  // nothing to film: nothing to say this week
    }
    if (JSON.stringify(st) !== before) write(memory, st);
    if (st.retry && at < st.retry.at) return;
    for (const [event, alerts] of fresh) {
      if (at - (st.went[event] || 0) < gapOf(event)) continue;
      const r = await sendOne(event, alerts, s), m = read(memory);
      if (!r.ok) {  // kept, and tried again: after half an hour, then up to six hours apart when the place says no;
        const n = r.unsent ? 1 : (m.retry?.n || 0) + 1;  // offline stays at half an hour (nothing arrived, so nothing comes twice)
        m.retry = { n, at: at + Math.min(6 * HOUR, 0.5 * HOUR * 2 ** (n - 1)) };
        write(memory, m);
        return;
      }
      delete m.retry;
      (m.went ||= {})[event] = at;
      if (event === "film.next") m.film = due; else for (const a of alerts) (m.sent ||= {})[a.key] = { at };
      write(memory, m);
    }
  }
  /** Send what is new. Called after each problems check and never waited for; it never throws. */
  function tick() {
    if (quiet) return Promise.resolve();  // a second studio for looking only: the running one sends
    running ||= round().catch((e) => { console.error(`[alerts] ${clean(e?.message || e, 200)}`); }).finally(() => { running = null; });
    return running;
  }
  return { view, save, tick, test: async () => { await secret(); return sendOne("test", [], settings()); } };
}
