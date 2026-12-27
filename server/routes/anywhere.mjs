/**
 * FILE: server/routes/anywhere.mjs
 * PURPOSE: The routes of "Use it anywhere" (server/door.mjs): what is on, turn it on or off, show a code, pair a device,
 *          remove one, and look at how well the studio's connections are protected (server/quantum.mjs).
 * OVERVIEW: anywhereRoutes({ door, tail, port, doorSwitch, cut, trouble, body, send }) returns handle(req, res, url).
 *           Turning it on or off, showing a code and removing another device work only on the studio's own computer, so a
 *           lost phone cannot let anyone else in. A paired device can sign itself out.
 * USAGE: import { anywhereRoutes } from "./routes/anywhere.mjs"  (server/review.mjs, after the host, origin and token rules)
 */
import { existsSync } from "node:fs";
import { deviceName, doorPort, noDevice } from "../door.mjs";
import { lookAt, lookAtConnections } from "../quantum.mjs";

/** @param {{door: ReturnType<typeof import("../door.mjs").createDoor>, tail: ReturnType<typeof import("../door.mjs").tailscale>, port: number, doorSwitch: (on: boolean) => Promise<boolean>, cut: (id: string, but?: any) => void, trouble: () => string, body: (req: any) => Promise<any>, send: (res: any, code: number, data: any) => void}} use */
export function anywhereRoutes({ door, tail, port, doorSwitch, cut, trouble, body, send }) {
  // The first time, Tailscale fetches a certificate for the address, which takes up to a minute: the page waits for it
  // here, so nobody stands with a phone in front of an address that does not answer yet.
  let ready = "", group = "";
  const makeReady = async (/** @type {string} */ url) => {
    for (let i = 0; i < 12 && door.on(port)?.url === url && ready !== url; i++) {
      const r = await lookAt("", new URL(url).hostname, Number(new URL(url).port) || 443, { wait: 20_000 });
      if (r.state !== "unknown") { ready = url; group = r.group; } else await new Promise((ok) => setTimeout(ok, 1500).unref());
    }
  };
  let warming = "";
  const warm = (/** @type {string} */ url) => { if (ready === url || warming === url) return; warming = url; makeReady(url).finally(() => { warming = ""; }); };
  const view = async (/** @type {any} */ req) => {
    const at = door.on(port), t = await tail.look();
    if (at) warm(at.url);
    return { docker: existsSync("/.dockerenv"), on: !!at, ready: !!at && ready === at.url, group: at && ready === at.url ? group : "", url: at?.url || "", trouble: at ? trouble() : "", tailscale: t, from: req.door ? "device" : "computer", devices: door.list(req.door?.device?.id) };
  };
  return async function handle(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (!url.pathname.startsWith("/api/anywhere")) return false;
    const answer = async (/** @type {() => Promise<any>} */ work) => {
      try { send(res, 200, await work()); } catch (/** @type {any} */ e) { send(res, e.status || 500, { error: e.message, code: e.code || "anywhere", ...(e.link ? { url: e.link } : {}) }); }
      return true;
    };
    const atHome = () => { if (req.door) throw Object.assign(new Error("Do this on the studio's own computer, so that a lost phone cannot let anyone in."), { status: 403, code: "at_the_computer" }); };

    if (url.pathname === "/api/anywhere" && req.method === "GET") return answer(() => view(req));
    if (url.pathname === "/api/anywhere/on" && req.method === "POST") return answer(async () => {
      atHome();
      const t = await tail.look();
      if (t.state !== "ready" || !("name" in t)) throw Object.assign(new Error({ missing: "Tailscale is not on this computer yet. Get it from tailscale.com/download.", signin: "Tailscale is not signed in. Open Tailscale and sign in.", https: "Turn on MagicDNS and HTTPS Certificates at login.tailscale.com/admin/dns first." }[t.state] || "Tailscale is not ready."), { status: 409, code: `tailscale_${t.state}` });
      // The door is locked and listening before anything is handed to it.
      if (!(await doorSwitch(true))) throw Object.assign(new Error(trouble()), { status: 409, code: "port_taken" });
      try { door.setOn(port, await tail.open(t.name, doorPort(port))); } catch (e) { if (!door.on(port)) await doorSwitch(false); throw e; }
      return view(req);
    });
    if (url.pathname === "/api/anywhere/off" && req.method === "POST") return answer(async () => {
      atHome();
      const at = door.on(port);
      door.dropCode(); await doorSwitch(false);  // shut on this side first, whatever comes after
      const closed = at ? await tail.close(at.https) : true;
      door.setOn(port, null);
      return { ...(await view(req)), closed };
    });
    if (url.pathname === "/api/anywhere/code" && req.method === "POST") return answer(async () => {
      atHome();
      const at = door.on(port);
      if (!at) throw Object.assign(new Error("Turn Anywhere on first."), { status: 409, code: "off" });
      const c = door.newCode();
      return { ...c, url: at.url, link: `${at.url}/#add=${c.code}` };  // after #: no server, proxy or log gets it
    });
    if (url.pathname === "/api/anywhere/enter" && req.method === "POST") return answer(async () => {
      if (!req.door) throw Object.assign(new Error("This computer needs no code."), { status: 409, code: "at_home" });
      const b = await body(req);
      const { cookie } = door.enter({ code: b.code, name: deviceName(req.headers["user-agent"]), login: req.headers["tailscale-user-login"] });
      res.setHeader("set-cookie", cookie);
      return { ok: true };
    });
    if (url.pathname === "/api/anywhere/remove" && req.method === "POST") return answer(async () => {
      const id = String((await body(req)).id || ""), self = !!req.door?.device && req.door.device.id === id;
      if (!self) atHome();
      if (!door.forget(id)) throw Object.assign(new Error("That device is not in the list any more."), { status: 404, code: "not_found" });
      cut(id, res);  // its live events and videos end now, not at its next question
      if (self) { res.setHeader("set-cookie", noDevice); res.setHeader("clear-site-data", '"cache", "storage"'); }
      return view(req);
    });
    if (url.pathname === "/api/anywhere/connections" && req.method === "GET") return answer(async () => {
      const t = await tail.look();
      return { ...(await lookAtConnections()), tailscale: { version: "version" in t ? t.version : "", quantum: "quantum" in t ? t.quantum : false } };
    });
    return false;
  };
}
