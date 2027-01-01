/**
 * FILE: server/routes/posts.mjs
 * PURPOSE: The posting log and what posts by itself: publish, plan, move, skip, stop and swap bookings, mark one posted, the
 *          calendar file, and the settings and runs of autopost.
 * OVERVIEW: postsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: The timers and their state stay in server/review.mjs; `state` reads whether a plan or a check is running at that moment.
 */
import { setStartup, startupState } from "../../scripts/autostart.mjs";
import { AUTO_NETS, OPTIONAL_NETS, todayIn } from "../autoplan.mjs";
import { UNSCHEDULERS, extensionConnected, theirTime } from "../helper.mjs";
import { lastError } from "../py.mjs";
import { forgetSharedReads, lastRead, sharedRead } from "../shared-reads.mjs";
import { YT_PER_DAY } from "../swap.mjs";
import { NET_RX, SLUG_RX, approvalRefusal } from "../trust.mjs";

/** @param {Record<string, any>} use */
export function postsRoutes(use) {
  const { QUIET, pick, AUDIENCE_TZ, py, pyResult, autoRuns, lastLesson, liveSettings, runChecks, autoReady, autoPlan, ICS_PREFIX, calendar, calendarIcs, openedAt, ask, jobs,
    startTask, AUTO_DRAFTS_ENV, draftsPerDay, draftsToday, draftsState, watchView, autoReplaceState, saveAutoReplace, staleBookings, unapprovedView, unusedView, swapping,
    tickReplace, startHelperReplace, STOP_KEY, startStopBookings, jobView, reviewRows, send, body, questionGone, state } = use;
  const noPost = (/** @type {number} */ id) => `There is no post with the number ${id}. It may have been taken off: read the list again (GET /api/posts), then choose one.`;
  /** Is there a video by this name: in Review, in the reel list (a plan not made yet too), a long video, or in the log already? */
  const known = async (/** @type {string} */ slug) => {
    if (slug.startsWith("vlog-") || (await reviewRows()).some((/** @type {any} */ r) => r.slug === `story-${slug}` || r.slug === slug)) return true;
    const [o, rows] = await Promise.all([sharedRead("overview", () => ask({ cmd: "overview" })), sharedRead("posts", () => ask({ cmd: "posts" }))]);
    return [...(o?.reels || []), ...(Array.isArray(rows) ? rows : [])].some((r) => r.slug === slug);
  };
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "POST" && url.pathname === "/api/publish") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "") || !NET_RX.test(b.network || "")) return send(res, 400, { error: "slug and network" });
      if (b.at && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}([+-]\d{2}:\d{2})?$/.test(b.at)) return send(res, 400, { error: "time: YYYY-MM-DDTHH:MM, optionally with +HH:MM" });
      if (b.network === "youtube") return send(res, 400, { error: "YouTube has its own route: POST /api/youtube/upload with slug and at." });  // it started a job that could only fail
      // Refused here with a plain 409, not only later inside the job (publish.assert_approved checks again).
      const unapproved = approvalRefusal((await reviewRows()), b.slug);
      if (unapproved) return send(res, 409, { error: unapproved });
      const args = ["publish", b.slug, b.network];
      if (b.at) args.push("--at", theirTime(b.at, AUDIENCE_TZ));
      if (Number.isInteger(b.id)) args.push("--id", String(b.id));
      if (b.three === true && b.network !== "instagram-story") return send(res, 400, { error: "three: only for an Instagram Story (network instagram-story)" });
      if (typeof b.three === "boolean" && b.network === "instagram-story") args.push("--three", b.three ? "on" : "off");
      return send(res, 200, jobView(startTask(`post-${b.slug}-${b.network}`, "post", args)));
    }
    /* Bookings holding older words, grouped by why; the switch that swaps them by itself. */
    /* Runs by itself: what it does, when it last ran, what it found; change it; run a part now. */
    /* The making side of the loop (Track A, 24 Nov): drafts from new footage and learned looks, as Today's loop
       strip and Settings › AI show them. Changed with POST /api/autopost {set: {drafts|learn: {...}}}. */
    if (req.method === "GET" && url.pathname === "/api/loop") {
      const st = await liveSettings(), d = draftsState(), today = draftsToday();
      return send(res, 200, { drafts: { ...st.drafts, perDayNow: await draftsPerDay(), env: AUTO_DRAFTS_ENV != null, today: d.day === today ? d.n || 0 : 0,
        last: d.last || (d.day ? `${d.day}T00:00:00Z` : null), lastExact: !!d.last, lastN: d.last ? (d.lastMade || []).length : d.n || 0, lastMade: d.lastMade || [],
        lastSteer: d.lastSteer || [], lastWhy: d.lastWhy || null, total: d.total ?? null, watch: watchView(), quiet: QUIET,
        // 30 Nov 2026: why the last run made nothing (the queue was full) and the themes it skipped (worn footage).
        held: d.held || null, lastSkipped: d.lastSkipped || [] },
        learn: { ...st.learn, env: pick("STUDIO_PERF_STEER", "") !== "", paused: await ask({ cmd: "paused_looks" }).catch(() => null) }, lesson: lastLesson() });
    }
    if (req.method === "GET" && url.pathname === "/api/autopost") {
      // ready: which networks the daily plan can book on right now (autoReady, the same test autoPlan books by). Review
      // reads it to say what Approve leads to: with none ready an approved reel is kept, and nothing is booked (BL-132).
      const [settings, waiting, ready] = await Promise.all([liveSettings(), ask({ cmd: "live", action: "waiting" }), autoReady().catch(() => null)]);
      const tz = AUDIENCE_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;
      return send(res, 200, { settings, runs: autoRuns(), waiting, chrome: extensionConnected(), startup: startupState(), planning: !!state.planning,
        checking: !!state.checking, networks: AUTO_NETS.filter((n) => !OPTIONAL_NETS.includes(n) || ready?.[n]), ready, today: todayIn(tz) });
    }
    if (req.method === "POST" && url.pathname === "/api/autopost") {
      const b = await body(req);
      if (!b.set || typeof b.set !== "object" || Array.isArray(b.set)) return send(res, 400, { error: "set: {plan|verify|catchUp|tidy|health|drafts|learn|explainers: {...}}" });
      return send(res, 200, { settings: await ask({ cmd: "live", action: "settings", set: b.set }) });
    }
    if (req.method === "POST" && url.pathname === "/api/autopost/run") {
      const b = await body(req);
      if (b.what === "preview") {
        if (b.days != null && !(Number.isInteger(b.days) && b.days >= 1 && b.days <= 60)) return send(res, 400, { error: "days: a whole number, 1 to 60" });
        return send(res, 200, await autoPlan({ confirm: false, why: "asked", days: b.days || 0 }));
      }
      if (b.what === "plan") { if (state.planning) return send(res, 409, { error: "Plan posts is already running." }); autoPlan({ why: "asked" }).catch((e) => console.error(`[auto-plan] ${e.message || e}`)); return send(res, 202, { started: true }); }
      if (b.what === "check") return send(res, 200, await runChecks({ health: true }));
      return send(res, 400, { error: "what: preview, plan or check" });
    }
    /* A post that needs a person: it is out after all (kept at its booked time), or set aside (history, never deleted). */
    if (req.method === "POST" && url.pathname === "/api/autopost/post") {
      const b = await body(req);
      if (!Number.isInteger(b.id) || b.id < 1 || !["out", "aside"].includes(b.action)) return send(res, 400, { error: "id and action: out or aside" });
      return send(res, 200, await ask({ cmd: "live", action: b.action === "out" ? "seen" : "aside", id: b.id, source: "you said it is out" }));
    }
    if (req.method === "POST" && url.pathname === "/api/autopost/startup") {
      const b = await body(req);
      if (typeof b.on !== "boolean") return send(res, 400, { error: "on: true or false" });
      try { return send(res, 200, setStartup(b.on)); } catch (e) { return send(res, 400, { error: String(e.message || e) }); }
    }
    if (req.method === "GET" && url.pathname === "/api/posts/stale") {
      const s = autoReplaceState(), list = await staleBookings();
      const groups = {}; for (const x of list) groups[x.why] = (groups[x.why] || 0) + 1;
      const readyYt = list.filter((x) => x.why === "ready" && x.network === "youtube").length;
      return send(res, 200, { on: s.on, today: { youtube: s.yt, perDay: YT_PER_DAY }, done: s.done, failed: s.failed || 0, last: s.last, busy: swapping(),
        total: list.length, groups, youtubeLater: Math.max(0, readyYt - Math.max(0, YT_PER_DAY - s.yt)), list });
    }
    /* Booked, but not approved: how many days are left, what waits and what goes out with its old video, and what is missing
       (POST /api/reels/approve is the answer to it). */
    if (req.method === "GET" && url.pathname === "/api/posts/unused") {
      const days = Number(url.searchParams.get("days") || 0), slug = url.searchParams.get("slug") || "";
      if (days && !(Number.isInteger(days) && days >= 1 && days <= 60)) return send(res, 400, { error: "days: a whole number, 1 to 60" });
      if (slug && !/^[a-z0-9][a-z0-9-]{0,80}$/i.test(slug)) return send(res, 400, { error: "slug: the name of one video" });
      return send(res, 200, await unusedView({ days, slug }));
    }
    if (req.method === "GET" && url.pathname === "/api/posts/unapproved") return send(res, 200, { list: await unapprovedView() });
    if (req.method === "POST" && url.pathname === "/api/posts/autoreplace") {
      const b = await body(req);
      if (typeof b.on !== "boolean") return send(res, 400, { error: "on: true or false" });
      const s = autoReplaceState(); s.on = b.on;
      if (b.retry === true) s.fails = {};  // "Try them again": the stopped swaps start over
      saveAutoReplace(s);
      if (s.on) setTimeout(tickReplace, 0);
      return send(res, 200, { on: s.on });
    }
    if (req.method === "POST" && url.pathname === "/api/posts/replace") {
      // Swap one booking for the reel's current render (publish.replace): Facebook and YouTube by API, Bluesky by itself,
      // TikTok through your Chrome (take it off, then book the new one in the same slot).
      const b = await body(req);
      if (!Number.isInteger(b.id) || b.id < 1) return send(res, 400, { error: "id" });
      if (!SLUG_RX.test(b.slug || "") || !NET_RX.test(b.network || "")) return send(res, 400, { error: "slug and network" });
      const unapproved = approvalRefusal((await reviewRows()), b.slug);
      if (unapproved) return send(res, 409, { error: unapproved });
      if (UNSCHEDULERS.includes(b.network)) {
        const row = (await ask({ cmd: "posts" })).find((p) => p.id === b.id && p.slug === b.slug && p.network === b.network);
        if (!row || !["scheduled", "queued"].includes(row.status) || !row.at) return send(res, 400, { error: "no such booking" });
        return send(res, 200, jobView(startHelperReplace({ slug: b.slug, network: b.network, at: row.at, postId: b.id })));
      }
      return send(res, 200, jobView(startTask(`post-${b.slug}-${b.network}`, "post", ["publish", "--replace", String(b.id)])));
    }
    if (req.method === "POST" && url.pathname === "/api/posts/stop") {
      /* Stop every booking from a day on (startStopBookings). {from: YYYY-MM-DD, networks?: [...], dryRun?: true}: the dry
         run (the default) lists per row what would happen and counts by how; dryRun: false starts the "posts-stop" job.
         {from, done: [ids]}: by-hand bookings the person removed on the network, marked dropped ("stopped from <day>").
         overCap: n stops only the bookings past n a week on their network (posting.over_cap_ids), e.g. after the limit fell. */
      const b = await body(req);
      if (typeof b.from !== "string" || !/^\d{4}-\d\d-\d\d$/.test(b.from)) return send(res, 400, { error: "from: a day, YYYY-MM-DD" });
      const nets = Array.isArray(b.networks) ? b.networks : b.networks == null ? [] : null;
      if (!nets || nets.length > 30 || !nets.every((n) => typeof n === "string" && NET_RX.test(n))) return send(res, 400, { error: "networks: a list of network names" });
      const slugs = Array.isArray(b.slugs) ? b.slugs.map((x) => String(x).replace(/^story-/, "")) : b.slugs == null ? [] : null;
      if (!slugs || slugs.length > 500 || !slugs.every((x) => SLUG_RX.test(x))) return send(res, 400, { error: "slugs: a list of reel slugs" });
      const clean = (e) => String(e.message || e).split(/\r?\n/)[0].replace(/^\w*Error: /, "").replace(/ \(posting\.py:\d+\)$/, "");
      const overCap = b.overCap == null ? 0 : Number(b.overCap);
      if (!Number.isInteger(overCap) || overCap < 0 || overCap > 50) return send(res, 400, { error: "overCap: posts a week, 1 to 50" });
      if (b.done != null) {
        if (!Array.isArray(b.done) || !b.done.length || b.done.length > 500 || !b.done.every((id) => Number.isInteger(id) && id > 0)) return send(res, 400, { error: "done: a list of booking ids" });
        const out = [];
        for (const id of b.done) {
          try { out.push({ id, ...(await ask({ cmd: "posts", action: "stopped", id, from: b.from, how: "removed by hand" })) }); }
          catch (e) { out.push({ id, error: clean(e) }); }
        }
        return send(res, 200, { stopped: out });
      }
      if (b.dryRun !== false) {
        try { return send(res, 200, await ask({ cmd: "posts", action: "stop", from: b.from, networks: nets, slugs, ...(overCap ? { overCap } : {}) })); }
        catch (e) { return send(res, 400, { error: clean(e) }); }
      }
      const busy = jobs.get(STOP_KEY);
      if (busy && ["queued", "running"].includes(busy.status)) return send(res, 409, { error: "Stopping is already running.", job: jobView(busy) });
      return send(res, 200, jobView(startStopBookings({ from: b.from, networks: nets, slugs, overCap })));
    }
    if (req.method === "POST" && url.pathname === "/api/posts/move") {
      // Another day or time for a post the studio sends itself, or a reminder (posting.move refuses the rest).
      const b = await body(req);
      if (!Number.isInteger(b.id) || typeof b.at !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d([+-]\d\d:\d\d|Z)?$/.test(b.at)) return send(res, 400, { error: "id and at (YYYY-MM-DDTHH:MM)" });
      /* A Short scheduled on YouTube moves there first (youtube.move: videos.update publishAt, then the same row), so the
         log never holds a time YouTube does not (6 Dec 2026: five Shorts sat on Monday to Wednesday and could not be
         spread over the week from here). */
      const rows = await ask({ cmd: "posts" }).catch(() => null);
      const row = Array.isArray(rows) ? rows.find((p) => p.id === b.id) : null, at = theirTime(b.at, AUDIENCE_TZ);
      if (Array.isArray(rows) && !row) return send(res, 404, { error: noPost(b.id), code: "not_found" });
      if (row?.network === "youtube" && row.status === "scheduled" && row.remote_id) {
        try { await pyResult(["youtube", "move", "--id", String(b.id), "--at", at], null, 120_000); forgetSharedReads(); await ask({ cmd: "asks", action: "moved", id: b.id }).catch((e) => console.error(`[asks] ${e.message || e}`)); return send(res, 200, await ask({ cmd: "posts" })); }
        catch (e) { return send(res, 400, { error: String(e.message || e).replace(/^RuntimeError: /, "") }); }
      }
      try { return send(res, 200, await ask({ cmd: "posts", action: "move", id: b.id, at })); }
      catch (e) { return send(res, 400, { error: String(e.message || e).replace(/^ValueError: /, "").replace(/ \(posting\.py:\d+\)$/, "") }); }
    }
    if (req.method === "POST" && url.pathname === "/api/posts/skip") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "bad slug" });
      const rows = await ask({ cmd: "posts", action: "skip", slug: b.slug, on: b.on !== false });
      if (b.on !== false) await questionGone(b.slug);  // a question nobody will see is not answered either
      return send(res, 200, rows);
    }
    if (req.method === "GET" && url.pathname === "/api/posts") {
      return send(res, 200, await (url.searchParams.get("last") === "1" ? lastRead : sharedRead)("posts", () => ask({ cmd: "posts" })));
    }
    if (req.method === "POST" && url.pathname === "/api/posts/plan") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "") || !NET_RX.test(b.network || "") || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}([+-]\d{2}:\d{2})?$/.test(b.at || "")) return send(res, 400, { error: "slug, network and time (YYYY-MM-DDTHH:MM)" });
      const slug = b.slug.replace(/^story-/, "");
      if (!(await known(slug))) return send(res, 404, { error: `There is no video named ${slug}. GET /api/drafts lists them; check the name, then plan it again.`, code: "not_found" });
      return send(res, 200, await ask({ cmd: "posts", action: "plan", slug: b.slug, network: b.network, at: b.at }));
    }
    if (req.method === "POST" && ["/api/posts/done", "/api/posts/drop", "/api/posts/booked", "/api/posts/notthere", "/api/posts/link"].includes(url.pathname)) {
      const b = await body(req);
      if (!Number.isInteger(b.id)) return send(res, 400, { error: "id" });
      const action = url.pathname.split("/").pop();
      if (b.at && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}([+-]\d{2}:\d{2})?$/.test(b.at)) return send(res, 400, { error: "time: YYYY-MM-DDTHH:MM" });
      try { return send(res, 200, await ask({ cmd: "posts", action, id: b.id, url: String(b.url || "").slice(0, 500), at: b.at || null })); }
      catch (/** @type {any} */ e) { if (/^KeyError\b/.test(String(e.message))) return send(res, 404, { error: noPost(b.id), code: "not_found" }); throw e; }
    }
    /* Will it post? One video beside what one network takes (without network: every one it has files for): length, shape, words, hashtags (py/studio/willpost.py). Reads only. */
    if (req.method === "GET" && url.pathname === "/api/posts/fits") {
      const slug = url.searchParams.get("slug") || "", network = url.searchParams.get("network") || "";
      if (!SLUG_RX.test(slug)) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      if (network && !NET_RX.test(network)) return send(res, 400, { error: "network", code: "bad_input" });
      return send(res, 200, await ask({ cmd: "posts", action: "fits", slug, network }));
    }
    /* The bookings in a calendar app (server/calendar.mjs). The address is shown once, when it is made: only its hash is kept. */
    if (url.pathname === "/api/posts/calendar" && ["GET", "POST"].includes(req.method)) {
      const b = req.method === "POST" ? await body(req) : null;
      if (b && typeof b.on !== "boolean") return send(res, 400, { error: "on: true (a new address) or false (none)" });
      try {
        if (!b) return send(res, 200, calendar.view(req));
        if (!b.on) return send(res, 200, calendar.drop(req));
        const { path, ...made } = calendar.make(req, b.lang === "ja");
        return send(res, 200, { ...made, url: openedAt(req) + path });
      } catch (/** @type {any} */ e) { if (!e.status) throw e; return send(res, e.status, { error: e.message, code: e.code }); }
    }
    if (req.method === "GET" && url.pathname === "/api/posts/ics") {
      if (url.searchParams.get("all") === "1") {
        const text = await calendarIcs(url.searchParams.get("lang") === "ja");
        res.writeHead(200, { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${ICS_PREFIX}-all.ics"`, "cache-control": "no-store" });
        return res.end(text);
      }
      const id = Number(url.searchParams.get("id"));
      if (!Number.isInteger(id)) return send(res, 400, "id", "text/plain");
      const r = await py(["posts", "ics", String(id)]);
      if (r.code !== 0) return send(res, 404, lastError(r.err) || "no such plan", "text/plain");
      res.writeHead(200, { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${ICS_PREFIX}-${id}.ics"` });
      return res.end(r.out);
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
