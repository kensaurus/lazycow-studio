/**
 * FILE: server/routes/versions.mjs
 * PURPOSE: Versions of a reel (py/studio/versions.py): what is waiting, the list, the files and shots, a re-cut, choosing or
 *          discarding one; and the sound level of booked reels (py/studio/levels.py).
 * OVERVIEW: versionsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: Both answers are kept a while here and forgotten when one of these routes changes something.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isSlug } from "../trust.mjs";

/** @param {Record<string, any>} use */
export function versionsRoutes(use) {
  const { DATA, pyResult, jobs, startTask, jobView, send, sendFile, body } = use;
  let levelsCache = null, versionsCache = null;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* Versions of a reel (py/studio/versions.py): a better cut made beside the live one, which a person compares and
       chooses. Re-cutting renders and asks the AI reviewer (inside the AI limits); choosing is the person's approval. */
    if (req.method === "GET" && url.pathname === "/api/versions/todo") {
      if (!versionsCache || Date.now() - versionsCache.at > 60e3 || url.searchParams.get("fresh") === "1") {
        versionsCache = { at: Date.now(), data: await pyResult(["versions", "todo"], null, 120_000) };
      }
      // switching: reels whose "Switch to the new version" is still rendering (about 10 minutes), so a page opened or
      // reloaded meanwhile shows the switch instead of offering the button again (2 Dec 2026: it answered 409).
      const switching = {};
      for (const [key, j] of jobs) if (j?.kind === "versions" && key.startsWith("ver-") && j.status === "running") switching[key.slice(4)] = { pct: j.pct || 0, label: j.label || "" };
      return send(res, 200, { ...versionsCache.data, making: jobView(jobs.get("versions") || null), switching });
    }
    if (req.method === "GET" && url.pathname === "/api/versions") {
      const slug = url.searchParams.get("slug") || "";
      if (!isSlug(slug)) return send(res, 400, { error: "slug" });
      return send(res, 200, await pyResult(["versions", "list", "--slug", slug], null, 60_000));
    }
    if (req.method === "GET" && url.pathname === "/api/versions/file") {
      const slug = url.searchParams.get("slug") || "", n = Number(url.searchParams.get("n")), kind = url.searchParams.get("kind");
      if (!isSlug(slug) || !Number.isInteger(n) || n < 1 || n > 999 || !["master", "hook"].includes(kind)) return send(res, 400, "slug, n and kind", "text/plain");
      return sendFile(req, res, join(DATA, "versions", slug, `v${n}`, kind === "hook" ? "hook.jpg" : `${slug}_9x16.mp4`));
    }
    /* Batch C, read only: each version of one reel as a shot strip (shots with their place in time and thumbnail, the
       words, the look and the music), with its review score and basis, for Versions' side-by-side shot diff. */
    if (req.method === "GET" && url.pathname === "/api/versions/shots") {
      const slug = url.searchParams.get("slug") || "";
      if (!isSlug(slug)) return send(res, 400, { error: "slug" });
      const dir = join(DATA, "versions", slug), json = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
      let names = [];
      try { names = readdirSync(dir).filter((d) => /^v\d+$/.test(d)); } catch { /* no versions */ }
      const versions = names.map((d) => {
        const meta = json(join(dir, d, "version.json")) || {}, man = json(join(dir, d, "manifest.json")) || {}, reel = json(join(dir, d, "reel.json")) || {};
        if (!meta.n) return null;
        return { n: meta.n, status: meta.status, made: meta.made, why: meta.why || "", verdict: meta.verdict || null,
          review: meta.review ? { hook: meta.review.hook ?? null, look: meta.review.look ?? null, mismatches: (meta.review.mismatches || []).length, basis: meta.review.basis || "video", at: meta.review.at || null } : null,
          seconds: man.durationSec ?? null, look: reel.look || man.look || null, grade: reel.grade || null, typeKit: reel.typeKit || null, palette: reel.palette || null, style: reel.style || man.style || null,
          music: man.audio?.music?.title || (typeof reel.music === "string" ? reel.music : reel.music?.title) || null,
          shots: (man.shots || []).map((s) => ({ file: s.file, at: s.timelineStart ?? null, sec: s.sec, from: s.in ?? null, thumb: s.thumb || null })),
          beats: (man.beats || reel.beats || []).map((b) => ({ kind: b.kind, ja: b.ja, en: b.en, at: b.startSec, end: b.endSec })) };
      }).filter(Boolean).sort((a, b) => b.n - a.n);
      return send(res, 200, { slug, versions });
    }
    if (req.method === "POST" && url.pathname === "/api/versions/recut") {
      const b = await body(req);
      if (jobs.get("versions")?.status === "running") return send(res, 409, { error: "Re-cuts are being made; wait for them to finish." });
      const slugs = b.booked === true ? null : (Array.isArray(b.slugs) ? b.slugs : [b.slug]).filter(isSlug).slice(0, 200);
      if (slugs && !slugs.length) return send(res, 400, { error: "slug, slugs or booked" });
      versionsCache = null;
      return send(res, 200, jobView(startTask("versions", "versions", ["versions", "recut", ...(slugs ? ["--slug", slugs.join(",")] : ["--booked"])], () => { versionsCache = null; })));
    }
    if (req.method === "POST" && url.pathname === "/api/versions/use" || req.method === "POST" && url.pathname === "/api/versions/discard") {
      // use: a person chose this version (the page sends it from the person's press): it becomes the reel and is approved.
      const b = await body(req), act = url.pathname.endsWith("use") ? "use" : "discard";
      if (!isSlug(b.slug || "") || !Number.isInteger(b.n) || b.n < 1) return send(res, 400, { error: "slug and n" });
      versionsCache = null;
      const key = `ver-${b.slug}`;
      if (jobs.get(key)?.status === "running") return send(res, 409, { error: "That reel's version is being changed now." });
      return send(res, 200, jobView(startTask(key, "versions", ["versions", act, "--slug", b.slug, "--n", String(b.n)], () => { versionsCache = null; })));
    }
    if (req.method === "GET" && url.pathname === "/api/levels") {
      // Booked reels whose sound is off the loudness target or peaks over the limit (studio.levels; measured, kept 30 min).
      if (!levelsCache || Date.now() - levelsCache.at > 30 * 60e3 || url.searchParams.get("fresh") === "1") {
        const r = await pyResult(["levels", "check", "--booked"], null, 300_000);
        levelsCache = { at: Date.now(), data: { reels: r.reels || [], off: (r.reels || []).filter((x) => x.off) } };
      }
      return send(res, 200, { ...levelsCache.data, fixing: jobs.get("levels")?.status === "running" });
    }
    if (req.method === "POST" && url.pathname === "/api/levels/fix") {
      // Every booked reel off the level, fixed in place by gain alone: same picture, words and approval (studio.levels).
      levelsCache = null;
      return send(res, 200, jobView(startTask("levels", "levels", ["levels", "fix", "--booked"], () => { levelsCache = null; })));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
