/**
 * FILE: server/calendar.mjs
 * PURPOSE: The bookings in a person's own calendar app (BL-019): one private address, /calendar/<key>.ics, that Apple
 *          Calendar, Thunderbird or a phone's calendar reads by itself.
 * OVERVIEW: createCalendar({ file, paired, ics }) keeps who has an address: make(req) gives a new one, drop(req) ends it,
 *           view(req) says since when there is one, serve(req, res, url) answers the calendar app.
 *           A calendar app sends no cookie and no token, so the address itself is the key: 256 random bits, and only its
 *           SHA-256 is on disk. It reads titles, networks and times, and nothing else of the studio.
 *           Each place has an address of its own. One made on the studio's computer (with the API token, where there is
 *           one) works on the studio's port only. One made on a paired device (server/door.mjs) works through the door
 *           only, and ends when that device is removed.
 * DEPENDENCIES: node:crypto, node:fs; py/studio/posting.py calendar() writes the calendar.
 * USAGE: server/review.mjs answer() and atTheDoor(); the routes are in server/routes/posts.mjs. Tests: test/calendar.test.mjs.
 */
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const CALENDAR_RX = /^\/calendar\/([A-Za-z0-9_-]{43})\.ics$/;
const hash = (/** @type {string} */ s) => createHash("sha256").update(s).digest("hex");
const fault = (/** @type {string} */ message, /** @type {number} */ status, /** @type {string} */ code) => Object.assign(new Error(message), { status, code });

/**
 * @param {{file: string, paired: (id: string) => boolean, ics: (ja: boolean) => Promise<string>}} use
 * file: where the addresses are kept (this project's data); paired: is this device still paired; ics: the calendar itself.
 */
export function createCalendar({ file, paired, ics }) {
  /** @type {() => {hash: string, device: string, ja: boolean, made: string}[]} */
  const read = () => { try { const v = JSON.parse(readFileSync(file, "utf8")); return Array.isArray(v.links) ? v.links : []; } catch { return []; } };
  const write = (/** @type {any[]} */ links) => {
    mkdirSync(dirname(file), { recursive: true });
    const part = `${file}.${randomBytes(4).toString("hex")}.part`;
    writeFileSync(part, JSON.stringify({ links }, null, 1), { mode: 0o600 });
    renameSync(part, file);
  };
  /** Who asks: "" is the studio's own computer, else a paired device. A program with the token at the door is neither. */
  const place = (/** @type {any} */ req) => {
    if (req.door && !req.door.device) throw fault("Make the calendar address on a paired device, or on the studio's own computer.", 409, "not_a_device");
    return req.door ? String(req.door.device.id) : "";
  };
  const others = (/** @type {string} */ who) => read().filter((l) => l.device !== who && (!l.device || paired(l.device)));
  return {
    view: (/** @type {any} */ req) => { const who = place(req), l = read().find((x) => x.device === who); return { on: !!l, made: l?.made || null }; },
    /** A new address; the one this place had before stops working. */
    make(/** @type {any} */ req, ja = false) {
      const who = place(req), key = randomBytes(32).toString("base64url"), made = new Date().toISOString();
      write([...others(who), { hash: hash(key), device: who, ja, made }]);
      return { on: true, made, path: `/calendar/${key}.ics` };
    },
    drop(/** @type {any} */ req) { write(others(place(req))); return { on: false, made: null }; },
    async serve(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
      const say = (/** @type {number} */ code, /** @type {string} */ text, type = "text/plain; charset=utf-8") => {
        res.writeHead(code, { "content-type": type, "cache-control": "private, no-store", ...(code === 405 ? { allow: "GET, HEAD" } : {}) });
        res.end(req.method === "HEAD" ? "" : text);
      };
      if (req.method !== "GET" && req.method !== "HEAD") return say(405, "This address can only be read.");
      const h = hash(CALENDAR_RX.exec(url.pathname)?.[1] || ""), l = read().find((x) => x.hash === h);  // hashes are compared, so the time it takes tells nothing about a key
      if (!l || Boolean(l.device) !== Boolean(req.door) || (l.device && !paired(l.device))) return say(404, "This calendar address does not answer now. If it belongs to another project, open that project in the studio. Otherwise make a new one: Post, In my calendar.");
      if (req.method === "HEAD") return say(200, "", "text/calendar; charset=utf-8");
      return say(200, await ics(l.ja), "text/calendar; charset=utf-8");
    },
  };
}
