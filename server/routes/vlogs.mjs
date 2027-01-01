/**
 * FILE: server/routes/vlogs.mjs
 * PURPOSE: Long videos (py/studio/vlog.py): the plan, what the footage can become, the trip notes, Google Maps Timeline, building a
 *          part, its YouTube upload and its files.
 * OVERVIEW: vlogsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: What the footage can become (vlogSuggest) is remembered here for ten minutes: only these routes ask for it or forget it.
 */
import { randomBytes } from "node:crypto";
import { createWriteStream, mkdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { writeWhole } from "../recovery.mjs";

/** @param {Record<string, any>} use */
export function vlogsRoutes(use) {
  const { DATA, RENDERS, vlogBusy, VLOG_STYLES, VLOG_MAX, DAY_RX, vlogTrip, countryName, cleanTitle, buildVlogs, vlogsView, vlogYtSettings, wallIso,
    uploadVlogs, cleanName, pyResult, jobs, startTask, jobView, send, sendFile, body } = use;
  /* What the footage can become (vlog.suggest: a dry run of the picker, no AI spend), kept a while per style. */
  let suggestCache = new Map();
  async function vlogSuggest(style, target = null) {
    const key = `${style}|${target ?? ""}`;
    const hit = suggestCache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60e3) return hit.data;
    const data = await pyResult(["vlog", "suggest", "--style", style, ...(target != null ? ["--target", String(target)] : [])], null, 300_000);
    suggestCache.set(key, { at: Date.now(), data });
    return data;
  }
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* Long videos (py/studio/vlog.py): plan a trip into parts, build each part, watch it, copy its YouTube text. */
    if (req.method === "GET" && url.pathname === "/api/vlogs") return send(res, 200, vlogsView());
    if (req.method === "POST" && url.pathname === "/api/vlogs/youtube") {
      /* Long videos to YouTube. {settings}: which account, who can see them (private, unlisted, public) and an optional
         schedule (public from startAt, one part every everyDays days), kept per project. {upload: [n, ...]}: upload
         those parts one after another with the saved settings. */
      const b = await body(req);
      if (b.settings) {
        const s = b.settings, out = vlogYtSettings();
        if (s.account != null) { if (!/^(main|a\d{1,3})$/.test(s.account)) return send(res, 400, { error: "account" }); out.account = s.account; }
        if (s.privacy != null) { if (!["private", "unlisted", "public"].includes(s.privacy)) return send(res, 400, { error: "privacy: private, unlisted or public" }); out.privacy = s.privacy; }
        if (s.schedule != null) out.schedule = s.schedule === true;
        if (s.startAt != null) { if (s.startAt && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s.startAt)) return send(res, 400, { error: "startAt: YYYY-MM-DDTHH:MM" }); out.startAt = s.startAt; }
        if (s.everyDays != null) { const d = Number(s.everyDays); if (!Number.isInteger(d) || d < 1 || d > 60) return send(res, 400, { error: "everyDays: 1 to 60" }); out.everyDays = d; }
        if (s.ticks != null) {  // the "Do in YouTube Studio" checklist: which steps the person has done
          if (typeof s.ticks !== "object" || Array.isArray(s.ticks)) return send(res, 400, { error: "ticks: { step: true or false }" });
          for (const [k, v] of Object.entries(s.ticks)) {
            if (!/^(playlist|series|p\d{1,2}-(end|pin|shorts|public))$/.test(k) || typeof v !== "boolean") return send(res, 400, { error: `ticks: ${k}` });
            out.ticks = { ...(out.ticks || {}), [k]: v };
          }
        }
        writeWhole(join(DATA, "vlog-youtube.json"), JSON.stringify(out, null, 1));
        return send(res, 200, out);
      }
      const parts = Array.isArray(b.upload) ? [...new Set(b.upload)].filter((n) => Number.isInteger(n) && n >= 1 && n <= VLOG_MAX).sort((a, b) => a - b) : [];
      if (!parts.length) return send(res, 400, { error: "upload: the part numbers" });
      if ([...jobs.values()].some((j) => /^ytvlog-/.test(j.slug) && ["queued", "running"].includes(j.status))) return send(res, 409, { error: "Long videos are being uploaded; wait for them to finish." });
      // Only a part built from the current plan goes up: one made before the plan changed is an old cut (13 Nov: the
      // page offered "Upload 4 ready parts" for four greyed-out builds of the earlier 13-part plan).
      const view = vlogsView(), madePlan = view.plan?.made || "";
      const old = parts.filter((n) => { const p = view.parts.find((q) => q.n === n); return !p?.built || (madePlan && p.built.made && p.built.made < madePlan); });
      if (old.length) return send(res, 409, { error: `Part${old.length > 1 ? "s" : ""} ${old.join(", ")} ${old.length > 1 ? "are" : "is"} not built from the current plan yet. Build ${old.length > 1 ? "them" : "it"} first.` });
      const s = vlogYtSettings(), plan = [];
      let at = s.schedule && s.startAt ? new Date(s.startAt) : null;
      if (at && at.getTime() < Date.now() + 20 * 60e3) return send(res, 400, { error: "The first publish time must be at least 20 minutes from now." });
      for (const n of parts) {
        plan.push({ n, at: at ? wallIso(at) : null });
        if (at) at = new Date(at.getTime() + s.everyDays * 864e5);
      }
      uploadVlogs(plan, s);
      return send(res, 200, { started: plan, settings: s });
    }
    if (req.method === "POST" && url.pathname === "/api/vlogs/series-links") {
      /* Once every part of a series is on YouTube: the series playlist in order and each description's links to the
         part before, the part after and the playlist (youtube link-series). {comments: true}: one comment on each part,
         "Part n of N. Next: ...", for the person to pin in YouTube Studio. {dryRun: true}: what would be sent. */
      const b = await body(req);
      if ([...jobs.values()].some((j) => /^ytvlog-/.test(j.slug) && ["queued", "running"].includes(j.status))) return send(res, 409, { error: "Long videos are being uploaded; wait for them to finish." });
      const s = vlogYtSettings(), title = b.title ? cleanTitle(b.title) : "";
      const args = ["youtube", b.comments === true ? "series-comments" : "link-series", "--account", s.account,
        ...(title && b.comments !== true ? ["--playlist-title", title] : []), ...(b.dryRun === true ? ["--dry-run"] : [])];
      try { return send(res, 200, await pyResult(args, null, 180_000)); }
      catch (err) { return send(res, 400, { error: String(err.message || err).split(/\r?\n/)[0] }); }
    }
    if (req.method === "GET" && url.pathname === "/api/vlogs/suggest") {
      const style = url.searchParams.get("style") || "calm";
      if (!VLOG_STYLES.includes(style)) return send(res, 400, { error: `style: ${VLOG_STYLES.join(", ")}` });
      const tq = url.searchParams.get("target"), target = tq == null || tq === "" ? null : Number(tq);
      if (target != null && !(Number.isFinite(target) && target >= 5 && target <= 15)) return send(res, 400, { error: "target: 5 to 15 minutes per episode" });
      return send(res, 200, await vlogSuggest(style, target));
    }
    if (req.method === "GET" && url.pathname === "/api/vlogs/trip") return send(res, 200, vlogTrip());
    /* Google Maps Timeline (py/studio/timeline.py): the export streams into DATA/timeline-inbox, is read into the slim
       vlog-timeline.json (the trip's days only, no home or work, no raw signals) and is always deleted. Local only. */
    if (req.method === "GET" && url.pathname === "/api/vlogs/timeline") {
      try { return send(res, 200, await pyResult(["timeline", "show"])); } catch (e) { return send(res, 500, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/vlogs/timeline") {
      const MAX = 600 * 1024 * 1024;
      const size = Number(req.headers["content-length"] || 0);
      if (!size) return send(res, 411, { error: "No file." });
      if (size > MAX) return send(res, 413, { error: "That file is over 600 MB. Export only the trip's months, or ask on GitHub." });
      const inbox = join(DATA, "timeline-inbox");
      mkdirSync(inbox, { recursive: true });
      const name = String(url.searchParams.get("name") || "timeline.json").toLowerCase().endsWith(".gpx") ? ".gpx" : ".json";
      const file = join(inbox, `${randomBytes(8).toString("hex")}${name}`);
      try {
        await new Promise((ok, fail) => {
          let got = 0;
          const ws = createWriteStream(file);
          req.on("data", (c) => { got += c.length; if (got > MAX) { req.destroy(); fail(Object.assign(new Error("too big"), { status: 413 })); } });
          req.on("error", fail); ws.on("error", fail); ws.on("finish", ok);
          req.pipe(ws);
        });
        const args = ["timeline", "import", "--file", file];
        if (DAY_RX.test(url.searchParams.get("from") || "") && DAY_RX.test(url.searchParams.get("to") || "")) args.push(`--from=${url.searchParams.get("from")}`, `--to=${url.searchParams.get("to")}`);
        const r = await pyResult(args, null, 10 * 60_000);
        suggestCache = new Map();
        return send(res, 200, r);
      } catch (e) {
        return send(res, e.status || 400, { error: String(e.message || e).replace(/^\w*Error: /, "").replace(/[A-Z]:\\[^\s"]+/g, "the file") });  // no paths, no coordinates
      } finally {
        try { unlinkSync(file); } catch { /* already gone */ }
      }
    }
    if (req.method === "POST" && url.pathname === "/api/vlogs/timeline/choose") {
      const b = await body(req);
      const changes = (Array.isArray(b.changes) ? b.changes : []).slice(0, 2000).filter((c) => c && DAY_RX.test(String(c.day || "")) && /^v\d{1,6}$/.test(String(c.id || "")))
        .map((c) => ({ day: c.day, id: c.id, ...(c.name !== undefined ? { name: cleanName(String(c.name)).slice(0, 60) } : {}), ...(c.show !== undefined ? { show: !!c.show } : {}) }));
      try { const r = await pyResult(["timeline", "choose", `--json=${JSON.stringify(changes)}`]); suggestCache = new Map(); return send(res, 200, r); }
      catch (e) { return send(res, 400, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/vlogs/timeline/forget") {
      try { const r = await pyResult(["timeline", "forget"]); suggestCache = new Map(); return send(res, 200, r); } catch (e) { return send(res, 500, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/vlogs/places") {
      // Places read from signs in each day's pictures (vision model, about $0.003 a day): hints the person accepts or edits.
      const r = await pyResult(["vlog", "places"], null, 600_000);
      suggestCache = new Map();
      return send(res, 200, { ...r, trip: vlogTrip() });
    }
    if (req.method === "POST" && url.pathname === "/api/vlogs/trip") {
      const b = await body(req), t = vlogTrip();
      for (const [day, place] of Object.entries(b.places || {})) {
        if (!DAY_RX.test(day)) return send(res, 400, { error: `places: ${day} is not a day (YYYY-MM-DD)` });
        const v = cleanName(String(place || "")).slice(0, 60);
        if (v) t.places[day] = v; else delete t.places[day];
      }
      for (const [day, text] of Object.entries(b.moments || {})) {
        // What happened that day, in the person's words: names and captions may use it where the pictures show it.
        if (!DAY_RX.test(day)) return send(res, 400, { error: `moments: ${day} is not a day (YYYY-MM-DD)` });
        const v = cleanName(String(text || "")).slice(0, 80);
        if (v) t.moments[day] = v; else delete t.moments[day];
      }
      if (b.target != null) {  // "Length of each episode": minutes, 5 to 15
        const m = Number(b.target);
        if (!Number.isFinite(m) || m < 5 || m > 15) return send(res, 400, { error: "target: 5 to 15 minutes per episode" });
        t.target = Math.round(m * 2) / 2;
      }
      for (const [day, c] of Object.entries(b.countries || {})) {
        // The country each day was in, for the maps and the place tags; the map pin follows the place by itself.
        if (!DAY_RX.test(day)) return send(res, 400, { error: `countries: ${day} is not a day (YYYY-MM-DD)` });
        const raw = cleanName(String(c || "")), name = raw ? countryName(raw) : "";
        if (raw && !name) return send(res, 400, { error: `countries: "${raw}" is not a country name as on a map (Kenya, Tanzania, Qatar, ...) or a 2-letter code` });
        const r = { ...(t.route[day] || {}) };
        if (name) r.country = name; else delete r.country;
        if (Object.keys(r).length) t.route[day] = r; else delete t.route[day];
      }
      for (const [day, r] of Object.entries(b.route || {})) {
        // A position the person knows better than the studio's pin: lat -90..90, lon -180..180 (null clears it).
        if (!DAY_RX.test(day) || !r || typeof r !== "object") return send(res, 400, { error: `route: ${day} is not a day (YYYY-MM-DD)` });
        const cur = { ...(t.route[day] || {}) };
        for (const [k, lo, hi] of [["lat", -90, 90], ["lon", -180, 180]]) {
          if (r[k] === null) { delete cur[k]; continue; }
          if (r[k] === undefined) continue;
          if (!Number.isFinite(r[k]) || r[k] < lo || r[k] > hi) return send(res, 400, { error: `route: ${k} must be ${lo} to ${hi}` });
          cur[k] = Math.round(r[k] * 1e4) / 1e4;
        }
        if (Object.keys(cur).length) t.route[day] = cur; else delete t.route[day];
      }
      if (typeof b.personal === "boolean") t.personal = b.personal;
      if (typeof b.privateOk === "boolean") t.privateOk = b.privateOk;  // pictures that look private (a hospital bed, a passport) may be used
      for (const k of ["places", "animals", "captions"]) if (typeof b.overlays?.[k] === "boolean") t.overlays[k] = b.overlays[k];
      writeWhole(join(DATA, "vlog-trip.json"), JSON.stringify(t, null, 1));  // hints (from signs) are kept as they were
      suggestCache = new Map();  // the places show in the suggestions
      return send(res, 200, t);
    }
    if (req.method === "POST" && url.pathname === "/api/vlogs/plan") {
      const b = await body(req);
      if (b.extend === true) {
        // More videos on the plan there is (one per look it does not have yet); the built ones stay as they are.
        if (vlogBusy()) return send(res, 409, { error: "A long video is being planned or built; wait for it to finish." });
        const had = vlogsView().parts.length;
        if (!had) return send(res, 400, { error: "Plan the long videos first." });
        if (had >= VLOG_MAX) return send(res, 400, { error: `A plan holds at most ${VLOG_MAX} videos.` });
        suggestCache = new Map();
        return send(res, 200, jobView(startTask("vlog-plan", "vlog", ["vlog", "extend", ...(b.fresh === true ? ["--fresh"] : [])], b.build ? () => { const now = vlogsView().parts.length; if (now > had) buildVlogs(had + 1, now); } : null)));
      }
      if (b.series === true) {
        // A series: even episodes of the person's length, each day once, in story order, one look (vlog plan --series).
        const target = b.target == null ? vlogTrip().target : Number(b.target);
        if (!Number.isFinite(target) || target < 5 || target > 15) return send(res, 400, { error: "target: 5 to 15 minutes per episode" });
        const titles = b.titles == null ? null : b.titles;
        if (titles && (!Array.isArray(titles) || titles.length > 8 || !titles.every((x) => typeof x === "string" && x.length <= 70)))
          return send(res, 400, { error: "titles: up to 8 episode titles of at most 70 characters, in order" });
        if (vlogBusy()) return send(res, 409, { error: "A long video is being planned or built; wait for it to finish." });
        const name = cleanName(b.name || "");
        const args = ["vlog", "plan", "--series", "--target", String(target), ...(name ? ["--name", name] : []), ...(titles ? ["--titles", JSON.stringify(titles.map(cleanTitle))] : [])];
        suggestCache = new Map();
        return send(res, 200, jobView(startTask("vlog-plan", "vlog", args, b.build ? () => buildVlogs(1, vlogsView().parts.length || 1) : null)));
      }
      const style = b.style == null ? null : String(b.style);
      if (style && !VLOG_STYLES.includes(style)) return send(res, 400, { error: `style: ${VLOG_STYLES.join(", ")}` });
      const groups = b.groups == null ? null : b.groups;
      if (groups && (!Array.isArray(groups) || !groups.length || groups.length > 8 || !groups.every((g) => Array.isArray(g) && g.length && g.every((d) => DAY_RX.test(String(d))))))
        return send(res, 400, { error: "groups: 1 to 8 lists of days (YYYY-MM-DD)" });
      const lengths = b.lengths == null ? null : b.lengths;
      if (lengths && (!Array.isArray(lengths) || lengths.length !== (groups || []).length || !lengths.every((m) => Number.isFinite(m) && m >= 3 && m <= 15)))
        return send(res, 400, { error: "lengths: minutes per part (3 to 15), one per group" });
      const looks = b.looks == null ? null : b.looks;
      if (looks && (!Array.isArray(looks) || looks.length !== (groups || []).length || !looks.every((l) => VLOG_STYLES.includes(String(l)))))
        return send(res, 400, { error: `looks: one per group, each one of ${VLOG_STYLES.slice(0, 9).join(", ")}` });
      const parts = groups ? groups.length : Number(b.parts), minutes = groups ? 8 : Number(b.minutes);
      if (!Number.isInteger(parts) || parts < 1 || parts > 8) return send(res, 400, { error: "parts: 1 to 8" });
      if (!Number.isFinite(minutes) || minutes < 3 || minutes > 15) return send(res, 400, { error: "minutes: 3 to 15" });
      if (vlogBusy()) return send(res, 409, { error: "A long video is being planned or built; wait for it to finish." });
      const name = cleanName(b.name || "");
      const args = ["vlog", "plan", "--parts", String(parts), "--minutes", String(minutes), ...(name ? ["--name", name] : []), ...(style ? ["--style", style] : []),
        ...(groups ? ["--groups", JSON.stringify(groups)] : []), ...(lengths ? ["--lengths", JSON.stringify(lengths)] : []), ...(looks ? ["--looks", JSON.stringify(looks)] : []),
        ...(b.more === true ? ["--more"] : [])];  // more: the four films cut by theme join the plan
      // "build": plan, then build every part in turn (the person picked a suggestion and pressed one button).
      return send(res, 200, jobView(startTask("vlog-plan", "vlog", args, b.build ? () => buildVlogs(1, vlogsView().parts.length || parts) : null)));
    }
    if (req.method === "POST" && url.pathname === "/api/vlogs/build") {
      const b = await body(req);
      if (b.all === true) {
        if (vlogBusy()) return send(res, 409, { error: "A long video is being planned or built; wait for it to finish." });
        const n = vlogsView().parts.length;
        if (!n) return send(res, 400, { error: "Plan the long videos first." });
        return send(res, 200, jobView(buildVlogs(1, n)));
      }
      if (!Number.isInteger(b.n) || b.n < 1 || b.n > VLOG_MAX) return send(res, 400, { error: "n: the part number" });
      if (vlogBusy()) return send(res, 409, { error: "A long video is being planned or built; wait for it to finish." });
      return send(res, 200, jobView(startTask(`vlog-${b.n}`, "vlog", ["vlog", "build", String(b.n)])));
    }
    if (req.method === "GET" && url.pathname === "/api/vlogs/file") {
      const n = Number(url.searchParams.get("n")), kind = url.searchParams.get("kind");
      if (!Number.isInteger(n) || n < 1 || n > VLOG_MAX || !["master", "thumb", "srt"].includes(kind)) return send(res, 400, "n and kind", "text/plain");
      return sendFile(req, res, join(RENDERS, "vlogs", `vlog-${n}`, { thumb: "thumbnail.jpg", srt: "subtitles.srt", master: "master.mp4" }[kind]));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
