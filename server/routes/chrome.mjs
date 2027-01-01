/**
 * FILE: server/routes/chrome.mjs
 * PURPOSE: The Chrome helper's routes (server/helper.mjs, docs/helper.md): connect, the link key, sign-in windows, post and schedule
 *          on the networks' own pages, plan a week, read numbers, the 15-minute file link and a reel's network files.
 * OVERVIEW: chromeRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: Every route that posts or books refuses a reel that is not approved.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { asksFirst, mayRead, postSlots } from "../autoplan.mjs";
import { NO_PROGRAMS, ownDir, STORE } from "../own.mjs";
import { PERF_NETWORKS, SCHEDULERS, autoReconnect, beginConnect, browserState, cancelConnect, closeHelper, headlineOf, helperStatus, openSignin, planWeek, postFor, prepare as helperPrepare, setExtensionToken, theirTime } from "../helper.mjs";
import { NET_RX, SLUG_RX, approvalRefusal } from "../trust.mjs";
import { writePrivate } from "./settings.mjs";

/** @param {Record<string, any>} use */
export function chromeRoutes(use) {
  const { ROOT, PORT, PKG, HOME_DIR, AUDIENCE_TZ, RENDERS, channelsView, chromeRefusal, perf, ask, seenBook, diskGuard, helperScheduleCheck, lighterCopy,
    startHelperSchedule, startPerfBrowser, jobView, manifests, manifestOf, reviewRows, send, allowed, body, shareLink } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- the browser helper: a Chrome window the studio drives (server/helper.mjs) ---------- */
    if (req.method === "GET" && url.pathname === "/api/helper") {
      return send(res, 200, await helperStatus(HOME_DIR));
    }
    if (req.method === "POST" && url.pathname === "/api/helper/signin") {
      // Opens the sign-in page of each network (or of every one not signed in) in the helper window.
      const b = await body(req);
      const nets = Array.isArray(b.networks) ? b.networks.filter((n) => NET_RX.test(n)) : [];
      try {
        const r = await openSignin({ home: HOME_DIR, networks: nets });
        return send(res, 200, { ok: true, ...r });
      } catch (e) {
        return send(res, e.status || 500, { error: String(e.message || e).split(/\r?\n/)[0] });
      }
    }
    /* Connect the helper to your own Chrome (docs/helper.md): answers at once with browser state; while it waits for the
       "Allow & select" click, browser.pending says so (poll GET /api/helper). {cancel: true} stops waiting. */
    if (req.method === "POST" && url.pathname === "/api/helper/connect") {
      const b = await body(req);
      try {
        return send(res, 200, { ok: true, browser: b.cancel === true ? cancelConnect() : await beginConnect({ reopen: true }) });
      } catch (e) {
        return send(res, e.status || 500, { error: String(e.message || e).split(/\r?\n/)[0] });
      }
    }
    /* The Chrome link key (PLAYWRIGHT_MCP_EXTENSION_TOKEN from the extension's Welcome page): saved to .env, used at
       once, never sent back. With it the studio links to Chrome by itself after a restart or a dropped link. */
    if (req.method === "POST" && url.pathname === "/api/helper/token") {
      const b = await body(req);
      const raw = b.remove === true ? "" : String(b.token || "").trim().replace(/^PLAYWRIGHT_MCP_EXTENSION_TOKEN\s*=\s*/, "").replace(/^["']|["']$/g, "");
      if (b.remove !== true && !/^[A-Za-z0-9_\-.=+/]{16,512}$/.test(raw)) return send(res, 400, { error: "That does not look like the key: copy the whole PLAYWRIGHT_MCP_EXTENSION_TOKEN=… line from the Welcome window." });
      const file = join(ownDir(ROOT), ".env");
      const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/).filter((l) => !/^PLAYWRIGHT_MCP_EXTENSION_TOKEN=/.test(l)) : [];
      while (lines.length && lines[lines.length - 1] === "") lines.pop();
      if (raw) lines.push(`PLAYWRIGHT_MCP_EXTENSION_TOKEN=${raw}`);
      writePrivate(file, lines.join("\n") + "\n");
      setExtensionToken(raw);
      if (raw) autoReconnect(0);
      // Unlink now (30 Nov 2026): the key is forgotten and the helper lets go of your Chrome at once (its own tabs close).
      if (b.remove === true && b.close === true) await closeHelper().catch((e) => console.error(`[helper] unlink: ${e.message || e}`));
      return send(res, 200, { ok: true, browser: browserState() });
    }
    /* What the helper did in your Chrome lately (jobs.jsonl, the helper's own jobs): the last ten, newest first. */
    if (req.method === "GET" && url.pathname === "/api/helper/recent") {
      let rows = [];
      try {
        rows = readFileSync(join(RENDERS, "jobs.jsonl"), "utf8").split(/\r?\n/).filter(Boolean).slice(-4000)
          .map((l) => { try { return JSON.parse(l); } catch { return null; } })
          .filter((r) => r && (r.kind === "helper" || /^helper-/.test(r.slug || ""))).slice(-10).reverse()
          .map((r) => ({ what: r.slug, status: r.status, ended: r.ended, last: String(r.last || "").slice(0, 240) }));
      } catch { /* no jobs yet */ }
      return send(res, 200, { rows });
    }
    if (req.method === "POST" && url.pathname === "/api/helper/install") {
      if (STORE) return send(res, 409, { error: NO_PROGRAMS });
      // One click: the helper's one library, installed into this studio folder (no browser download; it uses Chrome).
      // The exact version package.json pins (it must match chrome-bridge.mjs), never "latest 1.x".
      const pw = /^\d+\.\d+\.\d+$/.test(PKG.dependencies?.["playwright-core"] || "") ? PKG.dependencies["playwright-core"] : "1.64.1";
      const r = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["install", `playwright-core@${pw}`, "--save-exact", "--no-audit", "--no-fund"], { cwd: ROOT, encoding: "utf8", shell: process.platform === "win32", timeout: 300000, windowsHide: true });
      if (r.status !== 0) return send(res, 500, { error: "The helper could not be installed. Check the internet connection and try again.", detail: (r.stderr || "").slice(-400) });
      return send(res, 200, { ok: true, ...(await helperStatus()) });
    }
    if (req.method === "POST" && url.pathname === "/api/helper/post") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "") || !NET_RX.test(b.network || "")) return send(res, 400, { error: "Pick a reel and a network first." });
      // Only approved reels are handed to a network, even when a person presses Post there.
      const unapproved = approvalRefusal((await reviewRows()), b.slug);
      if (unapproved) return send(res, 409, { error: unapproved });
      const noChrome = chromeRefusal(b.network);
      if (noChrome) return send(res, 409, { error: noChrome });
      const m = manifestOf(b.slug);
      if (!m) return send(res, 404, { error: "That reel has no files yet: open it and press Prepare files." });
      const net = b.network, own = net === "youtube" ? "youtube-shorts" : net;
      // A network without its own cut borrows the closest one, with the link tagged for this network.
      const BORROW = { bluesky: ["x", "threads"], gbp: ["facebook", "threads"], "line-voom": ["tiktok", "facebook"], "line-oa": ["facebook", "threads"], pinterest: ["tiktok", "threads"] };
      const ch = [own, ...(BORROW[net] || [])].map((n) => m.channels?.find((c) => c.name === n && c.videos?.length)).find(Boolean);
      if (!ch) return send(res, 404, { error: `This reel has no file for ${net} yet: open it and press Prepare files.` });
      const path = join(ch.dir, ch.videos[0].file);
      if (!allowed(path) || !existsSync(path)) return send(res, 404, { error: "The video file is missing; press Prepare files again." });
      const text = String(ch.post || "").replace(/utm_source=[a-z-]+/g, `utm_source=${net}`);
      const spec = channelsView().channels.find((c) => c.id === own);
      try {
        return send(res, 200, await helperPrepare({ home: HOME_DIR, network: net, url: spec?.upload || "", file: path, text, name: spec?.name || net, account: spec?.account || "" }));
      } catch (err) {
        console.error(`[helper] ${net}: ${err.stack || err}`);
        return send(res, err.status || 500, { error: err.status ? err.message : `The helper could not finish on ${spec?.name || net}: ${String(err.message || err).split(/\r?\n/)[0]}. The page stays open; finish it there.` });
      }
    }
    /* The helper schedules end to end on X, TikTok, Google Maps and LINE (approved reels only): {slug, network, at, id?, rehearse?}.
       Answers the queued job at once (409 with a plain reason when refused); progress comes over /api/events. */
    if (req.method === "POST" && url.pathname === "/api/helper/schedule") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "") || !NET_RX.test(b.network || "")) return send(res, 400, { error: "Pick a reel and a network first." });
      if (b.id !== undefined && !Number.isInteger(b.id)) return send(res, 400, { error: "id: a planned post's number" });
      const slug = b.slug.replace(/^story-/, ""), at = theirTime(String(b.at || ""), AUDIENCE_TZ);
      const c = await helperScheduleCheck(slug, b.network, at, { postId: b.id });
      if (c.why) return send(res, 409, { error: c.why });
      return send(res, 200, jobView(startHelperSchedule({ slug, network: b.network, at, postId: b.id, rehearse: b.rehearse === true })));
    }
    /* Numbers from the networks' own pages, read in your Chrome (read only): {networks?}. Answers the queued job
       ("helper-perf"); its result is {stored, left, summary}. The same job again while it runs is that job. */
    if (req.method === "POST" && url.pathname === "/api/perf/collect-browser") {
      const b = await body(req);
      const asked = Array.isArray(b.networks) ? b.networks.filter((n) => typeof n === "string") : [];
      const nets = asked.filter((n) => PERF_NETWORKS.includes(n));
      if (asked.length && !nets.length) return send(res, 400, { error: `networks: some of ${PERF_NETWORKS.join(", ")}`, code: "bad_input" });
      const may = mayRead(channelsView().channels), off = nets.filter((n) => !may.includes(n));
      if (off.length || !may.length) return send(res, 409, { error: `Reading view counts in your Chrome is off${off.length ? ` for ${off.join(", ")}` : ""}. Turn it on for a network in Settings › Accounts, or type the numbers in.`, code: "reading_off" });
      return send(res, 200, jobView(startPerfBrowser({ networks: nets })));
    }
    /* Plan a week: approved reels spread one per network per day (its channels.json hour, 19:00 by default, every 4th at
       another listed hour as a test; a network with weekday slots on those days).
       {slugs?, networks?, start? (YYYY-MM-DD), days? (1-14), confirm?}: a dry run unless confirm is true. */
    if (req.method === "POST" && url.pathname === "/api/helper/schedule-week") {
      const b = await body(req);
      const nets = Array.isArray(b.networks) && b.networks.length ? b.networks.filter((n) => SCHEDULERS.includes(n)) : SCHEDULERS;
      if (!nets.length) return send(res, 400, { error: `networks: some of ${SCHEDULERS.join(", ")}` });
      if (b.start !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(b.start)) return send(res, 400, { error: "start: YYYY-MM-DD" });
      const days = Number.isInteger(b.days) ? Math.min(14, Math.max(1, b.days)) : 7;
      const rows = (await reviewRows()), posts = await ask({ cmd: "posts" });
      const approved = new Set(rows.filter((r) => r.status === "approved").map((r) => r.slug.replace(/^story-/, "")));
      const asked = Array.isArray(b.slugs) && b.slugs.length ? [...new Set(b.slugs.map((s) => String(s).replace(/^story-/, "")))] : null;
      const reels = manifests().filter((m) => approved.has(m.slug) && (!asked || asked.includes(m.slug)))
        .map((m) => ({ slug: m.slug, headline: headlineOf(m, m.channels?.[0]), networks: nets.filter((n) => postFor(m, n)) }));
      const notApproved = asked ? asked.filter((s) => !approved.has(s)) : [];
      const tz = AUDIENCE_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;
      const band = (await perf("times", {}).catch(() => null))?.best?.hour || "";  // BL-250, as the daily plan
      // Reels the person names are booked as asked; without names, one that repeats what the network showed stays out.
      const seen = asked ? null : await seenBook();
      const after = asked ? {} : asksFirst(await ask({ cmd: "plan_inputs", slugs: reels.map((x) => x.slug) }).catch(() => ({})));  // answers after their questions
      const r = planWeek({ reels, networks: nets, posts, start: b.start, days, timeZone: tz, slots: postSlots(channelsView(), tz, band), seen, after });
      if (b.confirm !== true) return send(res, 200, { dryRun: true, ...r, notApproved });
      const batch = { signin: new Set() };
      for (const p of r.plan) {
        const c = await helperScheduleCheck(p.slug, p.network, p.at, { known: { rows, posts } });
        if (c.why) { p.refused = c.why; continue; }
        p.job = jobView(startHelperSchedule({ slug: p.slug, network: p.network, at: p.at, batch }));
      }
      return send(res, 200, { dryRun: false, ...r, notApproved });
    }
    if (req.method === "POST" && url.pathname === "/api/share") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "") || !NET_RX.test(b.channel || "")) return send(res, 400, { error: "slug and channel" });
      const m = manifestOf(b.slug);
      const ch = m?.channels?.find((c) => c.name === b.channel);
      const v = ch?.videos?.[Number.isInteger(b.index) ? b.index : 0];
      if (!v) return send(res, 404, { error: "no file for that network yet: Prepare files first" });
      const path = join(ch.dir, v.file);
      if (!allowed(path) || !existsSync(path)) return send(res, 404, { error: "file missing" });
      // fit: a size cap in MB (an upload tool's limit). Over it, a lighter copy at the same size and frame
      // rate is made once (H.264 at a lower bitrate) and shared instead; the original is untouched.
      let file = path, name = v.file, mb = v.mb;
      const fit = Number(b.fit) || 0;
      if (fit > 0 && statSync(path).size > fit * 1e6) {
        const lite = join(RENDERS, "share-cache", `${b.slug}_${b.channel}_${name.replace(/\.mp4$/i, "")}_fit${fit}.mp4`);
        if (!existsSync(lite) || statSync(lite).mtimeMs < statSync(path).mtimeMs) {
          const kbps = Math.max(1500, Math.floor((fit * 0.9 * 8e3) / Math.max(1, v.sec || 30)) - 160);
          // Async: a spawnSync here froze every other request (and the live progress stream) for up to 10 minutes.
          try { await lighterCopy(path, lite, kbps); } catch (e) { return send(res, 500, { error: String(e.message || e) }); }
        }
        file = lite; name = name.replace(/\.mp4$/i, "_web.mp4"); mb = Math.round(statSync(lite).size / 1e5) / 10;
      }
      const token = shareLink(file);
      return send(res, 200, { url: `http://127.0.0.1:${PORT}/share/${token}/${encodeURIComponent(name)}`, name, type: "video/mp4", mb, until: Date.now() + 15 * 60e3 });
    }
    if (req.method === "POST" && url.pathname === "/api/package") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "") || !Array.isArray(b.channels) || !b.channels.every((c) => NET_RX.test(c))) return send(res, 400, { error: "slug and channels" });
      diskGuard();
      return send(res, 200, await ask({ cmd: "package", slug: b.slug, channels: b.channels.slice(0, 20) }));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
