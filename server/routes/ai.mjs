/**
 * FILE: server/routes/ai.mjs
 * PURPOSE: The AI services (py/studio/ai.py, docs/ai-api.md): what each one says is left, providers and models, your own model server,
 *          voices, the backups when a service runs out, the workflow page, prices first, a run, and the video reviewer.
 * OVERVIEW: aiRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: The keys themselves are saved by POST /api/settings; nothing here sends one back.
 */

/** @param {Record<string, any>} use */
export function aiRoutes(use) {
  const { pvParse, pvRun, AI_PROVIDER_RX, AI_CAPABILITIES, aiSelectInput, ai, aiInput, startAi, diskGuard, tickProblems, jobView, send, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    /* ---------- AI assist (fal.ai, OpenRouter, Together): opt-in, priced first, inside the caps (docs/ai-api.md) ---------- */
    /* What each AI service says is left on its key, next to what the studio spent with it (read-only; cached 10 min). */
    if (req.method === "GET" && url.pathname === "/api/ai/credits") {
      try { return send(res, 200, await ai("credits", { fresh: url.searchParams.get("fresh") === "1" })); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* Your own model server (py/studio/ai.py save_llm): presets for the Settings form and what is set now (never the key). */
    if (req.method === "GET" && url.pathname === "/api/ai/llm") {
      try { return send(res, 200, await ai("llm-presets")); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* The provider registry for Settings › General & AI: capabilities with this project's choice, providers (key saved or not, never
       the key), models with licence, risk and price (py/studio/ai.py providers_view; docs/ai-api.md). */
    if (req.method === "GET" && url.pathname === "/api/ai/providers") {
      try { return send(res, 200, await ai("providers")); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* One capability's provider and model (and voice) for this project, saved in <data>/workflow.json. */
    if (req.method === "POST" && url.pathname === "/api/ai/select") {
      try { return send(res, 200, await ai("select", aiSelectInput(await body(req)))); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* A price you entered for a model the provider and the registry give no price for ({provider, model, usd, unit}). */
    if (req.method === "POST" && url.pathname === "/api/ai/price") {
      try {
        const b = await body(req);
        if (typeof b.provider !== "string" || !AI_PROVIDER_RX.test(b.provider)) return send(res, 400, { error: "provider: a provider id from /api/ai/providers.", code: "bad_input" });
        if (typeof b.model !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,199}$/.test(b.model)) return send(res, 400, { error: "model: a model id from /api/ai/providers.", code: "bad_input" });
        if (b.usd !== null && (typeof b.usd !== "number" || !Number.isFinite(b.usd))) return send(res, 400, { error: "usd: a number of US dollars, or null to remove it.", code: "bad_input" });
        if (b.usd !== null && typeof b.unit !== "string") return send(res, 400, { error: "unit: what the price is per (see units in /api/ai/providers).", code: "bad_input" });
        return send(res, 200, await ai("save-price", { provider: b.provider, model: b.model, usd: b.usd, ...(b.usd !== null ? { unit: b.unit } : {}) }));
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* The voices a provider offers the saved key (ElevenLabs), for the voice block's picker. */
    if (req.method === "GET" && url.pathname === "/api/ai/voices") {
      try {
        const provider = url.searchParams.get("provider") || "elevenlabs";
        if (!AI_PROVIDER_RX.test(provider)) return send(res, 400, { error: "provider: a provider id from /api/ai/providers.", code: "bad_input" });
        const input = { provider };
        for (const k of ["search", "next"]) { const v = url.searchParams.get(k); if (v) input[k] = v.slice(0, 200); }
        return send(res, 200, await ai("voices", input));
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* ---------- When a service runs out (py/studio/fallback.py, docs/ai-api.md) ----------
       GET /api/ai/health: each service's health (OK, out of credit until …, key problem), each block's backup list and
       what it runs on now, and the problems for Needs you. POST /api/ai/fallback: the master switch, the max price rise,
       one block's auto-switch or its backup list. POST /api/ai/health/reset: "Try X again" ({provider} or {all: true}). */
    if (req.method === "GET" && url.pathname === "/api/ai/health") {
      try { return send(res, 200, await ai("health")); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/ai/fallback") {
      try {
        const b = await body(req), input = {};
        const bad = (msg) => send(res, 400, { error: msg, code: "bad_input" });
        if (b.on !== undefined) { if (typeof b.on !== "boolean") return bad("on: true or false (the master switch)."); input.on = b.on; }
        if (b.maxRise !== undefined) { if (typeof b.maxRise !== "number" || !Number.isFinite(b.maxRise)) return bad("maxRise: a number from 1 to 10."); input.maxRise = b.maxRise; }
        if (b.capability !== undefined) { if (!AI_CAPABILITIES.includes(b.capability)) return bad(`capability: one of ${AI_CAPABILITIES.join(", ")}.`); input.capability = b.capability; }
        if (b.auto !== undefined) { if (typeof b.auto !== "boolean") return bad("auto: true or false."); input.auto = b.auto; }
        if (b.chain !== undefined) {
          if (b.chain !== null && (!Array.isArray(b.chain) || b.chain.length > 8)) return bad("chain: up to 8 {provider, model} backups, or null for the automatic list.");
          input.chain = b.chain === null ? null : [];
          for (const x of b.chain || []) {
            if (!x || typeof x.provider !== "string" || !AI_PROVIDER_RX.test(x.provider) || typeof x.model !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,199}$/.test(x.model)) return bad("chain: each backup is {provider, model} from /api/ai/providers.");
            if (x.voice !== undefined && x.voice !== null && (typeof x.voice !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(x.voice))) return bad("voice: a voice id from /api/ai/voices.");
            input.chain.push({ provider: x.provider, model: x.model, ...(x.voice ? { voice: x.voice } : {}), ...(x.acceptRisk === true ? { acceptRisk: true } : {}) });
          }
        }
        const out = await ai("fallback", input);
        tickProblems().catch(() => {});
        return send(res, 200, out);
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/ai/health/reset") {
      try {
        const b = await body(req);
        if (b.all !== true && (typeof b.provider !== "string" || !AI_PROVIDER_RX.test(b.provider))) return send(res, 400, { error: "provider: a provider id from /api/ai/providers, or all: true.", code: "bad_input" });
        const out = await ai("health-reset", b.all === true ? { all: true } : { provider: b.provider });
        tickProblems().catch(() => {});
        return send(res, 200, out);
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* POST /api/ai/health/mark {provider}: "It's out of credit", said by hand for a key that cannot read its balance
       (fal without billing access); marks it out like a failed paid call (py/studio/fallback.py mark_out). */
    if (req.method === "POST" && url.pathname === "/api/ai/health/mark") {
      try {
        const b = await body(req);
        if (typeof b.provider !== "string" || !AI_PROVIDER_RX.test(b.provider)) return send(res, 400, { error: "provider: a provider id from /api/ai/providers.", code: "bad_input" });
        const out = await ai("health-mark", { provider: b.provider });
        tickProblems().catch(() => {});
        return send(res, 200, out);
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    /* ---------- batch D: the Workflow page (py/studio/workflow.py, docs/ai-api.md) ----------
       GET: every block of the pipeline (on/off, service, local or cloud, cost per reel) and the templates in
       shared/workflows with a preview diff and cost. Apply writes <data>/workflow.json only with confirm: true, after a
       backup that Undo puts back. /api/ai/spend: this month's AI spend by capability and provider from the ledger. */
    if (req.method === "GET" && url.pathname === "/api/workflow") {
      try { return send(res, 200, await ai("workflow")); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/workflow/apply") {
      try {
        const b = await body(req);
        if (typeof b.template !== "string" || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(b.template)) return send(res, 400, { error: "template: a template id from /api/workflow.", code: "bad_input" });
        return send(res, 200, await ai("workflow-apply", { template: b.template, confirm: b.confirm === true }));
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/workflow/undo") {
      try { await body(req); return send(res, 200, await ai("workflow-undo")); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "GET" && url.pathname === "/api/ai/spend") {
      try {
        const month = url.searchParams.get("month");
        if (month && !/^\d{4}-\d{2}$/.test(month)) return send(res, 400, { error: "month: YYYY-MM.", code: "bad_input" });
        return send(res, 200, await ai("spend-month", month ? { month } : {}));
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "GET" && url.pathname === "/api/ai") {
      try { return send(res, 200, await ai("status")); }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/ai/estimate") {
      try {
        const b = await body(req);
        // A product video (pv-<kit>--<preset>): only the reviewer, priced the same way, inside the same limits.
        if (pvParse(b.slug)) return send(res, 200, await pvRun("estimate", { slug: b.slug, tools: aiInput(b).tools }));
        return send(res, 200, await ai("estimate", aiInput(b)));
      }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/ai/run") {
      try {
        const b = await body(req);
        if (pvParse(b.slug)) return send(res, 400, { error: "A product video takes only the reviewer (ai_review); its render uses no AI.", code: "bad_input" });
        const input = aiInput(b);
        // Priced and checked against the caps here, so a refusal comes back at once instead of as a failed job.
        const est = await ai("estimate", input);
        if (!est.fits) return send(res, 402, { error: est.refusal, code: "cap", estimate: est });
        if (b.render) diskGuard();
        return send(res, 200, { job: jobView(startAi(input, b.render === true)), estimate: est });
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "GET" && url.pathname === "/api/ai/review") {
      try {
        const slug = url.searchParams.get("slug");
        if (pvParse(slug)) return send(res, 200, await pvRun("last-review", { slug }));
        return send(res, 200, await ai("last-review", aiInput({ slug }, { needTools: false })));
      }
      catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    if (req.method === "POST" && url.pathname === "/api/ai/review") {
      try {
        const b = await body(req);
        const input = aiInput(b, { needTools: false });
        if (b.fresh === true) input.fresh = true;
        if (pvParse(b.slug)) return send(res, 200, await pvRun("review", input));
        return send(res, 200, await ai("review", input));
      } catch (e) { return send(res, e.status || 500, { error: e.message, code: e.code || "error" }); }
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
