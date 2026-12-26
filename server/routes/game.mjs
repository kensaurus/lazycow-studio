/**
 * FILE: server/routes/game.mjs
 * PURPOSE: The routes of the pasture (server/game.mjs): this week's goals and what has grown, the person's choices, and
 *          the filming day as a calendar file.
 * OVERVIEW: gameRoutes({ view, keep, body, send, tz }) returns handle(req, res, url): true when it answered.
 * USAGE: import { gameRoutes } from "./routes/game.mjs"  (server/review.mjs, after the host, origin and token rules)
 * NOTES: The paths are written out so that test/openapi-routes.test.mjs finds them in docs/openapi.yaml.
 */
import { planIcs } from "../game.mjs";

/** @param {{view: () => Promise<any>, keep: ReturnType<typeof import("../game.mjs").createGame>, body: (req: any) => Promise<any>, send: (res: any, code: number, data: any, type?: string) => void, today: () => string, tz: string}} use */
export function gameRoutes({ view, keep, body, send, today, tz }) {
  return async function handle(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (url.pathname === "/api/game" && req.method === "GET") { send(res, 200, await view()); return true; }
    if (url.pathname === "/api/game" && req.method === "POST") {
      try { keep.save(await body(req), (await view()).here, today()); } catch (/** @type {any} */ e) { send(res, e.status || 500, { error: e.message, code: e.code || "game" }); return true; }
      send(res, 200, await view());
      return true;
    }
    if (url.pathname === "/api/game/plan.ics" && req.method === "GET") {
      const { plan } = keep.read();
      if (!plan) { send(res, 404, { error: "No filming day is set. Set one on Today › The pasture.", code: "no_plan" }); return true; }
      res.setHeader("content-disposition", 'attachment; filename="filming-day.ics"');
      send(res, 200, planIcs(plan, { tz, ja: url.searchParams.get("lang") === "ja" }), "text/calendar; charset=utf-8");
      return true;
    }
    return false;
  };
}
