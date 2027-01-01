/**
 * FILE: server/routes/stills.mjs
 * PURPOSE: Photo posts (py/studio/stills.py): carousels and a Story made from the footage's photos: the sets and their pictures,
 *          make, approve, post or book as a Story or as one post on Facebook or Bluesky, delete.
 * OVERVIEW: stillsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { join } from "node:path";

const TO = ["facebook", "bluesky"];  // where a set can go as one post with every slide (stills.PHOTO_NETS)
/** @param {Record<string, any>} use */
export function stillsRoutes(use) {
  const { STORY_FORMATS, DATA, pyResult, jobs, startTask, jobView, send, sendFile, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- photo posts (py/studio/stills.py): carousels and a Story drawn from the footage's photos, with captions
       per network. Made and kept here for review; only /story, /post and /schedule send one, each a person's press. ---------- */
    if (req.method === "GET" && url.pathname === "/api/stills") {
      try {
        const r = await pyResult(["stills", "list"], null, 60_000);
        const job = jobs.get("stills");
        return send(res, 200, { ...r, job: job ? jobView(job) : null });
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/stills/make") {
      const b = await body(req);
      const cur = jobs.get("stills");
      if (cur && cur.status === "running") return send(res, 409, { error: "Photo posts are being made; wait for them to finish." });
      const args = ["stills", "make", "--n", String(Number.isInteger(b.n) ? Math.min(Math.max(b.n, 1), 20) : 10)];
      if (typeof b.style === "string" && /^[a-z]{2,20}$/.test(b.style)) args.push("--style", b.style);
      if (typeof b.theme === "string" && /^[a-z]{2,20}$/.test(b.theme)) args.push("--theme", b.theme);
      if (Number.isInteger(b.seed) && b.seed > 0) args.push("--seed", String(b.seed));
      // A 9:16 Story format (shared/story-formats.json, BL-185) instead of a carousel; an unknown one is refused here.
      if (b.format !== undefined && b.format !== null && b.format !== "") {
        if (!STORY_FORMATS.includes(b.format)) return send(res, 400, { error: `format: one of ${STORY_FORMATS.join(", ")}` });
        args.push("--format", b.format);
      }
      return send(res, 200, jobView(startTask("stills", "stills", args)));
    }
    if (req.method === "GET" && url.pathname === "/api/stills/file") {
      const id = url.searchParams.get("id") || "", f = url.searchParams.get("f") || "";
      if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(id) || !/^((slide-\d{2}|guide-\d{2}|xiaohongshu-\d{2}|nap-camp-\d{2}|strip|story)\.jpg|story\.mp4|(xiaohongshu|nap-camp)\.zip)$/.test(f)) return send(res, 400, "id and f", "text/plain");
      return sendFile(req, res, join(DATA, "stills", id, f));
    }
    if (req.method === "POST" && url.pathname === "/api/stills/approve") {
      const b = await body(req);
      if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(String(b.id || ""))) return send(res, 400, { error: "id: a photo post's id" });
      try { return send(res, 200, await pyResult(["stills", "approve", b.id], null, 60_000)); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    // The same pictures in another network's size, to download and post by hand (stills.export). Nothing is sent.
    if (req.method === "POST" && url.pathname === "/api/stills/export") {
      const b = await body(req);
      if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(String(b.id || ""))) return send(res, 400, { error: "id: a photo post's id" });
      if (!["xiaohongshu", "nap-camp"].includes(b.size)) return send(res, 400, { error: "size: xiaohongshu or nap-camp" });
      try { const r = await pyResult(["stills", "export", b.id, "--size", b.size], null, 180_000); return send(res, r.error ? 409 : 200, r); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    // Post a set to Instagram as a Story now (stills.post_story: a short video of its slides). Outward-facing: the UI
    // asks first; one set at a time; a set already sent says when.
    if (req.method === "POST" && url.pathname === "/api/stills/story") {
      const b = await body(req);
      if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(String(b.id || ""))) return send(res, 400, { error: "id: a photo post's id" });
      const cur = jobs.get("stills-story");
      if (cur && cur.status === "running") return send(res, 409, { error: "A Story is being sent; wait for it to finish." });
      return send(res, 200, jobView(startTask("stills-story", "stills", ["stills", "story", b.id])));
    }
    // Post every slide of a set as one post on the Facebook Page or Bluesky now (stills.post_photos). The UI asks first; the
    // job's result is {error, code: "faces"} when a slide shows a face and force was not given: nothing was sent.
    if (req.method === "POST" && url.pathname === "/api/stills/post") {
      const b = await body(req);
      if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(String(b.id || ""))) return send(res, 400, { error: "id: a photo post's id" });
      if (!TO.includes(b.network)) return send(res, 400, { error: `network: one of ${TO.join(", ")}` });
      const cur = jobs.get("stills-post");
      if (cur && cur.status === "running") return send(res, 409, { error: "A photo post is being sent; wait for it to finish." });
      return send(res, 200, jobView(startTask("stills-post", "stills", ["stills", "post", b.id, "--to", b.network, ...(b.force === true ? ["--force"] : [])])));
    }
    // Book a set as an Instagram Story, or with `network` as one post there (the studio sends it at its time), or take it back.
    // A set with a face on a slide is refused (409, code "faces") unless the person says yes (force).
    if (req.method === "POST" && (url.pathname === "/api/stills/schedule" || url.pathname === "/api/stills/unschedule")) {
      const b = await body(req);
      if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(String(b.id || ""))) return send(res, 400, { error: "id: a photo post's id" });
      const args = ["stills", url.pathname.endsWith("unschedule") ? "unschedule" : "schedule", b.id];
      if (b.network !== undefined && b.network !== null) {
        if (!TO.includes(b.network)) return send(res, 400, { error: `network: one of ${TO.join(", ")}, or leave it out for an Instagram Story` });
        args.push("--to", b.network);
      }
      if (b.at !== undefined && b.at !== null && b.at !== "") {
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(String(b.at))) return send(res, 400, { error: "at: a day and time with its zone, like 2027-01-20T12:15+09:00" });
        args.push("--at", b.at);
      }
      if (b.force === true) args.push("--force");
      try {
        const r = await pyResult(args, null, 120_000);
        if (r.error) return send(res, r.code === "faces" ? 409 : 400, r);
        return send(res, 200, r);
      } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/stills/delete") {
      const b = await body(req);
      if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(String(b.id || ""))) return send(res, 400, { error: "id: a photo post's id" });
      try { return send(res, 200, await pyResult(["stills", "delete", b.id], null, 30_000)); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
