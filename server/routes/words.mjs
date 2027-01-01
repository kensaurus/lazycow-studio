/**
 * FILE: server/routes/words.mjs
 * PURPOSE: Words and themes: the approved words and new ones for a reel, signs of machine-written copy, the themes, ready-made
 *          stories, story boxes and genre presets, and whose reels these are (the brand).
 * OVERVIEW: wordsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sharedRead } from "../shared-reads.mjs";
import { SLUG_RX } from "../trust.mjs";

/** @param {Record<string, any>} use */
export function wordsRoutes(use) {
  const { ROOT, words, replayPy, ask, askWorker, send, body, brandNameFree } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/words") {
      // Every project is read for it (1.3 to 7 s): one answer is good for a minute, and any write or finished job forgets it.
      // ?write=1: also the approved sentences, the house rules and the lines there are, for an assistant that writes lines itself
      try { return send(res, 200, { ...(await sharedRead("words", () => words("report"), Date.now, 60_000)), ...(url.searchParams.get("write") === "1" ? { write: await words("material") } : {}) }); } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/words") {
      // {action: "add", kind, ja, en} · {action: "status", ja, status: approved|retired} · {action: "suggest", n?, topic?} ·
      // {action: "propose", lines: [{kind, ja, en, from}], by?}: lines an assistant wrote, checked and saved as suggested
      const b = await body(req);
      const action = String(b.action || "");
      if (!["add", "status", "suggest", "propose"].includes(action)) return send(res, 400, { error: "action: add, status, suggest or propose" });
      const text = (v, n) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").slice(0, n);
      const input = action === "add" ? { kind: b.kind === "hook" ? "hook" : "line", ja: text(b.ja, 80), en: text(b.en, 200), status: b.status === "suggested" ? "suggested" : "approved" }
        : action === "status" ? { ja: text(b.ja, 80), status: ["approved", "retired", "suggested"].includes(b.status) ? b.status : "approved" }
        : action === "propose" ? { by: text(b.by, 40), lines: (Array.isArray(b.lines) ? b.lines : []).slice(0, 20).map((l) => ({ kind: l?.kind === "hook" ? "hook" : "line", ja: text(l?.ja, 80), en: text(l?.en, 200), from: text(l?.from, 200) })) }
        : { n: Math.max(2, Math.min(12, Number(b.n) || 8)), topic: text(b.topic, 60) };
      try { return send(res, 200, await words(action, input, action === "suggest" ? 120_000 : 30_000)); } catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/words/reword") {
      // New approved words for one reel (same shots). Saved without rendering; Save & render sends it back to review.
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "slug" });
      try { return send(res, 200, await words("reword", { slug: b.slug, preview: b.preview === true, seed: Number.isInteger(b.seed) ? b.seed : undefined })); }
      catch (e) { return send(res, e.status || 500, { error: e.message }); }
    }
    /* Signs that copy reads as machine-written (py/studio/tells.py, BL-244): check any text, and this project's choice of
       how strict to be. Nothing here changes a reel. */
    if (req.method === "POST" && url.pathname === "/api/words/check") {
      const b = await body(req);
      const texts = (Array.isArray(b.texts) ? b.texts : typeof b.text === "string" ? [b.text] : []).filter((t) => typeof t === "string");
      if (!texts.length || texts.length > 50) return send(res, 400, { error: "texts: a list of 1 to 50 strings (or text: one string)", code: "bad_input" });
      try { return send(res, 200, await words("check", { texts: texts.map((t) => t.slice(0, 2000)) })); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
    }
    /* After a change to the words-and-picture rule: which judged lines it answers differently now (py/studio/replay.py).
       Read-only: only a person at the terminal accepts the new answers or judges a line. */
    if (req.method === "GET" && url.pathname === "/api/words/replay") {
      try { return send(res, 200, await replayPy()); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "replay" }); }
    }
    if (url.pathname === "/api/words/tells" && (req.method === "GET" || req.method === "POST")) {
      if (req.method === "GET") {
        try { return send(res, 200, await words("tells")); } catch (e) { return send(res, e.status || 500, { error: e.message }); }
      }
      const b = await body(req);
      const input = {};
      if (b.level !== undefined) input.level = String(b.level);
      if (b.off !== undefined) { if (!Array.isArray(b.off)) return send(res, 400, { error: "off: a list of pattern ids", code: "bad_input" }); input.off = b.off.map(String).slice(0, 100); }
      if (b.extra !== undefined) { if (!Array.isArray(b.extra)) return send(res, 400, { error: "extra: a list of {phrase, why}", code: "bad_input" }); input.extra = b.extra.slice(0, 100); }
      try { return send(res, 200, await words("tells-save", input)); } catch (e) { return send(res, e.status || 500, { error: e.message, code: "bad_input" }); }
    }
    if (req.method === "GET" && url.pathname === "/api/themes") {
      return send(res, 200, await ask({ cmd: "themes" }));
    }
    /* Ready-made stories for a first reel (BL-130, shared/starter-stories.json): Make reels offers them when the project
       has no themes; one press saves one as the project's own theme (POST /api/themes). */
    if (req.method === "GET" && url.pathname === "/api/themes/stories") {
      try { return send(res, 200, { stories: JSON.parse(readFileSync(join(ROOT, "shared", "starter-stories.json"), "utf8")).stories || [] }); }
      catch { return send(res, 200, { stories: [] }); }
    }
    /* Story boxes: a small file with stories to film, from anybody (py/studio/storybox.py, docs/story-boxes.md). GET gives
       the boxes that come with the studio, as the files they are; POST says what is in a box, and with `picks` adds those
       stories as this project's own themes; save writes a box from this project's themes. Nothing is made or posted. */
    if (req.method === "GET" && url.pathname === "/api/themes/box") {
      const dir = join(ROOT, "shared", "story-boxes"), boxes = [];
      let files = /** @type {string[]} */ ([]);
      try { files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort(); } catch { /* none came with this copy */ }
      for (const f of files) {
        try { const text = readFileSync(join(dir, f), "utf8"), b = JSON.parse(text); boxes.push({ id: f.slice(0, -5), name: b.name, season: b.season, stories: b.stories.length, text }); } catch { /* one damaged file */ }
      }
      return send(res, 200, { boxes });
    }
    if (req.method === "POST" && (url.pathname === "/api/themes/box" || url.pathname === "/api/themes/box/save")) {
      const b = await body(req), lang = b.lang === "ja" ? "ja" : "en";
      const r = await ask(url.pathname === "/api/themes/box/save" ? { cmd: "box_save", keys: Array.isArray(b.keys) ? b.keys.map(String) : [], name: String(b.name || ""), place: String(b.place || ""), season: String(b.season || "") }
        : b.picks === undefined ? { cmd: "box_look", text: b.text, lang } : { cmd: "box_add", text: b.text, picks: b.picks, lang });
      return r.refused ? send(res, 400, { ...r.refused, error: r.refused.says }) : send(res, 200, r);
    }
    /* Genre presets any project can use (BL-195, shared/genre-presets.json): a common myth, before you come, which one?,
       just the sound (no music), one take, the owner's note. apply saves one as the project's own theme with what the genre sets on each
       reel (py/studio/genres.py); GET /api/themes then names its genre. */
    if (req.method === "GET" && url.pathname === "/api/themes/presets") {
      try { return send(res, 200, { presets: JSON.parse(readFileSync(join(ROOT, "shared", "genre-presets.json"), "utf8")).presets || [] }); }
      catch { return send(res, 200, { presets: [] }); }
    }
    if (req.method === "POST" && url.pathname === "/api/themes/presets/apply") {
      const b = await body(req);
      if (!/^[a-z][a-z0-9-]{0,23}$/.test(String(b.id || ""))) return send(res, 400, { error: "id: a preset's id (GET /api/themes/presets)" });
      if (b.key !== undefined && b.key !== null && b.key !== "" && !/^[a-z][a-z0-9-]{0,23}$/.test(String(b.key))) return send(res, 400, { error: "key: lowercase letters, numbers and dashes, starting with a letter" });
      try { return send(res, 200, await ask({ cmd: "genre_apply", id: b.id, key: b.key || null, lang: b.lang === "ja" ? "ja" : "en" })); }
      catch (e) { return send(res, 400, { error: e.message }); }
    }
    /* How many different clips each theme's next reel would find (BL-145, studio.assemble theme_fit): Make reels greys
       its button below `need` and says why, instead of failing after the press. */
    if (req.method === "GET" && url.pathname === "/api/themes/fit") {
      const list = url.searchParams.get("themes");
      const keys = list == null ? null : list.split(",").map((k) => k.trim()).filter((k) => /^[a-z][a-z0-9-]{0,23}$/.test(k)).slice(0, 60);
      return send(res, 200, await askWorker({ cmd: "fit", themes: keys, faces: url.searchParams.get("faces") === "1" }));  // the picker: it only reads, and takes seconds to minutes (BL-191)
    }
    /* A project's own themes (the theme editor): a headline, lines and what to film. A person types the words, so
       they are approved by being saved; the project's guard checks them. Built-in themes cannot be changed here. */
    if (req.method === "POST" && url.pathname === "/api/themes") {
      const b = await body(req);
      return send(res, 200, await ask({ cmd: "theme_save", key: String(b.key || ""), theme: b.theme && typeof b.theme === "object" ? b.theme : {} }));
    }
    if (req.method === "POST" && url.pathname === "/api/themes/delete") {
      const b = await body(req);
      return send(res, 200, await ask({ cmd: "theme_delete", key: String(b.key || "") }));
    }
    /* Whose reels these are: name, link, hashtags, home place and copy rules (py/studio/brand.py). */
    if (req.method === "GET" && url.pathname === "/api/brand") {
      return send(res, 200, await ask({ cmd: "brand" }));
    }
    if (req.method === "POST" && url.pathname === "/api/brand") {
      const b = await body(req);
      try { brandNameFree(b.name); } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code }); }
      return send(res, 200, await ask({ cmd: "brand_save", brand: b }));
    }
    /* "Made with Lazycow" under the posts of the next videos: this project's choice, off until turned on (py/studio/credit.py). */
    if (req.method === "GET" && url.pathname === "/api/credit") {
      return send(res, 200, await ask({ cmd: "credit" }));
    }
    if (req.method === "POST" && url.pathname === "/api/credit") {
      const b = await body(req);
      if (typeof b.on !== "boolean") return send(res, 400, { error: "on: true or false", code: "bad_input" });
      return send(res, 200, await ask({ cmd: "credit", set: { on: b.on } }));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
