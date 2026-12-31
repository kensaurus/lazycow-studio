/**
 * FILE: server/routes/connections.mjs
 * PURPOSE: The networks' sign-ins: each connection and the fields it asks for, the check before a post needs one, connecting
 *          Bluesky and Facebook and their return, and the profiles.
 * OVERVIEW: connectionsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: A secret a person types here is saved by Python and never sent back.
 */
import { extensionConnected, helperStatus } from "../helper.mjs";
import { NET_RX } from "../trust.mjs";

/** @param {Record<string, any>} use */
export function connectionsRoutes(use) {
  const { PORT, HOME_DIR, pyRun, ask, send, body, SIGNIN_NETS } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- accounts and posting from the studio ---------- */
    if (req.method === "GET" && url.pathname === "/api/connections") {
      return send(res, 200, await ask({ cmd: "connections", port: PORT }));
    }
    /* Check every connection before a post needs it (py/studio/netcheck.py): each sign-in still works, it carries
       every permission the studio uses, and the latest failed post per network, each with the fix. Read-only. */
    if (req.method === "GET" && url.pathname === "/api/connections/check") {
      // ?nets=a,b: the networks the project uses (Settings › Accounts' "in use", BL-135); each is checked even before a booking.
      const nets = (url.searchParams.get("nets") || "").split(",").filter((n) => /^[a-z0-9-]{1,40}$/.test(n)).slice(0, 30);
      const { signins } = await helperStatus(HOME_DIR).catch(() => ({ signins: {} }));  // what the helper last saw in Chrome, per network
      try { return send(res, 200, await pyRun("studio.netcheck", "check", { chrome: extensionConnected(), signins, ...(nets.length ? { nets } : {}) }, 90_000, "The connection check")); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* One-click connect (Bluesky, Facebook, X): Python asks the network for its own sign-in page and returns the
       address; the browser goes there and the network sends it back to /oauth/<network>. Pending sign-ins live
       10 minutes in Python's secrets folder, so a helper restart in between does not lose them. */
    if (req.method === "POST" && url.pathname === "/api/connect/start") {
      const b = await body(req);
      if (!SIGNIN_NETS.includes(b.network)) return send(res, 400, { error: "network" });
      const handle = typeof b.handle === "string" ? b.handle.trim().slice(0, 253) : "";
      return send(res, 200, await ask({ cmd: "connections", action: "start", network: b.network, fields: { handle }, port: PORT }));
    }
    /* The one-time setup a button needs first (Facebook: the owner's Meta app ID and secret; X: their app's Client ID). */
    if (req.method === "POST" && url.pathname === "/api/connect/setup") {
      const b = await body(req);
      const need = { facebook: ["app_id", "app_secret"], x: ["client_id"] }[b.network], more = b.network === "x" ? ["client_secret", "links"] : [];
      if (!need) return send(res, 400, { error: "network" });
      const fields = {};
      for (const k of [...need, ...more]) {
        const v = b.fields?.[k] ?? (more.includes(k) ? "" : undefined);
        if (typeof v !== "string" || v.length > 200) return send(res, 400, { error: "fields" });
        fields[k] = v;
      }
      return send(res, 200, await ask({ cmd: "connections", action: "setup", network: b.network, fields, port: PORT }));
    }
    /* The network sends the browser back here. Facebook returns to http://localhost:<port> (Meta allows localhost
       for apps in development mode), Bluesky to 127.0.0.1; both land on the studio's own Accounts page. */
    const back = /^\/oauth\/([a-z-]{1,40})$/.exec(url.pathname);
    if (req.method === "GET" && back && SIGNIN_NETS.includes(back[1])) {
      const net = back[1], params = {};
      for (const k of ["code", "state", "iss", "error", "error_description", "error_reason"]) {
        const v = url.searchParams.get(k);
        if (v != null) params[k] = v.slice(0, 2000);
      }
      let to;
      try {
        await ask({ cmd: "connections", action: "finish", network: net, params, port: PORT });
        to = `#/accounts?connected=${net}`;
      } catch (err) {
        to = `#/accounts?connectError=${net}&why=${encodeURIComponent(String(err.message || err).replace(/^\w*Error: /, "").slice(0, 600))}`;
      }
      res.writeHead(302, { location: `http://127.0.0.1:${PORT}/${to}`, "cache-control": "no-store" });
      return res.end();
    }
    if (req.method === "POST" && url.pathname === "/api/connections") {
      const b = await body(req);
      if (!NET_RX.test(b.network || "")) return send(res, 400, { error: "network" });
      const fields = {};
      for (const [k, v] of Object.entries(b.fields || {})) {
        if (!/^[a-z_]{1,30}$/.test(k) || typeof v !== "string" || v.length > 4000) return send(res, 400, { error: "fields" });
        fields[k] = v;
      }
      return send(res, 200, await ask({ cmd: "connections", action: b.remove ? "disconnect" : "connect", network: b.network, fields }));
    }
    if (req.method === "GET" && url.pathname === "/api/profiles") {
      return send(res, 200, await ask({ cmd: "profiles" }));
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
