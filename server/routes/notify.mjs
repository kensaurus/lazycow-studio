/**
 * FILE: server/routes/notify.mjs
 * PURPOSE: The routes of the alerts (server/notify.mjs): read and change the choices, and send a test.
 * OVERVIEW: notifyRoutes({ alerts, body, send }) returns handle(req, res, url): true when it answered. The address and
 *           key go in and never come back: an answer names only the address's host.
 * USAGE: import { notifyRoutes } from "./routes/notify.mjs"  (server/review.mjs, after the host, origin and token rules)
 * NOTES: The paths are written out so that test/openapi-routes.test.mjs finds them in docs/openapi.yaml.
 */

/** @param {{alerts: ReturnType<typeof import("../notify.mjs").createAlerts>, body: (req: any) => Promise<any>, send: (res: any, code: number, data: any) => void}} use */
export function notifyRoutes({ alerts, body, send }) {
  return async function handle(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    const answer = async (/** @type {() => Promise<any>} */ work) => {
      try { send(res, 200, await work()); } catch (/** @type {any} */ e) { send(res, e.status || 500, { error: e.message, code: e.code || "alerts" }); }
      return true;
    };
    if (url.pathname === "/api/alerts" && req.method === "GET") return answer(async () => alerts.view());
    if (url.pathname === "/api/alerts" && req.method === "POST") return answer(async () => {
      const v = await alerts.save(await body(req));
      alerts.tick();  // what goes on now is noted at once, so only what comes after it is sent
      return v;
    });
    // 200 with ok: false when the other side refused: the studio did its part, and says why.
    if (url.pathname === "/api/alerts/test" && req.method === "POST") return answer(async () => {
      const r = await alerts.test();
      return { ...r, settings: alerts.view() };
    });
    return false;
  };
}
