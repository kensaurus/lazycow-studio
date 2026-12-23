/**
 * FILE: server/routes/product.mjs
 * PURPOSE: App videos (py/studio/product.py, docs/product-kit.md): an app's kit and its files, the plan, a render, a voice of your
 *          own, encoding, sending a finished video to Mushi, and earlier versions.
 * OVERVIEW: productRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
import { randomBytes } from "node:crypto";
import { createWriteStream, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

/** @param {Record<string, any>} use */
export function productRoutes(use) {
  const { DATA, PRODUCT, PV_PRESETS, dropUpload, PV_NAME, pvFormat, pvParse, pvBusy, pvTurn, pvRun, pvEncoding, pvFail, jobs, diskGuard, startRender,
    jobView, send, sendFile, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- product videos (py/studio/product.py, docs/product-kit.md): an app's release kit (screens before and
       after, recordings, changelog lines, brand) made into an App Store preview, a Play promo or a social cut. The render
       waits in the render queue like a reel and needs no AI; nothing here posts. ---------- */
    if (req.method === "GET" && url.pathname === "/api/product") {
      try {
        const [r, encoding] = await Promise.all([pvRun("kits"), pvRun("encoding-info")]);
        const now = Date.now();
        const list = [...jobs.values()].filter((j) => j.kind === "product" && (["queued", "running"].includes(j.status) || (j.ended && now - j.ended < 6 * 3600e3)));
        return send(res, 200, { presets: PV_PRESETS, kits: r.kits, jobs: list.map(jobView), encoding });
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "GET" && url.pathname === "/api/product/kit") {
      const name = url.searchParams.get("name") || "";
      if (!PV_NAME.test(name) || name.length > 40) return send(res, 400, { error: "name: a kit's name from GET /api/product." });
      try {
        const kit = await pvRun("kit", { name });
        const jobsOf = Object.fromEntries([...jobs.values()].filter((j) => j.kind === "product" && pvParse(j.slug)?.name === name).map((j) => [pvParse(j.slug).preset, jobView(j)]));
        return send(res, 200, { ...kit, jobs: jobsOf });
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "GET" && url.pathname === "/api/product/plan") {
      const name = url.searchParams.get("name") || "", preset = url.searchParams.get("preset") || "";
      if (!PV_NAME.test(name) || name.length > 40 || !pvFormat(preset)) return send(res, 400, { error: `name and preset (${Object.keys(PV_PRESETS).join(", ")}).` });
      // fps: the render's frame rate when its encoding changes it (Python keeps only one of the encoding's choices).
      // film: other settings to look at (JSON, as POST /api/product/render takes them); nothing is saved.
      const fps = Number(url.searchParams.get("fps")) || undefined;
      let film;
      try { film = url.searchParams.get("film") ? JSON.parse(url.searchParams.get("film")) : undefined; }
      catch { return send(res, 400, { error: "film: the settings as JSON.", code: "bad_input" }); }
      try { return send(res, 200, await pvRun("plan", { name, preset, ...(fps ? { fps } : {}), ...(film ? { film } : {}) })); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/product/kits") {
      const b = await body(req);
      const input = {};
      if (typeof b.kitUrl === "string" && b.kitUrl.trim()) {
        const u = b.kitUrl.trim();
        if (u.length > 4000 || !/^(https:\/\/|file:)/i.test(u)) return send(res, 400, { error: "kitUrl: the release kit's https:// link (or a file: link to a kit on this computer).", code: "bad_input" });
        input.kitUrl = u;
      } else if (typeof b.kitPath === "string" && b.kitPath.trim()) {
        if (b.kitPath.length > 1000) return send(res, 400, { error: "kitPath: a folder on this computer.", code: "bad_input" });
        input.kitPath = b.kitPath.trim();
      } else if (Array.isArray(b.files) && b.files.length) {
        // Screenshots and screen recordings already on this computer (the page sends their bytes to /api/product/files).
        if (b.files.length > 24 || b.files.some((f) => typeof f !== "string" || !f.trim() || f.length > 1000)) return send(res, 400, { error: "files: up to 24 paths of pictures or recordings on this computer.", code: "bad_input" });
        input.files = b.files;
        for (const k of ["app", "tagline"]) if (typeof b[k] === "string") input[k] = b[k].slice(0, 200);
        if (b.storyOnly === true) input.storyOnly = true;
      } else return send(res, 400, { error: "kitUrl: the app's App Store or Google Play link, or a release kit's https:// link (or files: screenshots and recordings on this computer, or kitPath: a kit folder).", code: "bad_input" });
      if (b.name !== undefined && b.name !== null && b.name !== "") {
        if (typeof b.name !== "string" || !PV_NAME.test(b.name) || b.name.length > 40) return send(res, 400, { error: "name: lowercase letters, digits and single dashes (at most 40).", code: "bad_input" });
        input.name = b.name;
      }
      // A kit being rendered is never replaced under its render (looked up when this step's turn comes).
      try { return send(res, 200, await pvTurn(() => pvRun(input.files ? "add" : "fetch", { ...input, busy: pvBusy() }))); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/product/files") {
      // One dropped screenshot or recording, its bytes as the body, into a new kit (app=) or one there is (name=).
      const q = url.searchParams, name = q.get("name") || "", MAX = 250 * 1024 * 1024;
      if (name && (!PV_NAME.test(name) || name.length > 40)) return send(res, 400, { error: "name: a kit's name from GET /api/product.", code: "bad_input" });
      if (Number(req.headers["content-length"] || 0) > MAX) return send(res, 413, { error: "That file is over 250 MB. Trim the recording first: 30 seconds is plenty.", code: "too_big" });
      const inbox = join(DATA, "product-inbox"), file = join(inbox, randomBytes(8).toString("hex"));
      mkdirSync(inbox, { recursive: true });
      const out = createWriteStream(file);
      let answer;
      try {
        let got = 0;
        await pipeline(req, async function* (chunks) {
          for await (const c of chunks) { got += c.length; if (got > MAX) throw Object.assign(new Error("That file is over 250 MB."), { status: 413 }); yield c; }
        }, out);  // closes the file also when the page goes away half way
        answer = [200, await pvTurn(() => pvRun("add", { files: [file], labels: [(q.get("file") || "screen").slice(0, 120)], ...(q.get("storyOnly") === "1" ? { storyOnly: true } : {}), app: (q.get("app") || "").slice(0, 200), ...(name ? { name } : {}), busy: pvBusy() }))];
      } catch (e) { answer = [e.status || 500, { error: e.message, code: e.code || "error" }]; }
      await dropUpload(out, file);
      return send(res, ...answer);
    }
    if (req.method === "POST" && url.pathname === "/api/product/kit") {
      // What the video says and shows: the app's name and line, the button's words, a line per picture, pictures left out.
      const b = await body(req);
      if (typeof b.name !== "string" || !PV_NAME.test(b.name) || b.name.length > 40) return send(res, 400, { error: "name: a kit's name from GET /api/product.", code: "bad_input" });
      const input = { name: b.name };
      for (const k of ["app", "tagline", "cta"]) if (typeof b[k] === "string") input[k] = b[k].slice(0, 200);
      if (b.captions && typeof b.captions === "object" && !Array.isArray(b.captions)) input.captions = Object.fromEntries(Object.entries(b.captions).slice(0, 40).map(([k, v]) => [k, String(v ?? "").slice(0, 300)]));
      if (Array.isArray(b.remove)) input.remove = b.remove.slice(0, 40).map(String);
      if (b.film !== undefined) input.film = b.film;
      // The app's own films, scene by scene (py/studio/film_story.py checks them), and pictures only they show.
      if (b.stories !== undefined) input.stories = b.stories;
      if (b.storyOnly !== undefined) input.storyOnly = b.storyOnly;
      try { return send(res, 200, await pvTurn(() => pvRun("edit", { ...input, busy: pvBusy() }))); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/product/render") {
      const b = await body(req);
      if (typeof b.name !== "string" || !PV_NAME.test(b.name) || b.name.length > 40) return send(res, 400, { error: "name: a kit's name from GET /api/product.", code: "bad_input" });
      if (typeof b.preset !== "string" || !pvFormat(b.preset)) return send(res, 400, { error: `preset: one of ${Object.keys(PV_PRESETS).join(", ")}.`, code: "bad_input" });
      const enc = pvEncoding(b.encoding);
      if (!enc.ok) return send(res, 400, { error: enc.error, code: "bad_input" });
      try {
        // First: the encoding against the preset and its store (a rule the store requires refuses the render here, each
        // error with its field), and the timeline at its frame rate. Python keeps the encoding for the queued render.
        const id = `pv-${b.name}--${b.preset}`;
        const { ready, job } = await pvTurn(async () => {
          // film: another take, the length, the look, music, effects and voice (kept with the app, checked by Python).
          if (b.film) await pvRun("edit", { name: b.name, film: b.film, busy: pvBusy() });
          const ok = await pvRun("prepare", { name: b.name, preset: b.preset, ...(enc.value ? { encoding: enc.value } : {}) });
          diskGuard();
          return { ready: ok, job: startRender(id, "product") };
        });
        return send(res, 200, { id, job: jobView(job), plan: ready.plan, encoding: { settings: ready.settings, warnings: ready.warnings, sources: ready.sources } });
      } catch (e) { return pvFail(res, e); }
    }
    if (req.method === "POST" && url.pathname === "/api/product/voice") {
      // The person's own voice for one line: the recording's bytes as the body. An empty body removes it.
      const q = url.searchParams, name = q.get("name") || "", line = (q.get("line") || "").trim(), MAX = 20 * 1024 * 1024;
      if (!PV_NAME.test(name) || name.length > 40) return send(res, 400, { error: "name: a kit's name from GET /api/product.", code: "bad_input" });
      if (!line || line.length > 400) return send(res, 400, { error: "line: the words this recording says, as voiceLines in the plan lists them.", code: "bad_input" });
      const inbox = join(DATA, "product-inbox"), file = join(inbox, randomBytes(8).toString("hex"));
      mkdirSync(inbox, { recursive: true });
      const out = createWriteStream(file);
      let answer;
      try {
        let got = 0;
        await pipeline(req, async function* (chunks) {
          for await (const c of chunks) { got += c.length; if (got > MAX) throw Object.assign(new Error("That recording is over 20 MB. One line is a few seconds."), { status: 413 }); yield c; }
        }, out);
        answer = [200, await pvTurn(() => pvRun("voice", { name, line, ...(got ? { file } : {}) }))];
      } catch (e) { answer = [e.status || 500, { error: e.message, code: e.code || "error" }]; }
      await dropUpload(out, file);
      return send(res, ...answer);
    }
    // An app's Mushi project: connect with the code Mushi gives, send a finished video, send by itself or not, forget.
    if (req.method === "POST" && url.pathname === "/api/product/mushi") {
      const b = await body(req);
      if (typeof b.name !== "string" || !PV_NAME.test(b.name) || b.name.length > 40) return send(res, 400, { error: "name: a kit's name from GET /api/product.", code: "bad_input" });
      if (!["connect", "send", "auto", "forget", "voices", "picks"].includes(b.do)) return send(res, 400, { error: "do: one of connect, send, auto, forget, voices, picks.", code: "bad_input" });
      const input = { name: b.name, do: b.do, ...(typeof b.code === "string" ? { code: b.code } : {}), ...(typeof b.auto === "boolean" ? { auto: b.auto } : {}), ...(typeof b.preset === "string" ? { preset: b.preset } : {}), ...(typeof b.version === "string" ? { version: b.version } : {}), ...(typeof b.explainer === "string" ? { explainer: b.explainer } : {}) };
      try { return send(res, 200, await (["send", "voices"].includes(b.do) ? pvRun("mushi", input) : pvTurn(() => pvRun("mushi", input)))); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    // All apps at once: a sign-in a person approves in Mushi (py/studio/mushi_signin.py). It answers no key and no token.
    if (req.method === "POST" && url.pathname === "/api/product/mushi/signin") {
      const b = await body(req);
      if (!["start", "check", "choose", "stop"].includes(b.do)) return send(res, 400, { error: "do: one of start, check, choose, stop.", code: "bad_input" });
      if (b.apps !== undefined && (typeof b.apps !== "object" || b.apps === null || Array.isArray(b.apps) || Object.keys(b.apps).length > 200)) return send(res, 400, { error: 'apps: {"an app\'s name": "a Mushi project\'s id"}.', code: "bad_input" });
      const input = { do: b.do, ...(typeof b.api === "string" ? { api: b.api.slice(0, 300) } : {}), ...(b.apps ? { apps: b.apps } : {}) };
      try { return send(res, 200, await pvTurn(() => pvRun("mushi-signin", input))); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/product/version/delete") {
      const b = await body(req);
      if (typeof b.name !== "string" || !PV_NAME.test(b.name) || b.name.length > 40 || typeof b.version !== "string") return send(res, 400, { error: "name and version (from the kit's versions).", code: "bad_input" });
      try { return send(res, 200, await pvTurn(() => pvRun("drop-version", { name: b.name, version: b.version }))); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/product/encoding/check") {
      const b = await body(req);
      if (typeof b.preset !== "string" || !pvFormat(b.preset)) return send(res, 400, { error: `preset: one of ${Object.keys(PV_PRESETS).join(", ")}.`, code: "bad_input" });
      if (b.name !== undefined && b.name !== null && (typeof b.name !== "string" || !PV_NAME.test(b.name) || b.name.length > 40)) return send(res, 400, { error: "name: a kit's name from GET /api/product.", code: "bad_input" });
      const enc = pvEncoding(b.encoding);
      if (!enc.ok) return send(res, 400, { error: enc.error, code: "bad_input" });
      try { return send(res, 200, await pvRun("encoding", { preset: b.preset, ...(b.name ? { name: b.name } : {}), ...(enc.value ? { encoding: enc.value } : {}) })); }
      catch (e) { return pvFail(res, e); }
    }
    if (req.method === "POST" && url.pathname === "/api/product/encoding/defaults") {
      const b = await body(req);
      if (typeof b.preset !== "string" || !pvFormat(b.preset)) return send(res, 400, { error: `preset: one of ${Object.keys(PV_PRESETS).join(", ")}.`, code: "bad_input" });
      const enc = pvEncoding(b.encoding);
      if (!enc.ok) return send(res, 400, { error: enc.error, code: "bad_input" });
      // This project's default for the preset (encoding: null clears it); refused when a rule the store requires breaks.
      try { return send(res, 200, await pvRun("encoding-save", { preset: b.preset, encoding: enc.value ?? null })); }
      catch (e) { return pvFail(res, e); }
    }
    if (req.method === "GET" && url.pathname === "/api/product/file") {
      const name = url.searchParams.get("name") || "", kind = url.searchParams.get("kind") || "";
      if (!PV_NAME.test(name) || name.length > 40) return send(res, 400, "name", "text/plain");
      if (kind === "video") {
        const preset = url.searchParams.get("preset") || "";
        if (!pvFormat(preset)) return send(res, 400, "preset", "text/plain");
        if (url.searchParams.get("download") === "1") res.setHeader("content-disposition", `attachment; filename="${name}-${preset}.mp4"`);
        return sendFile(req, res, join(PRODUCT, name, "renders", `${preset}.mp4`));
      }
      if (kind === "version") {
        const v = url.searchParams.get("version") || "";
        if (!/^[a-z0-9-]{1,64}~\d{14}$/.test(v)) return send(res, 400, "version", "text/plain");
        if (url.searchParams.get("download") === "1") res.setHeader("content-disposition", `attachment; filename="${name}-${v.replace("~", "-")}.mp4"`);
        return sendFile(req, res, join(PRODUCT, name, "versions", `${v}.mp4`));
      }
      if (kind === "voice") {
        const id = url.searchParams.get("file") || "";
        if (!/^[0-9a-f]{12}$/.test(id)) return send(res, 400, "file", "text/plain");
        return sendFile(req, res, join(PRODUCT, name, "voice", `own-${id}.wav`));
      }
      // A kit's own files, by the names py/studio/product.py gives them (never a name from the kit).
      const f = url.searchParams.get("file") || "";
      if (kind !== "file" || !/^(s-[a-z0-9-]{1,40}-(before|after)(\.thumb\.jpg|\.png)|r-[a-z0-9-]{1,40}(\.thumb\.jpg|\.mp4)|logo\.png)$/.test(f)) return send(res, 400, "kind and file", "text/plain");
      return sendFile(req, res, join(PRODUCT, name, "files", f));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
