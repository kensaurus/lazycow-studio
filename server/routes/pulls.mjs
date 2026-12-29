/**
 * FILE: server/routes/pulls.mjs
 * PURPOSE: A script that starts from a question (py/studio/pull.py): the recipes and the questions people ask, one question
 *          kept or taken off, and a whole script made from the person's words.
 * OVERVIEW: pullsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 */
const FIELDS = ["question", "answer", "why", "place", "press"];

/** @param {Record<string, any>} use */
export function pullsRoutes(use) {
  const { ask, send, body } = use;
  const text = (/** @type {any} */ v, /** @type {number} */ n) => (typeof v === "string" ? v : "").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").slice(0, n);
  const lang = (/** @type {any} */ v) => (v === "ja" ? "ja" : "en");
  const plain = (/** @type {any} */ e) => String(e?.message || e).replace(/^(ValueError|KeyError|RuntimeError): /, "").replace(/ \([\w.]+:\d+\)$/, "");
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/pulls") return send(res, 200, await ask({ cmd: "pulls", lang: lang(url.searchParams.get("lang")) }));
    if (req.method !== "POST" || !["/api/pulls/script", "/api/pulls/question"].includes(url.pathname)) return false;
    const b = await body(req);
    try {
      if (url.pathname === "/api/pulls/question") return send(res, 200, await ask({ cmd: "pulls", action: b.remove === true ? "drop" : "keep", q: text(b.q, 200), lang: lang(b.lang) }));
      const fields = Object.fromEntries(FIELDS.map((k) => [k, text(b.fields?.[k], 120)]));
      return send(res, 200, await ask({ cmd: "pulls", action: "script", recipe: text(b.recipe, 40), lang: lang(b.lang), fields, look: text(b.look, 160) }));
    } catch (e) { return send(res, 400, { error: plain(e) }); }
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
