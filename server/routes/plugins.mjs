/**
 * FILE: server/routes/plugins.mjs
 * PURPOSE: The plugins on this computer (docs/plugins.md): the list, and the switch that only a person on the studio's own
 *          page can press: at its computer, or in the browser that holds the access token of a studio on a server.
 * OVERVIEW: pluginsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: A plugin is a program that runs with the studio's own rights. So the switch is refused to agents and scripts (no
 *        MCP tool has it), and to a phone that came in through the door.
 */
import { NET_RX } from "../trust.mjs";

/** @param {Record<string, any>} use */
export function pluginsRoutes(use) {
  const { ask, send, body, channelsView } = use;
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => {
    if (url.pathname !== "/api/plugins") return false;
    if (req.method === "GET") { send(res, 200, await ask({ cmd: "plugins" })); return true; }
    if (req.method !== "POST") return false;
    if (req.door) { send(res, 409, { error: "Turn plugins on and off on the studio's own computer.", code: "at_the_computer" }); return true; }
    if (req.headers["sec-fetch-site"] !== "same-origin") { send(res, 403, { error: "A plugin is a program: only a person turns one on, in Settings › Accounts › Plugins.", code: "person_only" }); return true; }
    const b = await body(req);
    if (!NET_RX.test(b.id || "") || typeof b.on !== "boolean" || (b.on && !/^[0-9a-f]{64}$/.test(b.hash || ""))) { send(res, 400, { error: "id, on, and the hash of the files you looked at", code: "bad_input" }); return true; }
    const view = await ask({ cmd: "plugins", action: "turn", id: b.id, on: b.on, hash: b.hash });
    send(res, 200, { ...view, channels: channelsView() });
    return true;
  };
}
