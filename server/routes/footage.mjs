/**
 * FILE: server/routes/footage.mjs
 * PURPOSE: Footage: scan, the folders and the folder picker, the cameras (kept films, a Short a day), the drop box for other people's phones, files dragged onto the page,
 *          a reel sent to a phone, Google Photos, the library and one clip, health, places, moments, cameras and map tiles.
 * OVERVIEW: footageRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: The timer that catalogues dropped files (dropQuiet) lives here: only the upload route starts it.
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DROP_TYPES, closeDrop, dropState, openDrop, saveUpload } from "../dropbox.mjs";
import { checkFolder, typedFolder } from "../fspick.mjs";
import { headlineOf } from "../helper.mjs";
import { closePickup, openPickup, pickupState } from "../pickup.mjs";
import { shareRuns } from "../py.mjs";
import { NET_RX, SLUG_RX, approvalRefusal, onNetwork, readJson } from "../trust.mjs";
import { sharedRead } from "../shared-reads.mjs";
import qrcode from "qrcode-generator";

const CAMERA_RX = /^[a-z0-9][a-z0-9-]{0,60}$/;
const DAILY_KEYS = ["id", "from", "label", "on", "seconds", "hour", "crop", "trim", "blur", "match", "line", "limits"];

/** @param {Record<string, any>} use */
export function footageRoutes(use) {
  const { PORT, WORKSPACE, tiles, COLLECT_INBOX, COLLECT_FILE, readCollect, channelsView, pyResult, ask, startTask, startWatch, autoDrafts, watchView,
    jobs, folderArg, writeEvent, jobView, daily, manifestOf, reviewRows, send, allowed, body } = use;
  /** The library: a search, or the newest clips. Every page asks for the second when it opens (1 s, 200 KB): one minute's
   *  answer is shared, and any write or finished job forgets it. */
  const libraryLook = (/** @type {string} */ query, /** @type {Record<string, any>} */ filters, /** @type {number} */ limit) => {
    const look = () => ask({ cmd: "library", query, filters, limit });
    return query || Object.keys(filters).length ? look() : sharedRead(`library ${limit}`, look, Date.now, 60_000);
  };
  let dropQuiet = null;
  const importing = () => jobs.get("gphotos")?.status === "running";
  const counting = shareRuns();
  /** The kept answer, or a new count in a process of its own: the footage service answers one request at a time, and
      every page would wait the 5 s with it. */
  async function footageHealth(/** @type {boolean} */ fresh) {
    const had = await ask({ cmd: "footage", peek: true, fresh });
    if (!had?.count) return had;
    return counting(`${had.count} ${fresh}`, async () => {
      const counted = await pyResult(["footage", "health"]).catch((/** @type {any} */ e) => { console.error(`[footage] counted in the service instead: ${e.message || e}`); return null; });
      return ask(counted ? { cmd: "footage", counted, of: had.count } : { cmd: "footage", fresh });
    });
  }
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "POST" && url.pathname === "/api/footage/scan") {
      return send(res, 200, jobView(startTask("footage", "scan", ["library", "--ingest", "--scan", "--look"])));
    }
    /* Footage folders: browse any drive, discover a folder before adding it, watch for new files. */
    if (req.method === "GET" && url.pathname === "/api/sources") {
      // look=1 (BL-144): diff every folder now (names only, nothing catalogued), so Home can offer a new project the files
      // already in its folder. A look-only studio never reads them by itself; this lets a person read them in one press.
      if (url.searchParams.get("look") === "1") {
        const [list, last] = await Promise.all([pyResult(["sources", "list"]), pyResult(["sources", "diff"])]);
        return send(res, 200, { ...list, last, watch: watchView() });
      }
      return send(res, 200, { ...(await pyResult(["sources", "list"])), watch: watchView() });
    }
    if (req.method === "GET" && url.pathname === "/api/fs/roots") {
      return send(res, 200, await pyResult(["sources", "roots"]));
    }
    /* One folder's subfolders. The path may be typed or pasted in the picker (BL-141): quotes and a leading ~ are taken,
       and it must exist and be a folder (server/fspick.mjs). hidden=1 lists hidden folders too (names starting with a dot,
       AppData and the like; never the recycle bin or System Volume Information). */
    if (req.method === "GET" && url.pathname === "/api/fs/list") {
      const typed = typedFolder(url.searchParams.get("path"));
      const path = typed.path && folderArg(typed.path);
      if (!path) return send(res, 400, { error: typed.error || "folder path" });
      const there = checkFolder(path);
      if (!there.ok) return send(res, 400, { error: there.error });
      return send(res, 200, await pyResult(["sources", "ls", path, ...(url.searchParams.get("hidden") === "1" ? ["--hidden"] : [])]));
    }
    if (req.method === "POST" && url.pathname === "/api/sources/discover") {
      const path = folderArg((await body(req)).path);
      if (!path) return send(res, 400, { error: "folder path" });
      return send(res, 200, jobView(startTask("discover", "discover", ["sources", "discover", path])));
    }
    /* Collect footage from other people (Footage › Collect footage): the drop box for phones on this Wi-Fi, and a
       Google Form whose uploads land in the owner's Drive. Neither uses the senders' storage. */
    if (req.method === "GET" && url.pathname === "/api/intake") {
      const saved = readCollect();
      return send(res, 200, { drop: dropState(), types: DROP_TYPES, inbox: COLLECT_INBOX, form: { url: saved.formUrl || "" } });
    }
    if (req.method === "POST" && url.pathname === "/api/intake/drop") {
      const b = await body(req);
      if (b.open === false) return send(res, 200, { drop: closeDrop() });
      try { return send(res, 200, { drop: await openDrop({ hours: b.hours, inbox: COLLECT_INBOX, place: WORKSPACE, onFiles: () => { startWatch("collected footage"); writeEvent("collect", dropState()); } }) }); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    /* Files dragged from this computer onto the studio page: saved to the collected-footage inbox (a folder per day),
       then catalogued once the drops go quiet. Same types and limits as the drop box. */
    if (req.method === "POST" && url.pathname === "/api/footage/upload") {
      const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
      return saveUpload(req, res, { inbox: COLLECT_INBOX, name: url.searchParams.get("name") || "", folder: `${day}_dropped`,
        reply: (code, msg) => send(res, code, { error: msg }),
        onSaved: () => { clearTimeout(dropQuiet); dropQuiet = setTimeout(() => { startWatch("dropped footage"); writeEvent("note", { text: "Footage dropped on the studio page is being catalogued." }); }, 20e3); } });
    }
    if (req.method === "POST" && url.pathname === "/api/intake/form") {
      const b = await body(req);
      const u = String(b.url || "").trim();
      if (u && !/^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)[^\s]{4,300}$/.test(u)) return send(res, 400, { error: "a Google Forms link (https://forms.gle/… or https://docs.google.com/forms/…)" });
      const saved = readCollect();
      writeFileSync(COLLECT_FILE, JSON.stringify({ ...saved, formUrl: u }, null, 2));
      return send(res, 200, { form: { url: u } });
    }
    /* Send a reel to your phone (server/pickup.mjs, BL-239): {slug, network} → {open, url, until}; approved reels only.
       The phone on the same Wi-Fi opens the link (or the QR from /api/intake/qr) and gets the file and the words. */
    if (req.method === "GET" && url.pathname === "/api/pickup") return send(res, 200, pickupState());
    if (req.method === "POST" && url.pathname === "/api/pickup") {
      const b = await body(req);
      if (b.close === true) return send(res, 200, closePickup());
      // network left out: the person has not chosen one yet (a first reel), so the phone gets the best file there is.
      if (!SLUG_RX.test(b.slug || "") || (b.network && !NET_RX.test(b.network))) return send(res, 400, { error: "Pick a reel first." });
      const no = approvalRefusal(await reviewRows(), b.slug);
      if (no) return send(res, 409, { error: no });
      const slug = b.slug.replace(/^story-/, ""), m = manifestOf(slug);
      if (!m) return send(res, 404, { error: "That reel has no files yet: open it and press Prepare files." });
      const net = b.network || "", own = net === "youtube" ? "youtube-shorts" : net;
      const ch = [own, "instagram", "tiktok", "facebook"].map((n) => m.channels?.find((c) => c.name === n && c.videos?.length)).find(Boolean);
      if (!ch && net) return send(res, 404, { error: `This reel has no file for ${net} yet: open it and press Prepare files.` });
      // With every network off no network files are cut: the finished vertical reel itself, and its own words.
      const file = ch ? join(ch.dir, ch.videos[0].file) : m.outputs?.["9x16"] || "";
      if (!allowed(file) || !existsSync(file)) return send(res, 404, { error: "The video file is missing; press Prepare files again." });
      const name = channelsView().channels.find((c) => c.id === own)?.name || net;
      const words = ch ? String(ch.post || "") : (m.beats || []).filter((x) => x.kind !== "end").map((x) => String(x.ja || "").replace(/\s*\n\s*/g, /[\u3000-\u9fff]/.test(x.ja) ? "" : " ")).join("\n");
      try { return send(res, 200, await openPickup({ file, title: headlineOf(m, own) || slug, text: net ? words.replace(/utm_source=[a-z-]+/g, `utm_source=${net}`) : words, network: name })); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === "GET" && url.pathname === "/api/intake/qr") {
      // A QR code for a link the page shows (the drop box or the form), as SVG.
      const u = url.searchParams.get("u") || "";
      if (!/^https?:\/\/[^\s]{4,400}$/.test(u)) return send(res, 400, { error: "link" });
      const q = qrcode(0, "M"); q.addData(u); q.make();
      res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      return res.end(q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }));
    }
    if (req.method === "POST" && url.pathname === "/api/sources/add") {
      const b = await body(req);
      const path = folderArg(b.path);
      if (!path || !["gps", "trusted"].includes(b.mode)) return send(res, 400, { error: "folder path and mode" });
      const there = checkFolder(path);  // "not a folder: …" is the sentence the page (59-errors.js) and the MCP tool know
      if (there.error) return send(res, 400, { error: there.error.replace(/^no such folder/, "not a folder"), next: "Check the path, or connect its drive, then add it again.", code: "not_a_folder" });
      // --label=<text> keeps a label that starts with "-" a value, not an option.
      const row = await pyResult(["sources", "add", path, "--mode", b.mode, ...(b.label ? [`--label=${String(b.label).replace(/[\u0000-\u001f]/g, " ").slice(0, 80)}`] : [])])
        .catch((/** @type {any} */ e) => { throw /^ValueError: /.test(e.message) ? Object.assign(new Error(e.message.slice(12)), { status: 400 }) : e; });
      startWatch("added a folder");
      return send(res, 200, row);
    }
    if (req.method === "POST" && url.pathname === "/api/sources/remove") {
      /* Only compared with the list, never opened: a folder on another computer, added before 0.51.5, can still go. */
      const path = (await body(req)).path;
      if (typeof path !== "string" || !/^([A-Za-z]:)?[\\/][^\0\r\n]{0,1000}$/.test(path)) return send(res, 400, { error: "folder path" });
      return send(res, 200, await pyResult(["sources", "remove", path]));
    }
    /* Cameras that delete their films (py/studio/keep.py): the folders the new ones are copied from at every look, here
       or on another computer of yours (user@computer:folder, over SSH with the key you already use). */
    if (req.method === "GET" && url.pathname === "/api/sources/keep") return send(res, 200, await pyResult(["keep", "list"]));
    if (req.method === "POST" && url.pathname === "/api/sources/keep") {
      const b = await body(req);
      const from = typeof b.from === "string" ? b.from.trim() : "";
      if (!from || from.length > 600 || from.startsWith("-") || onNetwork(from)) return send(res, 400, { error: "from: a folder on this computer, or user@computer:folder", code: "bad_input" });
      const opt = (/** @type {string} */ k, /** @type {any} */ v) => (v === undefined || v === null || v === "" ? [] : [`--${k}=${String(v).replace(/[\u0000-\u001f]/g, " ").slice(0, 80)}`]);
      let row;
      try { row = await pyResult(["keep", "add", from, ...opt("label", b.label), ...opt("match", b.match), ...opt("skip-start", b.skipStart), ...opt("skip-end", b.skipEnd), ...(b.local ? ["--local"] : [])]); }
      catch (/** @type {any} */ e) { return send(res, 400, { error: e.message, code: "bad_input" }); }
      startWatch("a camera to copy from");
      return send(res, 200, row);
    }
    if (req.method === "POST" && url.pathname === "/api/sources/keep/remove") {
      const { id } = await body(req);
      if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,60}$/.test(id)) return send(res, 400, { error: "id: from GET /api/sources/keep", code: "bad_input" });
      return send(res, 200, await pyResult(["keep", "remove", id]));
    }
    /* A camera's day as a Short (py/studio/daily.py, server/daily.mjs): the cameras, their settings, and "make one now". */
    if (req.method === "GET" && url.pathname === "/api/daily") {
      return send(res, 200, { ...(await ask({ cmd: "daily", action: "view" })), retries: daily.retries(), making: jobs.get("daily")?.status === "running" ? jobView(jobs.get("daily")) : null });
    }
    if (req.method === "GET" && url.pathname === "/api/daily/days") {  // the days a camera has, for one film of many of them
      const id = url.searchParams.get("id") || "";
      if (!CAMERA_RX.test(id)) return send(res, 400, { error: "id: from GET /api/daily", code: "bad_input" });
      try { return send(res, 200, await ask({ cmd: "daily", action: "there", id })); }
      catch (/** @type {any} */ e) { return send(res, 404, { error: e.message, code: "not_found" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/daily") {
      const b = await body(req);
      const from = b.from === undefined ? undefined : typeof b.from === "string" ? b.from.trim() : "";
      if (from !== undefined && (!from || from.length > 600 || from.startsWith("-") || onNetwork(from))) return send(res, 400, { error: "from: a folder on this computer, or keep:<id> from GET /api/sources/keep", code: "bad_input" });
      if (b.id !== undefined && !CAMERA_RX.test(b.id)) return send(res, 400, { error: "id: from GET /api/daily", code: "bad_input" });
      const camera = Object.fromEntries(DAILY_KEYS.filter((k) => b[k] !== undefined).map((k) => [k, k === "from" ? from : b[k]]));
      try { return send(res, 200, await ask({ cmd: "daily", action: "save", camera })); }
      catch (/** @type {any} */ e) { return send(res, 400, { error: e.message, code: "bad_input" }); }
    }
    if (req.method === "POST" && (url.pathname === "/api/daily/remove" || url.pathname === "/api/daily/make")) {
      const { id, day, again, many } = await body(req);
      if (typeof id !== "string" || !CAMERA_RX.test(id)) return send(res, 400, { error: "id: from GET /api/daily", code: "bad_input" });
      if (url.pathname === "/api/daily/remove") return send(res, 200, await ask({ cmd: "daily", action: "remove", id }));
      if (day !== undefined && !/^\d{4}-\d\d-\d\d$/.test(day)) return send(res, 400, { error: "day: YYYY-MM-DD", code: "bad_input" });
      let days = null;
      if (many !== undefined) {
        if (!many || typeof many !== "object" || Array.isArray(many)) return send(res, 400, { error: "many: {from, to, seconds, line, dates, open}, or {} for every day", code: "bad_input" });
        try { days = await ask({ cmd: "daily", action: "check", many }); }
        catch (/** @type {any} */ e) { return send(res, 400, { error: e.message, code: "bad_input" }); }
      }
      const { cameras } = await ask({ cmd: "daily", action: "view" });
      if (!cameras.some((/** @type {any} */ c) => c.id === id && !c.new)) return send(res, 404, { error: "no camera with that id", code: "not_found" });
      try { return send(res, 200, jobView(daily.make({ camera: id, day, again: again === true, ...(days ? { many: days } : {}) }))); }
      catch (/** @type {any} */ e) { if (e.status !== 409) throw e; return send(res, 409, { error: e.message, code: "busy" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/sources/watch") {
      return send(res, 200, jobView(startWatch("asked")));
    }
    /* Google Photos: the Picker API. The owner picks items in Google Photos; the studio downloads them. */
    if (req.method === "GET" && url.pathname === "/api/gphotos") {
      const g = await pyResult(["gphotos", "status"]);
      return send(res, 200, importing() ? { ...g, ask: [] } : g);  // asked when all of it is here, not half way
    }
    if (req.method === "GET" && url.pathname === "/api/gphotos/connect") {
      const { url: to } = await pyResult(["gphotos", "auth-url", "--port", String(PORT)]);
      res.writeHead(302, { location: to });
      return res.end();
    }
    if (req.method === "GET" && url.pathname === "/oauth/gphotos") {
      const code = url.searchParams.get("code"), state = url.searchParams.get("state");
      let note;
      try {
        if (url.searchParams.get("error") || !code) throw new Error(url.searchParams.get("error") || "no code from Google");
        await pyResult(["gphotos", "exchange", `--code=${code}`, `--state=${state || ""}`]);
        note = "gphotos=connected";
      } catch (err) { note = `ytError=${encodeURIComponent(String(err.message || err).slice(0, 200))}`; }
      res.writeHead(302, { location: `/?${note}#/footage` });
      return res.end();
    }
    if (req.method === "POST" && url.pathname === "/api/gphotos/session") {
      return send(res, 200, await pyResult(["gphotos", "session"]));
    }
    if (req.method === "GET" && url.pathname === "/api/gphotos/session") {
      const id = url.searchParams.get("id") || "";
      if (!/^[A-Za-z0-9_-]{6,200}$/.test(id)) return send(res, 400, { error: "session id" });
      return send(res, 200, await pyResult(["gphotos", "poll", "--id", id]));
    }
    /* Were these taken here? Google removes the location, so a new import waits for this answer before a reel uses it (BL-199). */
    if (req.method === "POST" && url.pathname === "/api/gphotos/place") {
      const b = await body(req);
      if (!/^\d{8}(-\d{1,3})?$/.test(b.folder || "") || !["here", "away", "ask"].includes(b.answer)) return send(res, 400, { error: "folder: an import's folder name; answer: here, away or ask", code: "bad_input" });
      if (importing()) return send(res, 409, { error: "An import is still running. Answer when it is done.", code: "busy" });
      let r;
      try { r = await pyResult(["gphotos", "place", "--folder", b.folder, "--answer", b.answer]); }
      catch (/** @type {any} */ e) { if (/no such import/.test(e.message)) return send(res, 404, { error: "no import with that name", code: "not_found" }); throw e; }
      if (b.answer === "here") autoDrafts("photos from Google Photos, taken here");
      return send(res, 200, r);
    }
    if (req.method === "POST" && url.pathname === "/api/gphotos/import") {
      const b = await body(req);
      if (!/^[A-Za-z0-9_-]{6,200}$/.test(b.id || "")) return send(res, 400, { error: "session id" });
      return send(res, 200, jobView(startTask("gphotos", "import", ["gphotos", "import", "--id", b.id], (job) => {
        const n = job.result?.downloaded ?? job.result?.added ?? 0;
        if (n > 0) autoDrafts(`${n} items from Google Photos`);
      })));
    }
    if (req.method === "POST" && url.pathname === "/api/library") {
      const b = await body(req);
      return send(res, 200, await libraryLook(b.query || "", b.filters || {}, b.limit || 300));
    }
    /* The same search as a GET (30 Nov 2026: a read-only client, such as a screenshot run or an agent allowed GETs only,
       saw an empty library): ?q=&limit=&filters=<JSON>. */
    if (req.method === "GET" && url.pathname === "/api/library") {
      let filters = {};
      try { filters = JSON.parse(url.searchParams.get("filters") || "{}"); } catch { return send(res, 400, { error: "filters: a JSON object" }); }
      if (!filters || typeof filters !== "object" || Array.isArray(filters)) return send(res, 400, { error: "filters: a JSON object" });
      const limit = Math.max(1, Math.min(1000, Number(url.searchParams.get("limit")) || 300));
      return send(res, 200, await libraryLook(String(url.searchParams.get("q") || "").slice(0, 500), filters, limit));
    }
    if (req.method === "GET" && url.pathname === "/api/asset") {
      return send(res, 200, await ask({ cmd: "asset", id: Number(url.searchParams.get("id")) }));
    }
    /* Footage health: per camera, reuse, reels of runway left, what to film next with which camera (cached 10 min;
       ?fresh=1 recounts). POST /api/footage/cameras reads each file's own camera make and model (a job). */
    if (req.method === "GET" && url.pathname === "/api/footage/health") {
      return send(res, 200, await footageHealth(url.searchParams.get("fresh") === "1"));
    }
    /* Where the footage was filmed: files with a GPS position grouped on a ~100 m grid (no file's own position), with
       the home place and its radius, for the Footage map. Read only; kept 10 min, ?fresh=1 recounts. */
    if (req.method === "GET" && url.pathname === "/api/footage/places") {
      return send(res, 200, await ask({ cmd: "footage_places", fresh: url.searchParams.get("fresh") === "1" }));
    }
    /* The moment index (7 Dec 2026, py/studio/moments.py): every video read once a second and split into the stretches
       that show one thing, so Make reels finds a view in the middle of a long clip. POST starts it (a job; only the
       videos not read yet, or force: true for all); GET says how far it is. */
    if (req.method === "POST" && url.pathname === "/api/footage/moments") {
      const opts = await readJson(req).catch(() => ({}));
      if (opts && opts.force !== undefined && typeof opts.force !== "boolean") return send(res, 400, { error: "force must be true or false" });
      return send(res, 200, jobView(startTask("moments", "moments", ["footage", "moments", ...(opts?.force ? ["--force"] : [])])));
    }
    if (req.method === "GET" && url.pathname === "/api/footage/moments") {
      return send(res, 200, (await ask({ cmd: "moments" })) || {});
    }
    if (req.method === "POST" && url.pathname === "/api/footage/cameras") {
      return send(res, 200, jobView(startTask("cameras", "cameras", ["footage", "cameras"])));
    }
    /* The map's tiles, through the studio and kept on disk (server/tiles.mjs: zoom 3-17, only what a view asks for). */
    const tileAt = req.method === "GET" && /^\/api\/tiles\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.png$/.exec(url.pathname);
    if (tileAt) {
      const t = await tiles.get(+tileAt[1], +tileAt[2], +tileAt[3]);
      res.writeHead(t.status, { ...t.headers, "content-length": t.body.length });
      return res.end(t.body);
    }
    /* Place names for the map (py/studio/places.py): a person pressed "Get place names"; GeoNames' file for the world
       ("world") or one country (a two-letter code) is downloaded into DATA/places as a job. */
    if (req.method === "POST" && url.pathname === "/api/places/download") {
      const b = await body(req);
      const which = String(b.which || "world");
      if (which !== "world" && !/^[A-Z]{2}$/.test(which)) return send(res, 400, { error: "which: world or a two-letter country code" });
      return send(res, 200, jobView(startTask("places", "places", ["places", "download", which])));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
