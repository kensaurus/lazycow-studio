/**
 * FILE: server/game.mjs
 * PURPOSE: The pasture: three small goals a week (film, make, send out), a place that grows with the work that is really
 *          there, and a day to film next. For GET /api/game and the MCP tool weekly_goals.
 * OVERVIEW: gameOf() counts and never writes: the days clips were filmed and videos were made (py/studio/contents.py),
 *           the posts, and the totals of GET /api/contents. createGame() keeps the person's own choices in
 *           <data>/game.json: on or off, the size of each goal, the next filming day, what the cow wears, what was cheered.
 *           planIcs() is the filming day as a calendar file.
 * NOTES: The rules, each from what studies found (docs/pasture.md names them):
 *        - Weeks, not days, and nothing is ever lost: a broken streak makes people stop, so there is none.
 *        - The goals start small, follow the person's own pace, and the person can change them.
 *        - What was made before counts from the first day.
 *        - An approval never counts. A yes that earns something is not a judgement any more.
 *        - No points, no ranking against others, no promise of views.
 * DEPENDENCIES: node:fs, node:path, counts.mjs, shared/game.json
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { stillToGo, wentOut } from "./counts.mjs";

const DAY = 864e5, WEEKS = 12, KINDS = /** @type {const} */ (["clips", "made", "out"]);
/** @typedef {{on?: boolean, sizes?: Record<string, number>, plan?: {day: string, time: string, what: string} | null, wear?: Record<string, string>, base?: {week: string, clips: number}, cheered?: string[]}} Kept */
const fail = (/** @type {string} */ message) => Object.assign(new Error(message), { status: 400, code: "bad_input" });

/** The day (YYYY-MM-DD) and the time (HH:MM) of a moment where the audience is. */
export function wall(/** @type {number} */ ms, tz = "") {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { ...(tz ? { timeZone: tz } : {}), year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ms).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
/** The moment of a day and time where the audience is. */
export function momentOf(/** @type {string} */ day, /** @type {string} */ time, tz = "") {
  const want = Date.parse(`${day}T${time}:00Z`);
  let ms = want;
  for (let i = 0; i < 2; i++) { const w = wall(ms, tz); ms += want - Date.parse(`${w.day}T${w.time}:00Z`); }
  return ms;
}
const addDays = (/** @type {string} */ day, /** @type {number} */ n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** The Monday of a day's week. */
export const mondayOf = (/** @type {string} */ day) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
const isDay = (/** @type {unknown} */ s) => typeof s === "string" && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s;
const middle = (/** @type {number[]} */ xs) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];

/**
 * @param {{game: any, contents: any, days?: {clips?: Record<string, number>, made?: Record<string, number>} | null, posts?: any[] | null, kept?: Kept, now?: number, tz?: string}} from
 */
export function gameOf({ game, contents, days, posts, kept = {}, now = Date.now(), tz = "" }) {
  const P = contents?.places || {}, count = (/** @type {string} */ id) => P[id]?.n || 0;
  const today = wall(now, tz).day, week = mondayOf(today);
  /** @type {Record<string, Record<string, any>>} */ const per = {};
  const at = (/** @type {string} */ w) => (per[w] ||= { clips: 0, made: 0, out: new Set() });
  for (const kind of /** @type {const} */ (["clips", "made"])) for (const [d, n] of Object.entries(days?.[kind] || {})) if (isDay(d) && d <= today) at(mondayOf(d))[kind] += n;
  // One video on five networks is one video that goes out. This week's booked ones count: the day is chosen, the rest runs by itself.
  for (const p of posts || []) if (p.network !== "all" && p.at && (wentOut(p, now) || stillToGo(p, now))) { const d = wall(Date.parse(p.at), tz).day, w = mondayOf(d); if (w <= week) at(w).out.add(p.slug); }
  const line = (/** @type {string} */ w) => { const x = per[w]; return { start: w, clips: x?.clips || 0, made: x?.made || 0, out: x?.out.size || 0 }; };
  const did = (/** @type {any} */ x) => KINDS.filter((k) => x[k] > 0).length;
  const weeks = Array.from({ length: WEEKS }, (_, i) => line(addDays(week, -7 * (WEEKS - 1 - i)))).map((x) => ({ ...x, kinds: did(x) }));
  const active = Object.keys(per).filter((w) => did(line(w)) > 0).sort();
  const totals = { clips: count("footage/library"), made: (contents?.places?.reels?.made ?? count("reels")) + count("videos") + count("product") + count("photos"), out: count("posting/sent"), weeks: active.length };
  const known = !!contents && P.reels?.n !== null && Array.isArray(posts) && !!days;

  // Older clips brought in this week count as well: what the library has gained since the week was first looked at.
  const now12 = weeks[WEEKS - 1], gained = kept.base?.week === week ? Math.max(0, totals.clips - kept.base.clips) : 0;
  const have = /** @type {Record<string, number>} */ ({ clips: Math.max(now12.clips, gained), made: now12.made, out: now12.out });
  const before = active.filter((w) => w < week).slice(-8).map(line);
  // App videos are made from pictures of the app: a project that never had a clip is not asked to film.
  const goals = game.goals.filter((/** @type {any} */ g) => g.id !== "film" || totals.clips > 0 || !totals.made).map((/** @type {any} */ g) => {
    const past = before.map((x) => /** @type {any} */ (x)[g.of]).filter((n) => n > 0), top = { film: 10, make: 3, post: 5 }[/** @type {"film" | "make" | "post"} */ (g.id)];
    const resting = [7, 14].every((n) => !(/** @type {any} */ (line(addDays(week, -n)))[g.of]));  // two weeks without: start small again
    const own = kept.sizes?.[g.id], of = own || (past.length > 1 && !resting ? Math.min(top, Math.max(g.size[0], middle(past))) : g.size[1]);
    const n = have[g.of], left = Math.max(0, of - n), say = (/** @type {any} */ t) => ({ title: of === 1 ? t.one : t.many.replace("{n}", of), line: !left ? t.done : (left === 1 ? t.left1 : t.left).replace("{n}", left) });
    return { id: g.id, page: g.page, n, of, left, done: !left, chosen: !!own, max: g.size[2], en: say(g.en), ja: say(g.ja) };
  });
  const all = goals.every((/** @type {any} */ g) => g.done);

  const steps = /** @type {number[]} */ (game.steps);
  const ladder = [...KINDS, "weeks"].map((of) => { const n = /** @type {any} */ (totals)[of], last = steps.filter((s) => s <= n).pop() || 0; return { of, n, last, next: steps.find((s) => s > n) || null }; });
  const prize = (/** @type {any} */ x) => ({ ...x, have: /** @type {any} */ (totals)[x.need.of] >= x.need.n, now: Math.min(x.need.n, /** @type {any} */ (totals)[x.need.of]) });
  const items = game.wear.map(prize), friends = game.friends.map(prize);
  const wear = Object.fromEntries(["hat", "neck", "coat"].map((on) => [on, items.find((/** @type {any} */ x) => x.on === on && x.have && x.id === kept.wear?.[on])?.id || null]));

  let plan = null;
  if (kept.plan) {
    const from = kept.plan.day, filmed = Object.entries(days?.clips || {}).some(([d, n]) => n > 0 && d >= from && d <= today);
    plan = { ...kept.plan, at: new Date(momentOf(from, kept.plan.time, tz)).toISOString(), state: filmed && from <= today ? "done" : from > today ? "ahead" : from === today ? "today" : "passed" };
  }
  const last = active[active.length - 1] || null, away = last ? Math.max(0, Math.round((Date.parse(week) - Date.parse(last)) / (7 * DAY)) - 1) : 0;

  /* The one line the cow says about the week. The nearest goal first: people finish what is nearly done. */
  const word = (/** @type {string} */ id, /** @type {Record<string, string>[]} */ [e, j] = [{}, {}]) => { const put = (/** @type {string} */ s, /** @type {Record<string, string>} */ v) => s.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? ""); return { en: put(game.say[id].en, e), ja: put(game.say[id].ja, j) }; };
  const open = goals.filter((/** @type {any} */ g) => !g.done), nearest = [...open].sort((a, b) => b.n / b.of - a.n / a.of)[0];
  let say = null;
  if (known) {
    if (plan?.state === "today") { const v = { time: plan.time, what: plan.what }; say = { id: "today", page: "pasture", ...word("today", [{ ...v, what: v.what || "Clips" }, { ...v, what: v.what || "撮影" }]) }; }
    else if (plan?.state === "passed") say = { id: "passed", page: "pasture", ...word("passed") };
    else if (away >= 2 && !have.clips && !have.made && !have.out) say = { id: "back", page: "footage", ...word("back") };
    else if (all) say = { id: "all", page: "pasture", ...word("all") };
    else if (totals.weeks && !goals.some((/** @type {any} */ g) => g.n)) say = { id: "new", page: "pasture", ...word("new", [{ goals: goals.map((/** @type {any} */ g) => g.en.title.charAt(0).toLowerCase() + g.en.title.slice(1)).join(", ") }, { goals: goals.map((/** @type {any} */ g) => g.ja.title).join("、") }]) };
    else if (nearest && totals.weeks) say = { id: nearest.id, page: nearest.page, en: nearest.en.line, ja: nearest.ja.line };
  }

  // Told once: a goal of this week, the whole week, a thing to wear, a friend.
  const here = known ? [...goals.filter((/** @type {any} */ g) => g.done).map((/** @type {any} */ g) => `${g.id}@${week}`), ...(all ? [`all@${week}`] : []), ...items.filter((/** @type {any} */ x) => x.have).map((/** @type {any} */ x) => x.id), ...friends.filter((/** @type {any} */ x) => x.have).map((/** @type {any} */ x) => x.id)] : [];
  const told = new Set(kept.cheered || []);
  return { on: kept.on !== false, known, first: !kept.cheered, week: { start: week, end: addDays(week, 6), left: 7 - Math.round((Date.parse(today) - Date.parse(week)) / DAY) }, goals, all, weeks, busy: weeks.filter((x) => x.kinds).length, away, totals, ladder,
    wear, items, friends, plan, say, here, fresh: kept.cheered ? here.filter((id) => !told.has(id)) : [] };
}

/** One person's choices about the game, kept with the project. `look`: a studio for looking only writes nothing. */
export function createGame({ file, game, look = false }) {
  /** @type {Kept | null} */ let only = null;  // a studio for looking keeps them in memory
  const read = () => { if (only) return only; try { const v = JSON.parse(readFileSync(file, "utf8")); return /** @type {Kept} */ (v && typeof v === "object" && !Array.isArray(v) ? v : {}); } catch { return /** @type {Kept} */ ({}); } };
  function write(/** @type {Kept} */ v) {
    if (look) { only = v; return; }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(v, null, 2) + "\n");
    renameSync(`${file}.tmp`, file);
  }
  return {
    read,
    /** The first look at a week notes how many clips there were, so older clips that are brought in count too. */
    base(/** @type {string} */ week, /** @type {number} */ clips) { const v = read(); if (v.base?.week === week && v.base.clips <= clips) return; write({ ...v, base: { week, clips } }); },
    /** What is left out stays. @param {any} b @param {string[]} here what is there to be cheered now @param {string} today */
    save(b, here, today) {
      if (!b || typeof b !== "object" || Array.isArray(b)) throw fail("Send at least one of: on, sizes, plan, wear, seen.");
      const v = { ...read() };
      if (b.on !== undefined) { if (typeof b.on !== "boolean") throw fail("on: true or false"); v.on = b.on; }
      if (b.sizes !== undefined) {
        const sizes = { ...v.sizes };
        for (const [id, n] of Object.entries(b.sizes || {})) {
          const g = game.goals.find((/** @type {any} */ x) => x.id === id);
          if (!g) throw fail(`sizes: ${game.goals.map((/** @type {any} */ x) => x.id).join(", ")}, each a whole number`);
          if (n === null) { delete sizes[id]; continue; }  // back to the person's own pace
          if (!Number.isInteger(n) || Number(n) < g.size[0] || Number(n) > g.size[2]) throw fail(`sizes.${id}: a whole number from ${g.size[0]} to ${g.size[2]}`);
          sizes[id] = Number(n);
        }
        v.sizes = sizes;
      }
      if (b.plan === null) v.plan = null;
      else if (b.plan !== undefined) {
        const { day, time = "10:00", what = "" } = b.plan || {};
        if (!isDay(day)) throw fail("plan.day: a date like 2027-01-09");
        if (day < today) throw fail("plan.day: today or a day after it");
        if (day > addDays(today, 366)) throw fail("plan.day: within a year");
        if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw fail("plan.time: like 09:30");
        if (typeof what !== "string") throw fail("plan.what: a few words");
        v.plan = { day, time, what: [...what.replace(/\s+/g, " ").trim()].slice(0, 120).join("") };
      }
      if (b.wear !== undefined) {
        const wear = { ...v.wear };
        for (const [on, id] of Object.entries(b.wear || {})) {
          if (!["hat", "neck", "coat"].includes(on)) throw fail("wear: hat, neck or coat");
          if (id === null) { delete wear[on]; continue; }
          if (!game.wear.some((/** @type {any} */ x) => x.id === id && x.on === on)) throw fail(`wear.${on}: one of ${game.wear.filter((/** @type {any} */ x) => x.on === on).map((/** @type {any} */ x) => x.id).join(", ")}`);
          if (!here.includes(/** @type {string} */ (id))) throw fail(`wear.${on}: ${id} is not in the box yet. GET /api/game says what it needs.`);
          wear[on] = /** @type {string} */ (id);
        }
        v.wear = wear;
      }
      if (b.seen === true) v.cheered = here;
      write(v);
    },
  };
}

/** The filming day as a calendar file, an hour long, with a reminder an hour before. */
export function planIcs(/** @type {{day: string, time: string, what: string}} */ plan, /** @type {{tz?: string, ja?: boolean, now?: number}} */ { tz = "", ja = false, now = Date.now() } = {}) {
  const stamp = (/** @type {number} */ ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ""), from = momentOf(plan.day, plan.time, tz);
  const text = (/** @type {string} */ s) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n"), title = `${ja ? "撮影" : "Film"}${plan.what ? `${ja ? "：" : ": "}${plan.what}` : ""}`;
  // A line of the file holds 75 bytes; what is longer goes on in the next one, after a space.
  const fold = (/** @type {string} */ s) => { let out = "", n = 0; for (const c of s) { const k = Buffer.byteLength(c); if (n + k > 74) { out += "\r\n "; n = 1; } out += c; n += k; } return out; };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lazycow Studio//Filming day//EN", "BEGIN:VEVENT", `UID:film-${plan.day}-${plan.time.replace(":", "")}@lazycow`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(from)}`, `DTEND:${stamp(from + 36e5)}`,
    `SUMMARY:${text(title)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(title)}`, "TRIGGER:-PT1H", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].map(fold).join("\r\n");
}
