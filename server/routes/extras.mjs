/**
 * FILE: server/routes/extras.mjs
 * PURPOSE: The routes of the optional parts, each one a thin door to its own Python module: the footage map, the closer
 *          look at clips, the render engine, backups, the website's videos and searches, Google Business Profile, short
 *          links, mentions and website visits.
 * OVERVIEW: extraRoutes(use) takes what the routes need from server/review.mjs and returns the handler. It answers true
 *           when it has answered the request, false when the path is not one of these.
 * USAGE: import { extraRoutes } from "./routes/extras.mjs"  (server/review.mjs, after the host, origin and token rules)
 * NOTES: Every route here has already passed those rules: never call the
 *        handler before them. test/openapi-routes.test.mjs reads server/routes/ too, so each path stays in docs/openapi.yaml.
 */
import { readFileSync } from "node:fs";
import { NO_PROGRAMS, STORE } from "../own.mjs";
import { shareRuns } from "../py.mjs";
import { footLooks, sharedRead } from "../shared-reads.mjs";
import { COPY_RX } from "../put-back.mjs";

/** @param {Record<string, any>} use */
export function extraRoutes(use) {
  const { putBack, lastPutBack, body, footMapPy, seenPy, eyesPy, enginePy, voicePy, jobs, jobView, startTask, backupPy, tickProblems, folderArg, websitePy, searchesPy, gbpPy, shortPy, mentionsPy, visitsPy } = use;
  const send = (/** @type {any[]} */ ...answer) => { use.send(...answer); return true; };
  const ENGINES = ["aivis", "irodori", "phonon"], badEngine = (/** @type {any} */ e) => e != null && !ENGINES.includes(e);
  const once = shareRuns();  // the same line asked twice at the same moment is read, and paid for, once
  const sound = async (/** @type {any} */ res, /** @type {any} */ ask) => {
    const wav = readFileSync((await once(JSON.stringify(ask), () => voicePy("sample", ask))).file);
    res.writeHead(200, { "content-type": "audio/wav", "content-length": wav.length, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(wav);
    return true;
  };
  return async function handle(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
  /* The footage map (py/studio/footmap.py, BL-247): every clip placed by what it shows, coloured by use, with what to
     film next. Read-only; the layout is cached per set of clips (the first one takes seconds). */
  if (req.method === "GET" && url.pathname === "/api/footage/map") {
    const over = Number(url.searchParams.get("over") || 3);
    if (!Number.isInteger(over) || over < 2 || over > 20) return send(res, 400, { error: "over: a whole number of reels, 2 to 20", code: "bad_input" });
    try { return send(res, 200, await footLooks.get(`map ${over}`, () => footMapPy({ over }))); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "footage_map" }); }
  }
  /* What each channel's viewers saw again (py/studio/seen.py): per network the share repeated, the scenes shown most and
     those never shown. Read-only. */
  if (req.method === "GET" && url.pathname === "/api/seen") {
    try { return send(res, 200, await footLooks.get("seen", () => seenPy())); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "seen" }); }
  }
  /* A closer look at each clip on the project's own vision model (py/studio/eyes.py, BL-246): opt-in, never paid.
     Runs after each footage tagging when on; "run" looks at the next batch now. */
  if (url.pathname === "/api/eyes" && req.method === "GET") {
    try { return send(res, 200, await eyesPy("status")); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "eyes" }); }
  }
  if (url.pathname === "/api/eyes/settings" && req.method === "POST") {
    try {
      const b = await body(req), keep = {};
      for (const k of ["on", "perRun"]) if (b[k] !== undefined) keep[k] = b[k];
      return send(res, 200, await eyesPy("save", keep));
    } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
  }
  /* Which engine draws a reel (py/studio/engines.py, BL-242): remotion (the built-in looks), hyperframes (the
     person's own HTML composition; installed on demand, about 420 MB) or both (Remotion, plus a HyperFrames copy to
     compare). GET reads it; POST {engine, template?} saves it; POST /install installs HyperFrames as a job. */
  if (url.pathname === "/api/render-engine" && (req.method === "GET" || req.method === "POST")) {
    try {
      if (req.method === "GET") return send(res, 200, await enginePy("status"));
      const b = await body(req);
      if (!["remotion", "hyperframes", "both"].includes(b.engine)) return send(res, 400, { error: "engine: remotion, hyperframes or both", code: "bad_input" });
      if (b.template != null && (typeof b.template !== "string" || b.template.length > 500)) return send(res, 400, { error: "template: a folder path, at most 500 characters", code: "bad_input" });
      return send(res, 200, await enginePy("save", { engine: b.engine, ...(b.template != null ? { template: b.template } : {}) }));
    } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
  }
  if (url.pathname === "/api/render-engine/install" && req.method === "POST") {
    if (STORE) return send(res, 409, { error: NO_PROGRAMS, code: "conflict" });
    return send(res, 200, jobView(startTask("engine-install", "install", ["engine", "install"])));
  }
  /* The natural read-aloud voice (py/studio/natural_voice.py): is it here; download it as a job (once for all projects;
     engine: aivis or irodori for Japanese, about 2 GB each, or phonon for English, 75 MB; none: Supertonic, 31 languages, 400 MB); remove it;
     hear a line in any voice before a video is made; keep one as the project's own. A voice of an AI service costs, so it is only read by POST with paid: true. */
  if (url.pathname === "/api/voice" && req.method === "GET") {
    try { return send(res, 200, await voicePy("status")); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "voice" }); }
  }
  if (url.pathname === "/api/voice/install" && req.method === "POST") {
    const b = await body(req);
    if (badEngine(b.engine)) return send(res, 400, { error: "engine: aivis or irodori (Japanese) or phonon (English); leave it out for the voice in 31 languages", code: "bad_input" });
    if (b.engine && STORE) return send(res, 409, { error: NO_PROGRAMS, code: "conflict" });
    return send(res, 200, jobView(startTask("voice-install", "install", ["voice", "install", ...(b.engine ? ["--engine", b.engine] : [])])));
  }
  if (url.pathname === "/api/voice/remove" && req.method === "POST") {
    if (["queued", "running"].includes(jobs.get("voice-install")?.status)) return send(res, 409, { error: "The voice is being downloaded. Wait until it is ready, then remove it.", code: "busy" });
    if ([...jobs.values()].some((j) => ["product", "explainer"].includes(j.kind) && ["queued", "running"].includes(j.status))) return send(res, 409, { error: "A video is being made and may speak with this voice. Remove it when the video is done.", code: "busy" });
    const b = await body(req);
    if (badEngine(b.engine)) return send(res, 400, { error: "engine: aivis, irodori or phonon", code: "bad_input" });
    try { return send(res, 200, await voicePy("remove", b.engine ? { engine: b.engine } : {})); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "voice" }); }
  }
  if (url.pathname === "/api/voice/sample" && req.method === "GET") {
    const id = url.searchParams.get("id") || "", lang = url.searchParams.get("lang") || "en";
    if (!id || id.length > 300 || !/^(en|ja)$/.test(lang)) return send(res, 400, { error: "id: a voice from the app's filmChoices; lang: en or ja", code: "bad_input" });
    try { return await sound(res, { id, lang }); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "voice" }); }
  }
  if (url.pathname === "/api/voice/sample" && req.method === "POST") {
    const b = await body(req);
    if (typeof b.id !== "string" || !b.id || b.id.length > 300 || !/^[a-z]{2}$/.test(b.lang)) return send(res, 400, { error: "id: a voice from GET /api/voice; lang: two letters, such as en, ja or th", code: "bad_input" });
    if (b.line != null && (typeof b.line !== "string" || b.line.length > 300)) return send(res, 400, { error: "line: at most 300 letters", code: "bad_input" });
    if (b.app != null && (typeof b.app !== "string" || b.app.length > 80)) return send(res, 400, { error: "app: an app's name in the address, such as my-app", code: "bad_input" });
    if (b.say != null && (typeof b.say !== "object" || Array.isArray(b.say) || JSON.stringify(b.say).length > 8000)) return send(res, 400, { error: "say: how names are said, word to reading", code: "bad_input" });
    if (b.speed != null && !(b.speed >= 0.6 && b.speed <= 1.6)) return send(res, 400, { error: "speed: 0.6 to 1.6", code: "bad_input" });
    try { return await sound(res, { id: b.id, lang: b.lang, line: b.line || "", app: b.app || "", paid: b.paid === true, ...(b.say ? { say: b.say } : {}), ...(b.speed ? { speed: b.speed } : {}) }); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "voice" }); }
  }
  if (url.pathname === "/api/voice/like" && req.method === "POST") {
    const b = await body(req);
    if (!/^[a-z]{2}$/.test(b.lang) || typeof b.id !== "string" || b.id.length > 300) return send(res, 400, { error: 'lang: two letters, such as en, ja or th; id: a voice from GET /api/voice, or "" for none', code: "bad_input" });
    try { return send(res, 200, await voicePy("like", { lang: b.lang, id: b.id })); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "voice" }); }
  }
  if (url.pathname === "/api/voice/add" && req.method === "POST") {  // a voice of the service's own library, by its ID; nothing is read, nothing is paid
    const b = await body(req), t = (/** @type {any} */ v, /** @type {number} */ n) => typeof v === "string" && v.length <= n;
    if (!(t(b.forget, 300) || (t(b.service, 200) && t(b.voice, 80) && (b.name == null || t(b.name, 80))))) return send(res, 400, { error: "service: from `paid` of GET /api/voice, one with add: true; voice: the voice's ID there; name: what to call it. Or forget: a voice's id here", code: "bad_input" });
    try { return send(res, 200, await voicePy("add", b.forget ? { forget: b.forget } : { service: b.service, voice: b.voice, name: b.name || "" })); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "voice" }); }
  }
  /* Backups: what there is and how the last one went; one now; on/off, the folder and how many to keep. Putting one
     back needs the studio closed, so it happens in a restart (server/put-back.mjs), and only a person asks for it, on the page. */
  if (url.pathname === "/api/backup" && (req.method === "GET" || req.method === "POST")) {
    const r = await backupPy(req.method === "GET" ? "status" : "now");
    if (req.method === "POST") tickProblems().catch(() => {});
    return send(res, r.error ? 409 : 200, r.error || req.method === "POST" ? r : { ...r, restored: lastPutBack() });
  }
  if (url.pathname === "/api/backup/restore" && req.method === "POST") {
    if (req.door) return send(res, 409, { error: "Put a backup back on the studio's own computer.", code: "at_the_computer" });
    // A browser says where a press came from, except on a plain http address of a server; a program on this computer does not say it.
    const from = req.headers["sec-fetch-site"] || (/^(127\.0\.0\.1|localhost|\[::1\])(:|$)/.test(req.headers.host || "") ? "a program" : "same-origin");
    if (from !== "same-origin") return send(res, 403, { error: "Putting a backup back replaces what is there now: a person does it, in Settings › General › Backups.", code: "person_only" });
    const b = await body(req);
    if (!COPY_RX.test(String(b.name || ""))) return send(res, 400, { error: "name: one of backups or before in GET /api/backup.", code: "bad_input" });
    const { code, ...r } = await putBack(b.name);
    return send(res, code, r.error ? { ...r, code: "not_now" } : r);
  }
  if (url.pathname === "/api/backup/settings" && req.method === "POST") {
    const b = await body(req), change = {};
    for (const k of ["on", "folder", "keep"]) if (b[k] !== undefined) change[k] = b[k];
    if (change.folder && !folderArg(change.folder)) return send(res, 400, { error: "folder: a full folder path on this computer", code: "bad_input" });
    const r = await backupPy("settings", change);
    return send(res, r.error ? 400 : 200, r);
  }
  if (url.pathname === "/api/eyes/run" && req.method === "POST") {
    return send(res, 200, jobView(startTask("eyes", "look", ["library", "--look"])));
  }
  /* For the project's own website (py/studio/website.py, BL-253): each reel on YouTube as an embed with its
     VideoObject JSON-LD, and an llms.txt draft from the project's facts. Nothing is posted; the person pastes them. */
  if (req.method === "GET" && (url.pathname === "/api/site/videos" || url.pathname === "/api/site/llms")) {
    try { return send(res, 200, await sharedRead(`site ${url.pathname.slice(10)}`, () => websitePy(url.pathname.slice(10)), Date.now, 5 * 60_000)); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "website" }); }
  }
  /* Lighthouse on the home and booking pages (or ?url=, an https address) through PageSpeed Insights, with the
     person's own free key (PAGESPEED_API_KEY, saved by POST /api/settings {pagespeed_key}). Read-only. */
  if (req.method === "GET" && url.pathname === "/api/site/speed") {
    const one = url.searchParams.get("url") || "";
    if (one && !/^https:\/\/[^\s]{3,500}$/.test(one)) return send(res, 400, { error: "url: an https:// address", code: "bad_input" });
    try { return send(res, 200, await websitePy("speed", one ? { urls: [one] } : {})); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "speed" }); }
  }
  /* What people searched before finding the website (py/studio/searchconsole.py): the main Google sign-in plus the
     Search Console permission (/api/youtube/connect?extra=search). Read-only. */
  if (req.method === "GET" && url.pathname === "/api/site/searches") {
    const kind = url.searchParams.get("kind") || "web", days = Number(url.searchParams.get("days") || 28);
    if (!["web", "video"].includes(kind) || !Number.isInteger(days) || days < 1 || days > 480) return send(res, 400, { error: "kind: web or video; days: 1 to 480", code: "bad_input" });
    try { return send(res, 200, await searchesPy({ kind, days })); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "searches" }); }
  }
  /* The Google Business Profile's own numbers around each update the studio posted (py/studio/gbp.py, BL-248). */
  if (req.method === "GET" && url.pathname === "/api/gbp/performance") {
    const days = Number(url.searchParams.get("days") || 90);
    if (!Number.isInteger(days) || days < 14 || days > 540) return send(res, 400, { error: "days: 14 to 540", code: "bad_input" });
    try { return send(res, 200, await gbpPy({ days })); } catch (e) { return send(res, e.status || 500, { error: e.message, code: /pick the one/.test(e.message) ? "gbp_pick" : "gbp" }); }
  }
  // The listings the Google account manages, and the one this project uses (found by itself when there is one).
  if (req.method === "GET" && url.pathname === "/api/gbp/listings") {
    try { return send(res, 200, await gbpPy({}, "listings")); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "gbp" }); }
  }
  if (req.method === "POST" && url.pathname === "/api/gbp/listing") {
    try {
      const b = await body(req);
      if (!/^(locations\/)?\d{1,30}$/.test(String(b.location || ""))) return send(res, 400, { error: "location: the listing's number", code: "bad_input" });
      return send(res, 200, await gbpPy({ location: String(b.location) }, "pick"));
    } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
  }
  /* The person applied for Google's Basic API Access (2 Dec 2026): remembered so the studio says "waiting on Google"
     instead of offering the form again (Google asks for one request per project). {case?, on?} or {remove: true}. */
  if (req.method === "POST" && url.pathname === "/api/gbp/applied") {
    try {
      const b = await body(req);
      if (b.case != null && !/^[A-Za-z0-9-]{0,40}$/.test(String(b.case))) return send(res, 400, { error: "case: Google's case id (letters, digits, dashes)", code: "bad_input" });
      if (b.on != null && !/^\d{4}-\d\d-\d\d$/.test(String(b.on))) return send(res, 400, { error: "on: a day, YYYY-MM-DD", code: "bad_input" });
      return send(res, 200, await gbpPy({ case: String(b.case || ""), on: String(b.on || ""), remove: b.remove === true }, "applied"));
    } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
  }
  /* Short links through the project's own Shlink (py/studio/shortlinks.py, BL-249). The key stays in the project's
     data folder and is never sent back. */
  if (url.pathname === "/api/shortlinks" && (req.method === "GET" || req.method === "POST")) {
    try {
      if (req.method === "GET") return send(res, 200, await shortPy("view"));
      const b = await body(req), keep = {};
      for (const k of ["on", "url", "key"]) if (b[k] !== undefined) keep[k] = b[k];
      return send(res, 200, await shortPy("save", keep));
    } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
  }
  if (req.method === "GET" && url.pathname === "/api/shortlinks/visits") {
    try { return send(res, 200, await shortPy("visits")); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "shortlinks" }); }
  }
  /* Who talks about the project on Bluesky and YouTube (py/studio/mentions.py, BL-251). Read-only; kept an hour. */
  if (req.method === "GET" && url.pathname === "/api/mentions") {
    try { return send(res, 200, await mentionsPy({ fresh: url.searchParams.get("fresh") === "1" })); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "mentions" }); }
  }
  /* Website visits per reel (py/studio/visits.py, BL-209): the project's analytics (Umami, Plausible or GA4) read for
     the utm_campaign every posted link carries. The key is written to the project's data folder, never sent back. */
  if (url.pathname === "/api/visits/settings" && (req.method === "GET" || req.method === "POST")) {
    try {
      if (req.method === "GET") return send(res, 200, await visitsPy("view"));
      const b = await body(req), keep = {};
      for (const k of ["source", "url", "site", "property", "key"]) if (b[k] !== undefined) keep[k] = typeof b[k] === "string" ? b[k].slice(0, 6000) : b[k];
      return send(res, 200, await visitsPy("save", keep));
    } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
  }
  if (req.method === "POST" && url.pathname === "/api/visits/test") {
    try { return send(res, 200, await visitsPy("test")); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "visits" }); }
  }
  if (req.method === "GET" && url.pathname === "/api/visits/reels") {
    const days = /^\d{1,3}$/.test(url.searchParams.get("days") || "") ? Math.min(365, Math.max(1, Number(url.searchParams.get("days")))) : 30;
    try { return send(res, 200, await visitsPy("reels", { days })); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "visits" }); }
  }
    return false;
  };
}
