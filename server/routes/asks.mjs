/**
 * FILE: server/routes/asks.mjs
 * PURPOSE: Ask, then answer (py/studio/asking.py): the approved questions a reel can end on, which reel asks and which one
 *          answers, and what is still owed. And three openings of one reel (py/studio/openings.py): made, compared,
 *          chosen, taken along as one zip.
 * OVERVIEW: asksRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: Approving a question and choosing an opening are a person's: the MCP server has no tool for either.
 */
import { isSlug } from "../trust.mjs";

const FIELDS = { ja: 80, en: 120, answerJa: 24, answerEn: 24, seriesJa: 40, seriesEn: 60, shows: 160 };

/** @param {Record<string, any>} use */
export function asksRoutes(use) {
  const { ask, startRender, startTask, jobs, jobView, diskGuard, tickProblems, send, sendFile, body } = use;
  const text = (/** @type {any} */ v, /** @type {number} */ n) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").slice(0, n);
  const plain = (/** @type {any} */ e) => String(e?.message || e).replace(/^(ValueError|KeyError|RuntimeError): /, "").replace(/ \([\w.]+:\d+\)$/, "").replace(/^['"](.*)['"]$/, "$1");
  const changed = () => tickProblems().catch(() => {});  // what is owed, on Today
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    const refuse = (/** @type {any} */ e) => send(res, 400, { error: plain(e) });
    if (url.pathname === "/api/asks" && req.method === "GET") {
      const of = url.searchParams.get("could");  // the reels in Review whose footage shows the answer to that reel's question
      if (of !== null) return isSlug(of) ? send(res, 200, await ask({ cmd: "asks", action: "could", of })) : send(res, 400, { error: "could: a reel" });
      return send(res, 200, await ask({ cmd: "asks" }));
    }
    if (url.pathname === "/api/asks" && req.method === "POST") {
      const b = await body(req), action = String(b.action || "");
      if (!["save", "propose", "status"].includes(action)) return send(res, 400, { error: "action: save, propose or status" });
      const question = Object.fromEntries(Object.entries(FIELDS).map(([k, n]) => [k, text(b[k], n)]));
      try {
        return send(res, 200, await ask(action === "status" ? { cmd: "asks", action, id: text(b.id, 40), status: text(b.status, 20) }
          : { cmd: "asks", action, question: { ...question, ...(b.id && action === "save" ? { id: text(b.id, 40) } : {}) }, ...(action === "propose" ? { by: text(b.by, 40) || "assistant" } : {}) }));
      } catch (e) { return refuse(e); }
    }
    if (url.pathname === "/api/asks/reel" && req.method === "POST") {
      // {slug, ask: question id} · {slug, answer: the reel that asked, anyway?} · {slug, off: "ask" | "answer"}; render: make it again now
      const b = await body(req);
      if (!isSlug(b.slug) || [b.ask, b.answer, b.off].filter(Boolean).length !== 1) return send(res, 400, { error: "slug, and one of ask, answer or off" });
      if (b.render === true) diskGuard();
      try {
        const done = await ask(b.ask ? { cmd: "asks", action: "ask", slug: b.slug, id: text(b.ask, 40) }
          : b.answer ? { cmd: "asks", action: "answer", slug: b.slug, of: text(b.answer, 120), anyway: b.anyway === true }
          : { cmd: "asks", action: "off", slug: b.slug, what: text(b.off, 10) });
        changed();
        return send(res, 200, { ...done, ...(b.render === true ? { job: jobView(startRender(b.slug, "build", { fresh: true, unlessApproved: true })) } : {}) });
      } catch (e) { return refuse(e); }
    }
    if (url.pathname === "/api/openings" && req.method === "GET") {
      const slug = url.searchParams.get("slug") || "";
      if (!isSlug(slug)) return send(res, 400, { error: "slug" });
      try { return send(res, 200, { ...(await ask({ cmd: "openings", slug })), job: jobView(jobs.get(`openings-${slug}`) || null) }); } catch (e) { return refuse(e); }
    }
    if (url.pathname === "/api/openings" && req.method === "POST") {
      const b = await body(req);
      if (!isSlug(b.slug)) return send(res, 400, { error: "slug" });
      let now;
      try { now = await ask({ cmd: "openings", slug: b.slug }); } catch (e) { return refuse(e); }
      if (now.cannot) return send(res, 409, { error: now.cannot });
      return send(res, 200, jobView(startRender(`openings-${b.slug}`, "openings")));
    }
    if (url.pathname === "/api/openings/pick" && req.method === "POST") {
      /* A person's press. A reel nobody approved yet takes the opening and is made again in every size; an approved one goes
         the way of its versions (py/studio/versions.py use): this press is its approval, and its bookings follow. */
      const b = await body(req);
      if (!isSlug(b.slug) || !Number.isInteger(b.n) || b.n < 1) return send(res, 400, { error: "slug and n" });
      diskGuard();
      const key = `ver-${b.slug}`;
      if (jobs.get(key)?.status === "running") return send(res, 409, { error: "That reel's version is being changed now." });
      try {
        const got = await ask({ cmd: "openings", action: "pick", slug: b.slug, n: b.n });
        const job = got.use ? startTask(key, "versions", ["versions", "use", "--slug", b.slug, "--n", String(b.n)]) : got.render ? startRender(b.slug, "build", { fresh: true, unlessApproved: true }) : null;
        return send(res, 200, { ...got, job: jobView(job) });
      } catch (e) { return refuse(e); }
    }
    if (url.pathname === "/api/openings/zip" && req.method === "GET") {
      const slug = url.searchParams.get("slug") || "";
      if (!isSlug(slug)) return send(res, 400, { error: "slug" });
      try {
        const { file } = await ask({ cmd: "openings", action: "zip", slug });
        res.setHeader("content-disposition", `attachment; filename="${slug}-openings.zip"`);
        return sendFile(req, res, file);
      } catch (e) { return refuse(e); }
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
