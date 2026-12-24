/**
 * FILE: server/api-errors.mjs
 * PURPOSE: The API's answers when a call is wrong, in sentences that say what to send: a value left out ("slug" alone
 *          told nobody anything), and an address that exists but wants another method.
 * OVERVIEW: sentence() turns a route's short word into one plain sentence with an example made from the call itself;
 *           every other error passes through as it is. methodsOf() reads docs/openapi.yaml, the one list of routes, and
 *           says which methods an address takes. The error codes stay as they were.
 * USAGE: import { methodsOf, sentence } from "./api-errors.mjs"  (server/review.mjs send() and its last answer)
 * NOTES: Pure: test/api-errors.test.mjs checks it without a server.
 */
const REELS = "GET /api/overview lists the reels";
/* The word a route says → [field, example, where to find a right one]. */
const FIELDS = {
  slug: ["slug", "<the reel>", REELS], "bad slug": ["slug", "<the reel>", REELS],
  id: ["id", "<its id>", ""], network: ["network", "youtube", "GET /api/channels lists the networks"], "network id": ["id", "youtube", "GET /api/channels lists the networks"],
  account: ["account", "main", ""], privacy: ["privacy", "private", "private, unlisted or public"], link: ["url", "https://…", ""], "session id": ["id", "<its id>", ""],
  "folder path": ["path", "<the folder's full path>", ""], "bad status": ["status", "approved", "draft, rendered, approved, rejected, reroll or posted"],
  preset: ["preset", "<the format>", ""], name: ["name", "<the video>", ""], version: ["v", "<the version>", ""],
};
const WHOLE = {
  fields: "fields is missing or not right: send an object of short texts, one for each field GET /api/connections names for that network.",
  missing: "There is no such file.", "file missing": "The file is not there any more.", "not a file": "There is no such file.", "outside studio folders": "That file is outside the studio's folders.",
};

/**
 * @param {string} error what the route said
 * @param {string} method
 * @param {string} path the address without the part after "?"
 */
export function sentence(error, method = "GET", path = "") {
  if (Object.hasOwn(WHOLE, error)) return WHOLE[/** @type {keyof typeof WHOLE} */ (error)];
  if (!Object.hasOwn(FIELDS, error)) return error;
  let [field, eg, where] = FIELDS[/** @type {keyof typeof FIELDS} */ (error)];
  if (field === "slug" && path.startsWith("/api/explainers")) { eg = "<the explainer>"; where = "GET /api/explainers lists them"; }
  const how = method === "GET" || method === "HEAD" ? `${path}?${field}=${eg}` : `${method} ${path} with {"${field}": "${eg}"}`;
  return `${field} is missing or not right: ${how}${where ? ` (${where})` : ""}`;
}

/** @type {{rx: RegExp, methods: string[]}[] | null} */
let list = null;
/**
 * The methods an address answers, [] when there is no such address.
 * @param {string} path
 * @param {() => string} spec reads docs/openapi.yaml (asked once)
 */
export function methodsOf(path, spec) {
  if (!list) {
    list = [];
    for (const line of spec().split(/\r?\n/)) {
      const p = /^ {2}(\/[^\s:]*):\s*$/.exec(line), m = /^ {4}(get|post|put|patch|delete):\s*$/.exec(line);
      if (p) list.push({ rx: new RegExp(`^${p[1].replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{[^}]+\}/g, "[^/]+")}$`), methods: [] });
      else if (m) list.at(-1)?.methods.push(m[1].toUpperCase());
    }
  }
  return [...new Set(list.filter((r) => r.rx.test(path)).flatMap((r) => r.methods))];
}
