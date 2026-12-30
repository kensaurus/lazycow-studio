/**
 * FILE: server/routes/youtube.mjs
 * PURPOSE: YouTube: the sign-in and its return, the accounts, your own Google app, the channel's videos and playlists, a reel's
 *          YouTube text, and an upload.
 * OVERVIEW: youtubeRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: An upload is refused for a reel that is not approved, and the job checks again (publish.assert_approved).
 */
import { theirTime } from "../helper.mjs";
import { SLUG_RX, approvalRefusal } from "../trust.mjs";

/** @param {Record<string, any>} use */
export function youtubeRoutes(use) {
  const { PORT, AUDIENCE_TZ, pyResult, ask, startUpload, jobView, reviewRows, send, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- YouTube and the posting log ---------- */
    if (req.method === "GET" && url.pathname === "/api/youtube") {
      return send(res, 200, await ask({ cmd: "yt_status" }));
    }
    if (req.method === "GET" && url.pathname === "/api/youtube/accounts") {
      // Every YouTube account this project has connected: main (Shorts post there) first, then a2, a3, ...
      try { return send(res, 200, await pyResult(["youtube", "accounts"], null, 60_000)); }
      catch (err) { return send(res, 200, { accounts: [], error: String(err.message || err).split(/\r?\n/)[0] }); }
    }
    if (req.method === "GET" && url.pathname === "/api/youtube/connect") {
      // Google's account chooser always shows; ?hint=<email> preselects an account. Google returns to this port.
      // ?account=new connects another channel beside the main one (main, or a2, a3, ... signs that one in again).
      // ?extra=search,gbp also asks for Search Console and/or the Google Business Profile (main account only; when the
      // channel is a Brand Account, Google refuses those, so the person's own account is asked for them instead).
      const hint = url.searchParams.get("hint") || "", account = url.searchParams.get("account") || "main", extra = url.searchParams.get("extra") || "";
      if (!/^(main|new|a\d{1,3})$/.test(account)) return send(res, 400, { error: "account: main, new, or a2, a3, ..." });
      if (extra && (!/^(search|gbp)(,(search|gbp))?$/.test(extra) || account !== "main")) return send(res, 400, { error: "extra: search and/or gbp, on the main account" });
      const args = ["youtube", "auth-url", "--port", String(PORT), "--account", account, ...(/^[^\s@]+@[^\s@]+$/.test(hint) ? ["--hint", hint] : []), ...(extra ? ["--extra", extra] : [])];
      try {
        const { url: to } = await pyResult(args);
        res.writeHead(302, { location: to, "cache-control": "no-store" });  // a fresh sign-in each press (Chrome kept an old error redirect)
      } catch (err) {
        // No Google app yet: straight to the page with its steps. An error on another page told a newcomer nothing.
        const said = String(err.message || err).replace(/^\w*Error: /, "");
        res.writeHead(302, { location: /^No Google app yet/.test(said) ? "/#/keys/google" : `/?ytError=${encodeURIComponent(said.slice(0, 200))}#/keys`, "cache-control": "no-store" });
      }
      return res.end();
    }
    /* The Google app the studio signs in with: see it, replace it with your own (the JSON Google gives you), or forget it. */
    if (req.method === "GET" && url.pathname === "/api/youtube/app") {
      return send(res, 200, await pyResult(["youtube", "app"]));
    }
    if (req.method === "POST" && url.pathname === "/api/youtube/app") {
      const b = await body(req);
      try {
        if (b.forget) return send(res, 200, await pyResult(["youtube", "forget-app"]));
        if (typeof b.share === "boolean") return send(res, 200, await pyResult(["youtube", b.share ? "share-app" : "unshare-app"]));
        if (typeof b.json !== "string" || b.json.length > 20000) return send(res, 400, { error: "Pick the .json file Google gave you." });
        return send(res, 200, await pyResult(["youtube", "set-app"], b.json));
      } catch (err) { return send(res, 400, { error: String(err.message || err).split(/\r?\n/)[0] }); }
    }
    if (req.method === "POST" && url.pathname === "/api/youtube/disconnect") {
      const b = await body(req), account = b.account || "main";
      if (!/^(main|a\d{1,3})$/.test(account)) return send(res, 400, { error: "account: main, or a2, a3, ..." });
      try { return send(res, 200, await pyResult(["youtube", "disconnect", "--account", account])); }
      catch (err) { return send(res, 400, { error: String(err.message || err).split(/\r?\n/)[0] }); }
    }
    if (req.method === "GET" && url.pathname === "/oauth/youtube") {
      const code = url.searchParams.get("code"), state = url.searchParams.get("state");
      const problem = url.searchParams.get("error");
      let note;
      try {
        if (problem || !code) throw new Error(problem || "no code from Google");
        const r = await pyResult(["youtube", "exchange", `--code=${code}`, `--state=${state || ""}`]);
        note = `connected=${encodeURIComponent(r.channel?.title || "YouTube")}${r.account && r.account !== "main" ? "&ytAccount=" + encodeURIComponent(r.account) : ""}`;
      } catch (err) { note = `ytError=${encodeURIComponent(String(err.message || err).replace(/^\w*Error: /, "").slice(0, 200))}`; }
      res.writeHead(302, { location: `/?${note}#/` });
      return res.end();
    }
    if (req.method === "GET" && url.pathname === "/api/youtube/videos") {
      return send(res, 200, await pyResult(["youtube", "list"]));
    }
    if (req.method === "GET" && url.pathname === "/api/youtube/playlists") {
      return send(res, 200, await pyResult(["youtube", "playlists"]));
    }
    if (req.method === "POST" && url.pathname === "/api/youtube/sort") {
      const b = await body(req);
      return send(res, 200, await pyResult(["youtube", "sort", ...(b.dryRun ? ["--dry-run"] : [])], null, 600_000));
    }
    if (req.method === "GET" && url.pathname === "/api/youtube/meta") {
      const slug = url.searchParams.get("slug") || "";
      if (!SLUG_RX.test(slug)) return send(res, 400, { error: "bad slug" });
      return send(res, 200, await pyResult(["youtube", "meta", slug]));
    }
    if (req.method === "POST" && url.pathname === "/api/youtube/upload") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "bad slug" });
      if (b.at && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}([+-]\d{2}:\d{2})?$/.test(b.at)) return send(res, 400, { error: "time: YYYY-MM-DDTHH:MM, optionally with +HH:MM" });
      if (!["private", "unlisted", "public"].includes(b.privacy || "private")) return send(res, 400, { error: "privacy" });
      const unapproved = approvalRefusal((await reviewRows()), b.slug);  // youtube.upload checks again in the job
      if (unapproved) return send(res, 409, { error: unapproved });
      return send(res, 200, jobView(startUpload(b.slug, { at: theirTime(b.at, AUDIENCE_TZ) || null, privacy: b.privacy || "private" })));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
