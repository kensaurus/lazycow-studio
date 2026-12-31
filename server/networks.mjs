/**
 * FILE: server/networks.mjs
 * PURPOSE: What the studio knows about each network, from one place: shared/channels.json, and the plugins that are on.
 * OVERVIEW: Each channel says who sends it (send: studio, chrome or hand), how many days ahead it may be booked (ahead),
 *           whether it has a sign-in page (signin), whether the plan leaves it out until it is connected (optional), and
 *           its short name. The lists other files use are read from that, by the name bookings use ("youtube", where the
 *           channel is youtube-shorts). LIMITS, BOOKED, OPTIONAL and the names are live: usePlugins() refills them in
 *           place when a plugin is turned on or off, so whoever imported them sees it.
 * DEPENDENCIES: shared/channels.json
 * USAGE: import { BOOKED, LIMITS, CHROME, SIGNIN, netName } from "./networks.mjs";
 *        X (31 Dec 2026) is sent by the studio through its paid API, or by hand: never by your Chrome (autoplan.mjs NO_CHROME).
 * NOTES: `turn` is the order the plan fills the networks in, `row` the order the page shows them. py/studio/networks.py is
 *        the same for Python. test/networks.test.mjs keeps the lists that were written out by hand before 28 Dec 2026
 *        equal to what comes out of here.
 */
import { readFileSync } from "node:fs";

/** @typedef {{ id: string, net?: string, name: string, short?: string, shortJa?: string, send?: "studio"|"chrome"|"hand", connector?: string,
 *   ahead?: number, turn?: number, row?: number, signin?: boolean, helper?: boolean, optional?: boolean, textMax?: number, linkLen?: number, color?: string, mark?: string, plugin?: boolean }} Channel */

export const SHARED = JSON.parse(readFileSync(new URL("../shared/channels.json", import.meta.url), "utf8"));
const netOf = (/** @type {Channel} */ c) => c.net || c.id;
/** @type {Channel[]} */
const BUILT_IN = [...SHARED.channels, ...(SHARED.also || [])];
/** @type {Channel[]} */
let plugins = [], pluginKey = "";
/** Every network now, the plugins that are on last. */
export const all = () => (plugins.length ? [...BUILT_IN, ...plugins] : BUILT_IN);

const inTurn = (/** @type {Channel[]} */ list) => list.filter((c) => c.ahead).sort((a, b) => (a.turn ?? 1e3) - (b.turn ?? 1e3));
const limitsOf = (/** @type {Channel[]} */ list) => Object.fromEntries(inTurn(list).map((c) => [netOf(c), Number(c.ahead)]));

/** The networks your Chrome books, in the order the plan takes them, and how many days ahead each accepts. */
export const CHROME_LIMITS = limitsOf(BUILT_IN.filter((c) => c.send === "chrome"));
export const CHROME = Object.keys(CHROME_LIMITS);
/** The networks with a sign-in page of their own that comes back to /oauth/<network>. */
export const SIGNIN = BUILT_IN.filter((c) => c.signin).map(netOf);
/** Bookings the studio can make by itself: {network: days ahead}, their names in order, and those left out until connected. */
/** @type {Record<string, number>} */
export const LIMITS = {};
/** @type {string[]} */
export const BOOKED = [];
/** @type {string[]} */
export const OPTIONAL = [];
/** @type {Record<string, string>} */
const channelIds = {};

function fill() {
  for (const k of Object.keys(LIMITS)) delete LIMITS[k];
  Object.assign(LIMITS, limitsOf(all()));
  BOOKED.splice(0, BOOKED.length, ...Object.keys(LIMITS));
  OPTIONAL.splice(0, OPTIONAL.length, ...all().filter((c) => c.optional).map(netOf));
  for (const c of all()) if (c.net) channelIds[c.net] = c.id;
}
fill();

/** The plugins that are on, as channel entries (server/plugins.mjs): everything above follows. */
export function usePlugins(/** @type {Channel[]} */ list) {
  const key = JSON.stringify(list);
  if (key === pluginKey) return;
  pluginKey = key; plugins = list;
  fill();
}

/** "youtube" -> "youtube-shorts"; every other network's channel has its own name. */
export const channelId = (/** @type {string} */ net) => channelIds[net] || net;
/** "youtube-shorts" -> "youtube". */
export const networkId = (/** @type {string} */ id) => all().find((c) => c.id === id)?.net || id;
export const netName = (/** @type {string} */ net) => all().find((c) => netOf(c) === net)?.short || net;

/** What the page needs, as the text of an inert <script type="application/json">: one row per network, in the page's order. */
export function pageNets() {
  const rows = all().map((c) => ({ id: netOf(c), ch: c.id, name: c.short || c.name, ja: c.shortJa, send: c.send, ahead: c.ahead, row: c.row ?? (c.plugin ? 1e3 : undefined),
    turn: c.turn, connector: !!c.connector, helper: c.helper, optional: c.optional, textMax: c.textMax, linkLen: c.linkLen, color: c.color, mark: c.mark, plugin: c.plugin }));
  return JSON.stringify(rows.sort((a, b) => (a.row ?? 1e6) - (b.row ?? 1e6))).replace(/</g, "\\u003c");
}
