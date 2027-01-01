/**
 * FILE: server/routes/settings.mjs
 * PURPOSE: Settings: the networks of this project and switching one on or off, the playbooks, and the AI keys, limits and
 *          research key a person saves.
 * OVERVIEW: settingsRoutes(use) takes what the routes need from server/review.mjs and returns handle(req, res, url): true when it
 *           answered the request, false when the path is not one of these.
 * USAGE: an entry in ROUTES, server/review.mjs (after the host, origin and token rules: never call it before them)
 * NOTES: A key is checked, written to .env and never sent back.
 */
import { chmodSync, existsSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME_NETS, NO_CHROME, READ_NETS } from "../autoplan.mjs";
import { ownDir } from "../own.mjs";
import { NET_RX } from "../trust.mjs";

/* .env holds keys: on macOS and Linux only its owner may read it, also when it was there before. */
export const writePrivate = (/** @type {string} */ p, /** @type {string} */ text) => {
  const to = existsSync(p) ? realpathSync(p) : p, part = `${to}.part`;  // in one step: a full disk or a power cut leaves the old keys
  try { rmSync(part, { force: true }); writeFileSync(part, text, { mode: 0o600 }); renameSync(part, to); }
  catch (e) { rmSync(part, { force: true }); if (/** @type {any} */ (e).code === "ENOSPC") throw e; writeFileSync(to, text, { mode: 0o600 }); }  // open in an editor, or one file mounted into a container
  try { chmodSync(to, 0o600); } catch { /* a disk without permissions (FAT, some network mounts): the key is saved */ }
};

/** The zone saved since the start. It counts from the restart that follows, so until then a page or an undo that asks must read it here. */
export let zoneKept = "";

/** Keep a project's time zone: with the project, or for the first one in .env. The studio reads it when it starts.
 *  @param {string} tz @param {{ROOT: string, ACTIVE_WS: any, readWorkspaces: () => any, writeWorkspaces: (w: any) => void}} use */
export function keepTimeZone(tz, { ROOT, ACTIVE_WS, readWorkspaces, writeWorkspaces }) {
  if (!process.env.STUDIO_TZ) zoneKept = tz;  // set outside the studio, that one goes on counting
  if (ACTIVE_WS) {
    const w = readWorkspaces(), it = w.list.find((/** @type {any} */ x) => x.id === ACTIVE_WS.id);
    if (it) { it.env = { ...(it.env || {}), STUDIO_TZ: tz }; writeWorkspaces(w); }
    return;
  }
  const p = join(ownDir(ROOT), ".env"), lines = existsSync(p) ? readFileSync(p, "utf8").split(/\r?\n/) : [];
  const i = lines.findIndex((l) => /^\s*STUDIO_TZ\s*=/.test(l));
  if (i >= 0) lines[i] = `STUDIO_TZ=${tz}`; else lines.push(`STUDIO_TZ=${tz}`);
  writePrivate(p, lines.join("\n").replace(/\n*$/, "\n"));
}

/** @param {Record<string, any>} use */
export function settingsRoutes(use) {
  const { ROOT, readWorkspaces, writeWorkspaces, ACTIVE_WS, channelsView, chromeRefusal, setNetwork, research, AI_SETTINGS, AI_PROVIDER_RX,
    syncLlmEnv, ai, restartSelf, send, body } = use;
  async function answer(/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) {
    if (req.method === "GET" && url.pathname === "/api/channels") {
      return send(res, 200, channelsView());
    }
    /* Per-network playbooks (shared/playbooks.json, from docs/research/2026-11-09-channel-playbooks.md):
       format, caption, hashtags, best time, profile and comment rules, shown on Accounts and in the post panel. */
    if (req.method === "GET" && url.pathname === "/api/playbooks") {
      try { return send(res, 200, JSON.parse(readFileSync(join(ROOT, "shared", "playbooks.json"), "utf8"))); }
      catch { return send(res, 200, { playbooks: [] }); }
    }
    if (req.method === "POST" && url.pathname === "/api/channels/set") {
      const b = await body(req);
      if (!NET_RX.test(b.id || "") || !channelsView().channels.some((c) => c.id === b.id)) return send(res, 400, { error: "network id" });
      if (b.trial !== undefined && (b.id !== "instagram" || (b.trial !== null && typeof b.trial !== "boolean"))) return send(res, 400, { error: "trial: true, false or null, for instagram only" });
      if (b.chrome !== undefined && (typeof b.chrome !== "boolean" || ![...CHROME_NETS, ...NO_CHROME].includes(b.id))) return send(res, 400, { error: `chrome: true or false, for ${CHROME_NETS.join(", ")} only` });
      if (b.chrome === true && NO_CHROME.includes(b.id)) return send(res, 409, { error: chromeRefusal(b.id) });
      if (b.reads !== undefined && (typeof b.reads !== "boolean" || !READ_NETS.includes(b.id))) return send(res, 400, { error: `reads: true or false, for ${READ_NETS.join(", ")} only` });
      if (b.friends !== undefined && (b.id !== "line-oa" || !Number.isInteger(b.friends) || b.friends < 0 || b.friends > 10_000_000)) return send(res, 400, { error: "friends: a whole number, for line-oa only" });
      setNetwork(b.id, { on: typeof b.on === "boolean" ? b.on : undefined, account: typeof b.account === "string" ? b.account : undefined, trial: b.trial, chrome: b.chrome, friends: b.friends, reads: b.reads });
      return send(res, 200, channelsView());
    }
    if (req.method === "POST" && url.pathname === "/api/settings") {
      // Plain settings from Settings › Overview, written where this project keeps them (no .env editing by hand).
      const b = await body(req);
      /* The Firecrawl key (Settings › AI): checked with Firecrawl's free credit call, then upserted into the
         studio's .env (every project shares it). Never echoed back. "" removes it. No restart: research reads .env each time. */
      let researchView = null;
      // The PageSpeed Insights key (Research › For your website › Page speed): Google's own free API key, one .env line.
      if (b.pagespeed_key !== undefined) {
        if (typeof b.pagespeed_key !== "string" || b.pagespeed_key.length > 200 || /[^A-Za-z0-9_-]/.test(b.pagespeed_key.trim())) return send(res, 400, { error: "Paste the API key Google shows (letters, digits, - and _).", code: "bad_key" });
        const pk = b.pagespeed_key.trim(), p = join(ownDir(ROOT), ".env"), lines = existsSync(p) ? readFileSync(p, "utf8").split(/\r?\n/) : [];
        const i = lines.findIndex((l) => /^\s*PAGESPEED_API_KEY\s*=/.test(l));
        if (!pk) { if (i >= 0) lines.splice(i, 1); } else if (i >= 0) lines[i] = `PAGESPEED_API_KEY=${pk}`; else lines.push(`PAGESPEED_API_KEY=${pk}`);
        writePrivate(p, lines.join("\n").replace(/\n*$/, "\n"));
        // py/studio/website.py reads .env on each check: no restart.
        if (b.firecrawl_key === undefined && b.tz === undefined && !AI_SETTINGS.some((k) => b[k] !== undefined)) return send(res, 200, { ok: true, pagespeed: !!pk });
      }
      if (b.firecrawl_key !== undefined) {
        if (typeof b.firecrawl_key !== "string" || b.firecrawl_key.length > 300) return send(res, 400, { error: "Paste the Firecrawl key as text.", code: "bad_key" });
        const fk = b.firecrawl_key.replace(/[\r\n\0]/g, "").trim();  // one .env line: a line break must never add another setting
        let checked = null;
        if (fk) {
          try { checked = await research("check-key", { key: fk }); }
          catch (e) { return send(res, e.status || 400, { error: e.message, code: e.code || "bad_key" }); }
        }
        const p = join(ownDir(ROOT), ".env"), lines = existsSync(p) ? readFileSync(p, "utf8").split(/\r?\n/) : [];
        const i = lines.findIndex((l) => /^\s*FIRECRAWL_API_KEY\s*=/.test(l));
        if (!fk) { if (i >= 0) lines.splice(i, 1); }
        else if (i >= 0) lines[i] = `FIRECRAWL_API_KEY=${fk}`;
        else lines.push(`FIRECRAWL_API_KEY=${fk}`);
        writePrivate(p, lines.join("\n").replace(/\n*$/, "\n"));
        // The key in .env wins; one this computer has for other programs counts only after a yes (py/studio/config.py computer_keys_ok), so this takes effect at once.
        researchView = { ready: !!fk || !!(await research("status").catch(() => null))?.ready, credits: checked?.credits || null };
        if (b.tz === undefined && !AI_SETTINGS.some((k) => b[k] !== undefined)) return send(res, 200, { ok: true, research: researchView });
      }
      /* AI keys (Settings › AI): each checked with the provider's free call, then upserted into the studio's .env by
         py/studio/ai.py under the name the AI tools read (fal_key -> FAL_KEY, together_key -> TOGETHER_API_KEY,
         openrouter_key -> OPENROUTER_API_KEY_PARKED, which keeps the old paid tagging off). Never echoed; "" removes
         it; a wrong key leaves .env untouched. Caps: ai_reel_cap_usd / ai_total_cap_usd in US dollars. No restart.
         keys: {provider: key} for any provider in the registry (shared/ai-providers.json), saved under its keyEnv. */
      if (AI_SETTINGS.some((k) => b[k] !== undefined)) {
        const saved = {};
        let computer = null;
        try {
          for (const [field, provider] of [["fal_key", "fal"], ["openrouter_key", "openrouter"], ["together_key", "together"]]) {
            if (b[field] === undefined) continue;
            if (typeof b[field] !== "string" || b[field].length > 400) return send(res, 400, { error: `Paste the ${provider} key as text.`, code: "bad_key", field });
            saved[field] = await ai("save-key", { provider, key: b[field].trim() });
          }
          if (b.keys !== undefined) {
            if (!b.keys || typeof b.keys !== "object" || Array.isArray(b.keys) || Object.keys(b.keys).length > 20)
              return send(res, 400, { error: "keys: {provider: key}, for example {\"elevenlabs\": \"sk_…\"}.", code: "bad_input", field: "keys" });
            for (const [provider, key] of Object.entries(b.keys)) {
              if (!AI_PROVIDER_RX.test(provider)) return send(res, 400, { error: "keys: provider ids from /api/ai/providers.", code: "bad_input", field: "keys" });
              if (typeof key !== "string" || key.length > 400) return send(res, 400, { error: `Paste the ${provider} key as text.`, code: "bad_key", field: `keys.${provider}` });
              saved[`keys.${provider}`] = await ai("save-key", { provider, key: key.trim() });
            }
          }
          // {computer_keys: true}: also use the keys other programs set on this computer; false: leave them alone.
          if (b.computer_keys !== undefined) {
            if (typeof b.computer_keys !== "boolean") return send(res, 400, { error: "computer_keys: true or false.", code: "bad_input", field: "computer_keys" });
            computer = await ai("computer-keys", { on: b.computer_keys });
          }
          if (b.llm !== undefined) {
            const l = b.llm;
            if (!l || typeof l !== "object" || Array.isArray(l) || Object.values(l).some((v) => v !== undefined && (typeof v !== "string" || v.length > 400)))
              return send(res, 400, { error: "Your model server: an address, a model name, and optionally a vision model and a key, as text.", code: "bad_input", field: "llm" });
            saved.llm = await ai("save-llm", { base_url: l.base_url || "", model: l.model || "", vision_model: l.vision_model || "", ...(l.api_key !== undefined ? { api_key: l.api_key } : {}) });
            syncLlmEnv();
          }
          if (b.ai_reel_cap_usd !== undefined || b.ai_total_cap_usd !== undefined || b.daily_usd_budget !== undefined) {
            saved.caps = await ai("save-caps", { ai_reel_cap_usd: b.ai_reel_cap_usd, ai_total_cap_usd: b.ai_total_cap_usd, daily_usd_budget: b.daily_usd_budget });
          }
        } catch (e) { return send(res, e.status || 400, { error: e.message, code: e.code || "bad_key", saved }); }
        const status = await ai("status").catch(() => null);
        const view = { saved: Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, k === "caps" ? v.saved : { saved: v.saved, removed: v.removed }])),
          keys: status?.keys || null, computerKeys: computer || status?.computerKeys || null, caps: status?.caps || null, ownLlm: status?.ownLlm ?? null, ...(saved.llm?.models ? { models: saved.llm.models } : {}) };
        if (b.tz === undefined) return send(res, 200, { ok: true, ai: view, ...(researchView ? { research: researchView } : {}) });
      }
      const tz = String(b.tz || "").trim();
      try { if (!tz) throw 0; new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { return send(res, 400, { error: "Pick a time zone from the list, for example Asia/Tokyo." }); }
      keepTimeZone(tz, { ROOT, ACTIVE_WS, readWorkspaces, writeWorkspaces });
      if (process.env.STUDIO_TZ) return send(res, 200, { ok: true, note: "Saved. This computer also sets STUDIO_TZ itself, which still wins." });
      send(res, 200, { ok: true, restarting: true });
      return setTimeout(() => restartSelf(), 300);
    }
    return false;
  }
  return async (/** @type {any} */ req, /** @type {any} */ res, /** @type {URL} */ url) => (await answer(req, res, url)) !== false;
}
