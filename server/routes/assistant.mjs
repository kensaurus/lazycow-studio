/**
 * FILE: server/routes/assistant.mjs
 * PURPOSE: The routes behind Make › Assistant: what the person's own Claude Code can do for the studio, and handing it a job.
 * OVERVIEW: GET /api/assistant is the state (installed, signed in, the job running, the last ones, how much of the plan is
 *           used). POST /api/assistant takes {action: "start" | "stop" | "save"}.
 * USAGE: import { assistantRoutes } from "./routes/assistant.mjs"  (server/review.mjs)
 */
import { AssistantError } from "../assistant.mjs";

/** @param {{assistant: ReturnType<typeof import("../assistant.mjs").createAssistant>, body: (req: any) => Promise<any>, send: (res: any, code: number, data: any) => void, guard?: () => void}} use */
export function assistantRoutes({ assistant, body, send, guard = () => {} }) {
  return async function handle(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/assistant") {
      send(res, 200, await assistant.view(url.searchParams.get("fresh") === "1"));
      return true;
    }
    if (req.method === "POST" && url.pathname === "/api/assistant") {
      const b = await body(req);
      try {
        if (b.action === "start") { if (["reels", "pictures"].includes(b.job)) guard(); send(res, 200, await assistant.start(b)); }
        else if (b.action === "stop") send(res, 200, await assistant.stop());
        else if (b.action === "save") send(res, 200, await assistant.save(b));
        else send(res, 400, { error: "action: start, stop or save", code: "bad_input" });
      } catch (e) {
        if (!(e instanceof AssistantError)) throw e;
        send(res, e.status, { error: e.message, code: e.code });
      }
      return true;
    }
    return false;
  };
}
