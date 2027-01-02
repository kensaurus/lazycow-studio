/**
 * FILE: server/routes/editor.mjs
 * PURPOSE: Making and changing a reel: assemble, save and read its project, the storyboard and a shot's swap, render, another cut,
 *          the cover, Make reels, sound only, a clip never to use again, and music.
 * OVERVIEW: editorRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { SLUG_RX } from "../trust.mjs";
import { daysLook, footLooks } from "../shared-reads.mjs";

/** @param {Record<string, any>} use */
export function editorRoutes(use) {
  const { PREMISE_PARTS, VIDEO_KINDS, ask, askWorker, jobs, diskGuard, startRender, broadcast, jobView, send, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "POST" && url.pathname === "/api/assemble") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "slug: lowercase letters, digits, dashes" });
      diskGuard();
      const project = await ask({ cmd: "assemble", theme: b.theme, slug: b.slug, faces: !!b.faces, since: b.since || null });
      if (b.render === false) return send(res, 200, { project, job: null });  // the plan only: POST /api/render makes it
      const job = startRender(b.slug);
      return send(res, 200, { project, job: { slug: job.slug, status: job.status } });
    }
    /* A reel about one thing that happened (py/studio/happening.py): what was filmed by day, the days with the most
       never-shown pictures first; then a draft from the files chosen, in their order, with the maker's own words. */
    if (req.method === "GET" && url.pathname === "/api/happenings") {
      const q = url.searchParams, limit = Number(q.get("limit") || 30), each = Number(q.get("each") || 40);
      if (![limit, each].every((n) => Number.isInteger(n) && n >= 1 && n <= 400)) return send(res, 400, { error: "limit and each: whole numbers, 1 to 400", code: "bad_input" });
      const look = daysLook(q);
      return send(res, 200, await footLooks.get(JSON.stringify(look), () => askWorker(look)));
    }
    /* Pictures for an assistant that can see (py/studio/look_at.py): numbered contact sheets of library files, or the
       frames of a finished reel. ?ids=1,2,3 (24 at most, &people=1 for files with people) or ?reel=<slug>. */
    if (req.method === "GET" && url.pathname === "/api/look") {
      const reel = url.searchParams.get("reel"), ids = (url.searchParams.get("ids") || "").split(",").filter(Boolean).map(Number);
      if (reel ? !SLUG_RX.test(reel) : !ids.length || ids.length > 24 || !ids.every((n) => Number.isInteger(n) && n > 0)) return send(res, 400, { error: "ids: 1 to 24 numbers with commas between, or reel: one slug", code: "bad_input" });
      return send(res, 200, await askWorker(reel ? { cmd: "look", reel } : { cmd: "look", ids, people: url.searchParams.get("people") === "1" }));
    }
    if (req.method === "POST" && url.pathname === "/api/happenings") {
      const { render, ...reel } = await body(req);
      if (reel.slug !== undefined && !SLUG_RX.test(String(reel.slug))) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      if (render !== false) diskGuard();
      const project = await askWorker({ cmd: "happening_make", reel });
      footLooks.forget();
      return send(res, 200, { project, job: render === false ? null : jobView(startRender(project.slug)) });
    }
    if (req.method === "POST" && url.pathname === "/api/project") {
      const b = await body(req);
      if (!SLUG_RX.test(b.project?.slug || "")) return send(res, 400, { error: "bad slug" });
      if (b.render) diskGuard();
      const saved = await ask({ cmd: "save_project", project: b.project });
      if (saved.problems.length) return send(res, 200, { ...saved, rendering: false });
      if (b.render) startRender(b.project.slug, "build", { fresh: true });  // saved while the old plan is being made: the new one follows
      return send(res, 200, { ...saved, rendering: !!b.render });
    }
    /* A reel's words beside its pictures (py/studio/storyboard.py): each shot with the lines read over it, other clips
       for one shot, and the swap, which renders again unless render is false. Approved, booked and posted reels stay. */
    if (req.method === "GET" && (url.pathname === "/api/storyboard" || url.pathname === "/api/storyboard/others")) {
      const slug = url.searchParams.get("slug") || "";
      if (!SLUG_RX.test(slug)) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      if (url.pathname === "/api/storyboard") return send(res, 200, await ask({ cmd: "storyboard", action: "board", slug }));
      return send(res, 200, await ask({ cmd: "storyboard", action: "others", slug, shot: Number(url.searchParams.get("shot")), words: String(url.searchParams.get("words") || "").slice(0, 200), limit: Number(url.searchParams.get("limit")) || 3 }));
    }
    if (req.method === "POST" && url.pathname === "/api/storyboard/swap") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      if (!Number.isInteger(b.id)) return send(res, 400, { error: "id: the clip's number, from /api/storyboard/others", code: "bad_input" });
      const busy = jobs.get(b.slug);
      if (busy && busy.status === "running") return send(res, 409, { error: `${b.slug} is being made right now. Swap the picture when it is done.`, code: "busy" });
      if (b.render !== false) diskGuard();
      const done = await ask({ cmd: "storyboard", action: "swap", slug: b.slug, shot: b.shot, id: b.id, words: String(b.words || "").slice(0, 200) });
      return send(res, 200, { ...done, job: b.render === false ? null : jobView(startRender(b.slug, "build", { fresh: true, unlessApproved: true })) });
    }
    /* The words over one shot, in the person's own words (storyboard.say), then the render. */
    if (req.method === "POST" && url.pathname === "/api/storyboard/say") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      if (typeof b.words !== "string" || !b.words.trim()) return send(res, 400, { error: "words: what to write on the picture", code: "bad_input" });
      if (jobs.get(b.slug)?.status === "running") return send(res, 409, { error: "This video is being made right now. Change its words when it is done.", code: "busy" });
      if (b.render !== false) diskGuard();
      const done = await ask({ cmd: "storyboard", action: "say", slug: b.slug, shot: b.shot, words: b.words });
      return send(res, 200, { ...done, job: b.render === false ? null : jobView(startRender(b.slug, "build", { fresh: true, unlessApproved: true })) });
    }
    /* Every line up long enough to be read: the shots under it stay longer (storyboard.slower), then the render. */
    if (req.method === "POST" && url.pathname === "/api/storyboard/slower") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      if (jobs.get(b.slug)?.status === "running") return send(res, 409, { error: `${b.slug} is being made right now. Try again when it is done.`, code: "busy" });
      if (b.render !== false) diskGuard();
      const done = await ask({ cmd: "storyboard", action: "slower", slug: b.slug });
      return send(res, 200, { ...done, job: b.render === false ? null : jobView(startRender(b.slug, "build", { fresh: true, unlessApproved: true })) });
    }
    /* The season a reel is posted in (storyboard.set_season): the daily plan waits for it. Nothing is rendered. */
    if (req.method === "POST" && url.pathname === "/api/reel/season") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      return send(res, 200, await ask({ cmd: "storyboard", action: "season", slug: b.slug, season: String(b.season || "") }));
    }
    /* Render a reel's plan as it is: for one made with render: false, looked at first. */
    if (req.method === "POST" && url.pathname === "/api/render") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "slug: lowercase letters, digits and dashes", code: "bad_input" });
      if ((await ask({ cmd: "storyboard", action: "locked", slug: b.slug })).locked) return send(res, 409, { error: `${b.slug} is approved, booked or already out, so it is not made again.`, code: "locked" });
      return send(res, 200, jobView(startRender(b.slug, "build", { unlessApproved: true })));
    }
    if (req.method === "GET" && url.pathname === "/api/project") {
      if (!SLUG_RX.test(url.searchParams.get("slug") || "")) return send(res, 400, { error: "bad slug" });  // never a path ("../x")
      return send(res, 200, await ask({ cmd: "project", slug: url.searchParams.get("slug") }));
    }
    /* The first second of a rendered video (py/studio/opening.py): words on frame one, and movement. Reads only. */
    if (req.method === "GET" && url.pathname === "/api/opening") {
      const slug = url.searchParams.get("slug") || "";
      if (!SLUG_RX.test(slug)) return send(res, 400, { error: "bad slug" });
      return send(res, 200, await ask({ cmd: "opening", slug }));
    }
    if (req.method === "POST" && url.pathname === "/api/alternate") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "bad slug" });
      diskGuard();
      const made = await ask({ cmd: "alternate", slug: b.slug, moving: b.moving === true });
      startRender(made.slug);
      return send(res, 200, made);
    }
    if (req.method === "POST" && url.pathname === "/api/cover") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "") || !Number.isFinite(b.t)) return send(res, 400, { error: "slug and time" });
      return send(res, 200, await ask({ cmd: "cover", slug: b.slug, t: b.t }));
    }
    if (req.method === "POST" && url.pathname === "/api/autopilot") {
      const b = await body(req);
      diskGuard();
      // One theme per helper call, each render queued as soon as its reel exists: a big batch never waits past the
      // helper's 10-minute limit, and a reel that was made is never left without its render.
      const made = [];
      let themesIn = (Array.isArray(b.themes) ? b.themes : []).filter((x) => typeof x === "string").slice(0, 40);
      // No themes named: every theme (the MCP tool and docs/openapi.yaml say so). Before 13 Nov an empty list made nothing.
      const themesHere = Object.keys((await ask({ cmd: "themes" })) || {});
      const unknown = themesIn.filter((t) => !themesHere.includes(t));  // said in "failed": a mistyped key answered made [] and failed []
      if (!themesIn.length) themesIn = themesHere.slice(0, 40);
      // Results' "Make a reel like this" (Track B → Track A): the look, layout and recipe it names; Python keeps only known ones.
      const preset = b.preset && typeof b.preset === "object" && !Array.isArray(b.preset)
        ? Object.fromEntries(["look", "style", "recipe", "mode"].filter((k) => typeof b.preset[k] === "string" && /^[a-z0-9 -]{1,40}$/.test(b.preset[k])).map((k) => [k, b.preset[k]])) : null;
      // 7 Dec 2026 (studio.arcs): the mood and story shape of every short reel, and whether shots may be treated
      // (reverse, slow, fast, punch-in); left out, each reel draws its own.
      const shape = {};
      for (const [k, known] of [["mood", ["calm", "steady", "lively"]], ["arc", ["build", "settle", "pulse", "even"]]]) {
        if (b[k] === undefined || b[k] === null || b[k] === "" || b[k] === "any") continue;
        if (!known.includes(b[k])) return send(res, 400, { error: `${k} must be one of ${known.join(", ")}` });
        shape[k] = b[k];
      }
      if (b.treatments === false) shape.treatments = false;
      // 7 Dec 2026 (studio.premise): what kind of reel each one is. "auto" draws it against what was seen around now;
      // a value asks for it; left out keeps the plain part (no format, music, captions).
      for (const [k, known] of Object.entries(PREMISE_PARTS)) {
        if (b[k] === undefined || b[k] === null || b[k] === "") continue;
        if (b[k] !== "auto" && !known.includes(b[k])) return send(res, 400, { error: `${k} must be auto or one of ${known.join(", ")}` });
        shape[k] = b[k];
      }
      // 29 Dec 2026 (py/studio/kinds.py): the kind of video. Left out, the project's own kinds take turns; "none" is no kind.
      if (b.kind !== undefined && b.kind !== null && b.kind !== "" && b.kind !== "auto") {
        if (b.kind !== "none" && !VIDEO_KINDS.includes(b.kind)) return send(res, 400, { error: `kind must be auto, none or one of ${VIDEO_KINDS.join(", ")}` });
        shape.kind = b.kind;
      }
      const mk = { slug: `make-${Date.now().toString(36)}`, kind: "make", status: "running", queued: Date.now(), started: Date.now(), lines: [], stage: 0, stages: 1, done: 0, of: themesIn.length, label: "picking footage" };
      jobs.set(mk.slug, mk); broadcast("job", mk, true);
      for (const t of themesIn) {
        mk.label = `picking footage for ${t}`; broadcast("job", mk, true);
        if (unknown.includes(t)) { mk.lines.push(`${t}: no such theme. ${themesHere.length ? `Themes here: ${themesHere.slice(0, 20).join(", ")}` : "This project has none yet"}`); mk.done++; continue; }
        try { for (const m of await askWorker({ cmd: "autopilot", themes: [t], since: b.since || null, faces: !!b.faces, cut: ["short", "long", "walk", "take", "auto"].includes(b.cut) ? b.cut : null, vary: b.vary !== false, ...(typeof b.learned === "boolean" ? { learned: b.learned } : {}), ...(b.asks === true ? { asks: true } : {}), ...(preset ? { preset } : {}), ...shape })) { made.push(m); if (b.render !== false) startRender(m.slug); } }
        catch (e) { console.error(`[autopilot] ${t}: ${e.message || e}`); mk.lines.push(`${t}: ${String(e.message || e).split(/\r?\n/)[0]}`); }
        mk.done++; broadcast("job", mk, true);
      }
      Object.assign(mk, { status: made.length || !themesIn.length ? "done" : "error", ended: Date.now(), label: `${made.length} new reel${made.length === 1 ? "" : "s"} ${b.render === false ? "planned" : "queued"}`, result: { made } });
      broadcast("job", mk, true);
      return send(res, 200, { made, failed: mk.lines });  // failed: "theme: why" for each theme that made nothing
    }
    /* The broad kinds of video this project makes (py/studio/kinds.py): every new reel is made as one of them, in turn. */
    if (url.pathname === "/api/kinds" && (req.method === "GET" || req.method === "POST")) {
      if (req.method === "POST") {
        const b = await body(req), odd = Array.isArray(b.kinds) ? b.kinds.find((k) => !VIDEO_KINDS.includes(k)) : "";
        if (odd !== undefined) return send(res, 400, { error: `kinds: a list of up to three of ${VIDEO_KINDS.join(", ")}` });
        if (new Set(b.kinds).size > 3) return send(res, 400, { error: "kinds: at most 3" });
        await ask({ cmd: "live", action: "settings", set: { drafts: { kinds: b.kinds } } });
      }
      return send(res, 200, await ask({ cmd: "kinds" }));
    }
    if (req.method === "POST" && url.pathname === "/api/remix") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "bad slug" });
      // The quiet bed of the clips' own sound under the cuts (BL-010, py/studio/sound.py ambience): left out, as the reel has it.
      if (b.ambience !== undefined && typeof b.ambience !== "boolean") return send(res, 400, { error: "ambience: true or false" });
      if (b.ambience !== undefined) diskGuard();  // no room: said before anything is changed
      if (b.ambience !== undefined) await ask({ cmd: "place_sound", slug: b.slug, on: b.ambience });
      return send(res, 200, jobView(startRender(b.slug, "remix")));
    }
    if (req.method === "POST" && url.pathname === "/api/veto") {
      const b = await body(req);
      if (b.keep !== undefined) return send(res, 200, await ask({ cmd: "keep", id: Number(b.id), on: b.keep === true }));  // "use it anyway"
      return send(res, 200, await ask({ cmd: "veto", id: Number(b.id), on: b.on !== false, note: String(b.note || "").slice(0, 200) }));
    }
    if (req.method === "GET" && url.pathname === "/api/audio") {
      return send(res, 200, await ask({ cmd: "audio_list" }));
    }
    if (req.method === "POST" && url.pathname === "/api/audio/fetch") {
      const b = await body(req);
      if (!["music", "sfx"].includes(b.kind)) return send(res, 400, { error: "kind: music or sfx" });
      return send(res, 200, await ask({ cmd: "audio_fetch", kind: b.kind, query: String(b.query || "").slice(0, 120), n: 4 }));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
