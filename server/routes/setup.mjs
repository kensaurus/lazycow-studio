/**
 * FILE: server/routes/setup.mjs
 * PURPOSE: The routes of one prompt setup (server/setup.mjs): what can be set, a plan an agent proposes, and the person's press.
 * OVERVIEW: GET /api/setup: every setting with its value now, what stays with the person, the plan that waits and the last one.
 *           POST /api/setup {action: "propose" | "open" | "ask" | "here" | "say" | "apply" | "undo" | "drop" | "back"}. All but the first are a
 *           person's (a studio for looking only answers too, and sets nothing): a call that says it comes from an MCP client is refused. open, ask, here and say are the chat (server/setup-chat.mjs).
 * USAGE: import { setupRoutes } from "./routes/setup.mjs"  (server/review.mjs, after the host, origin and token rules)
 */
import { SetupError } from "../setup.mjs";

/** @param {{setup: ReturnType<typeof import("../setup.mjs").createSetup>, guard?: () => void, chat?: any, body: (req: any) => Promise<any>, send: (res: any, code: number, data: any) => void, by?: (req: any) => string}} use */
export function setupRoutes({ setup, chat, body, send, guard = () => {}, by = (req) => String(req.headers["x-lazycow-client"] || "") }) {
  return async function handle(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/setup") {
      send(res, 200, { ...(url.searchParams.get("plan") === "1" ? setup.state() : await setup.options()), ...(chat ? { chat: chat.state() } : {}) });
      return true;
    }
    if (req.method === "POST" && url.pathname === "/api/setup") {
      const b = await body(req);
      try {
        if (b.action === "propose") send(res, 200, await setup.propose(b, by(req)));
        else if (!["apply", "undo", "drop", "back", ...(chat ? ["open", "ask", "here", "say"] : [])].includes(b.action)) send(res, 400, { error: "action: propose, open, ask, here, say, apply, undo, drop or back", code: "bad_input" });
        else if (req.headers["x-lazycow-client"]) send(res, 403, { error: "A person does this, on Settings › Overview in the studio.", code: "person" });
        else if (b.action === "open") { send(res, 200, { ...setup.state(), chat: await chat.open(b.lang, b.help === undefined ? undefined : b.help === true) }); }
        else if (b.action === "ask") { const c = await chat.ask(String(b.about ?? ""), b.lang); send(res, 200, { ...setup.state(), chat: c }); }
        else if (b.action === "here") { guard(); const c = await chat.here(b.lang); send(res, 200, { ...setup.state(), chat: c }); }
        else if (b.action === "say") { const c = await chat.hear(String(b.text ?? ""), b.lang, String(b.sets ?? "")); send(res, 200, { ...setup.state(), chat: c }); }
        else { guard(); chat?.close(); send(res, 200, b.action === "apply" ? await setup.apply(b.id, b.only) : b.action === "undo" ? await setup.undo(b.id) : b.action === "back" ? setup.back(b.id) : setup.drop(b.id)); }
      } catch (e) {
        if (!(e instanceof SetupError)) throw e;
        send(res, e.status, { error: e.message, code: e.code });
      }
      return true;
    }
    return false;
  };
}
