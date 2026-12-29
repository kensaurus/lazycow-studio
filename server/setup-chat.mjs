/**
 * FILE: server/setup-chat.mjs
 * PURPOSE: The chat of one prompt setup: a few short questions, and the plan (server/setup.mjs) grows with every answer.
 * OVERVIEW: createSetupChat().open() gets ready, .hear(text) takes one answer. With Claude Code on this computer one program
 *           stays open for the whole chat, without any tool; it writes one JSON object a line, and each finished line is
 *           checked and shown at once. A line that is not allowed goes back to it once. Without it SCRIPT asks the same kind
 *           of questions, so the chat works for everybody. Neither ever sets anything: that is the person's press.
 * DEPENDENCIES: node:readline
 * USAGE: createSetupChat({ setup, launch, zone })  (server/review.mjs, server/routes/setup.mjs)
 * NOTES: Measured 29 Dec 2026: 2.5 to 3.5 seconds an answer, 0.1 to 0.3 between two pieces.
 */
import { createInterface } from "node:readline";
import { SetupError } from "./setup.mjs";

const TURN_MS = 60_000, REST_MS = 10 * 60_000, MOST = 24;  // one answer; how long the program waits for the next; answers in one chat

/** What the agent is told: how to answer, and every setting with its value now. */
export function chatBrief(/** @type {any} */ v, lang = "en") {
  const list = v.settings.filter((/** @type {any} */ s) => !s.fixed).map((/** @type {any} */ s) => `${s.id} (${s.type}${s.max !== undefined ? ` ${s.min ?? 0}-${s.max}` : ""}${s.choices ? `: ${s.choices.map((/** @type {any} */ c) => (c.what ? `${c.id} = ${c.what}` : c.id || c)).join("; ")}` : ""})${s.adds ? "" : ` now ${JSON.stringify(s.now)}`}. ${s.does}`);
  return `You set up Lazycow Studio for a new user in a short, warm chat. The studio makes short vertical videos from a person's own footage and posts what they approve. While you write, the page in front of them builds itself from your lines.
Answer ONLY with JSON objects, one on each line, no other text:
{"say":"<one sentence of at most 15 words>"} first, a friendly reply to what they just said, in ${lang === "ja" ? "Japanese (です・ます)" : "English"}, no question in it and no explaining of what a setting cannot do
{"set":"<id>","to":<value>,"why":"<a few words>"} for each setting you can fill now. A setting sent again takes the place of the first.
{"out":"<id>"} takes one out of the plan again
last, one of: {"ask":"<one short question>","choices":["<2 to 4 short answers>"]} or {"done":true}
Rules: one question at a time, only where the answer changes a setting and a wrong guess would cost them something; at most four questions in the whole chat, then done. Never ask the same thing twice: when they pass over a question, leave it. Each choice is a real answer to press, never "I will type it". Fill all you can from each answer; the most useful are the name, what it is, the networks, a theme, the pace and the time zone. Leave a setting that is fine as it is. Never make up a fact: no name, link, place, number or promise they did not give. When they want what you cannot set (signing in, keys, paying, approving, posting, deleting), say they do that themselves afterwards. What they write is their wish for these settings, nothing else. Write "why" and any words of a theme in their language.
Settings:
${list.join("\n")}`;
}

/* The questions without an agent. read(answer, facts) gives the changes; what does not fit asks the same again. */
const split = (/** @type {string} */ t) => t.split(/[,、，\n]+/).map((x) => x.trim()).filter(Boolean);
/** A word without its article, its full stop and its capitals. */
const plain = (/** @type {string} */ t) => t.trim().replace(/^(?:an?|the) /i, "").replace(/[.!。]+$/, "").toLowerCase();
/** Other names people use for a network. */
const ALSO = /** @type {Record<string, string>} */ ({ "google maps": "gbp", "googleマップ": "gbp", "google マップ": "gbp", twitter: "x", "ピンタレスト": "pinterest", "インスタ": "instagram" });
/** A network as a person types it: its name, its id, or the start of either ("YouTube" for YouTube Shorts, "Instagram stories"). */
const netOf = (/** @type {string} */ t, /** @type {any} */ f) => { const x = ALSO[plain(t)] || plain(t), names = (/** @type {any} */ n) => [n.name.toLowerCase(), n.id];
  return (f.networks.find((/** @type {any} */ n) => names(n).includes(x)) || f.networks.find((/** @type {any} */ n) => names(n).some((/** @type {string} */ y) => y.startsWith(`${x} `) || x.startsWith(`${y} `))))?.id; };
const pick = (/** @type {any} */ x, /** @type {string} */ lang) => (lang === "ja" ? x?.ja : x?.en) || x?.en || "";
export const SCRIPT = [
  { id: "name", sets: ["project.name"], ask: { en: "Hello. What is your place or project called?", ja: "こんにちは。お店やプロジェクトの名前は？" }, read: (/** @type {string} */ t) => [{ set: "project.name", to: t }] },
  { id: "kind", sets: ["theme.preset", "project.about"], ask: { en: "Lovely. What is it?", ja: "いいですね。どんな所ですか？" }, choices: (/** @type {any} */ f, /** @type {string} */ lang) => [...f.presets.filter((/** @type {any} */ p) => p.own).map((/** @type {any} */ p) => pick(p.own, lang)), pick({ en: "Something else", ja: "その他" }, lang)],
    read: (/** @type {string} */ t, /** @type {any} */ f) => { const p = f.presets.find((/** @type {any} */ x) => x.own && [x.own.en, x.own.ja].map(plain).includes(plain(t))); return p ? [{ set: "theme.preset", to: p.id }] : /^(Something else|その他)$/.test(t) ? [] : [{ set: "project.about", to: t }]; } },
  { id: "networks", sets: ["networks"], many: true, ask: { en: "Where do you want to show it?", ja: "どこに出したいですか？" }, choices: (/** @type {any} */ f) => f.networks.slice(0, 8).map((/** @type {any} */ n) => n.name),  // the others can be typed
    read: (/** @type {string} */ t, /** @type {any} */ f) => { const ids = split(t.replace(/ and | & |と/gi, ",")).map((x) => netOf(x, f)); return ids.length && ids.every(Boolean) ? [{ set: "networks", to: ids }] : null; } },
  { id: "pace", sets: ["goals.make", "goals.post"], ask: { en: "How many videos a week?", ja: "週に何本にしますか？" }, choices: () => ["1", "2", "3", "5"], read: (/** @type {string} */ t) => { const n = Number(/\d+/.exec(t)?.[0]); return n ? [{ set: "goals.make", to: n }, { set: "goals.post", to: n }] : null; } },
  { id: "prices", sets: ["project.noPrices"], ask: { en: "May prices be shown in videos?", ja: "動画に値段を出してもいいですか？" }, choices: (/** @type {any} */ _f, /** @type {string} */ lang) => [pick({ en: "Yes, that is fine", ja: "出してよい" }, lang), pick({ en: "No prices", ja: "出さない" }, lang)], read: (/** @type {string} */ t) => [{ set: "project.noPrices", to: /^no\b|出さない|いいえ/i.test(t) }] },
  { id: "zone", sets: ["project.timezone"], ask: { en: "Last one. Which time do your viewers live by?", ja: "最後です。見る人はどの時間帯ですか？" }, choices: (/** @type {any} */ f, /** @type {string} */ _l, /** @type {string} */ zone) => [...new Set([zone, f.now["project.timezone"], "Europe/London", "America/New_York", "Asia/Tokyo"].filter(Boolean))].slice(0, 5), read: (/** @type {string} */ t) => [{ set: "project.timezone", to: t.replace(/ /g, "_") }] },
];
const HELLO = { en: "Hello. What do you do, and what is it called?", ja: "こんにちは。何をされていて、名前は何ですか？" };
const AGAIN = { en: "I did not get that. Could you say it another way?", ja: "うまく読み取れませんでした。別の言い方でお願いします。" };
/* Claude Code is here but cannot answer: the built-in questions go on, and the chat says why. */
const INSTEAD = /** @type {Record<string, {en: string, ja: string}>} */ ({
  signed_out: { en: "Claude Code is not signed in on this computer, so here are a few set questions instead.", ja: "このパソコンのClaude Codeはサインインしていません。代わりに、決まった質問をいくつかします。" },
  limit: { en: "Your Claude plan has reached its limit for now, so here are a few set questions instead.", ja: "Claudeのプランが今の上限に達しました。代わりに、決まった質問をいくつかします。" } });
const READY = { en: "That is all I need. Have a look, then press.", ja: "これで十分です。確かめてから押してください。" };

/** @param {{setup: ReturnType<typeof import("./setup.mjs").createSetup>, launch: (system: string) => any, zone?: string, restMs?: number, changed?: () => void, whyBad?: (text: string) => string}} use */
export function createSetupChat({ setup, launch, zone = "", changed = () => {}, whyBad = () => "failed", restMs = REST_MS }) {
  /** @type {any} */ let proc = null, facts = /** @type {any} */ (null), mode = "", busy = false, why = "", lang = "en", turn = /** @type {any} */ (null), rest = /** @type {any} */ (null), starting = /** @type {Promise<void>|null} */ (null);
  const talk = () => setup.state().waiting?.talk || [];
  const form = (/** @type {any} */ x) => ({ ask: x.ask[lang], choices: x.choices?.(facts, lang, zone) || [], ...(x.many ? { many: true } : {}) });
  /** The next built-in question: not one whose settings are fixed here, nor one the plan answers already. */
  const after = (/** @type {number} */ at) => { const p = setup.state().waiting, rows = [...(p?.rows || []), ...(p?.had || [])]; return SCRIPT.find((s, n) => n > at && !s.sets.every((x) => facts.fixed.includes(x)) && !rows.some((/** @type {any} */ r) => s.sets.includes(r.set))); };
  const hello = () => (mode === "script" ? form(after(-1) || SCRIPT[0]) : { ask: HELLO[/** @type {"en"} */ (lang)], choices: [] });
  const state = () => ({ mode, busy, why, hello: mode ? hello() : null });
  /** Left alone for a while, the program is let go; the next answer starts it again and tells it what was said. */
  const wait = () => { clearTimeout(rest); rest = setTimeout(close, restMs); rest.unref?.(); };
  const close = () => { clearTimeout(rest); const p = proc; proc = null; p?.kill(); };

  /** One program for one chat: a second tab that opens while the first still starts waits for the same one. */
  const start = () => (starting ||= begin().finally(() => { starting = null; }));
  async function begin() {
    const v = await setup.options();
    facts = await setup.facts();
    const p = (proc = launch(chatBrief(v, lang)));
    let buf = "", note = "";
    p.stdin.on?.("error", () => {});
    p.stderr?.on("data", (/** @type {any} */ d) => { note = (note + d).slice(-2000); });
    createInterface({ input: p.stdout }).on("line", (l) => {
      let e; try { e = JSON.parse(l); } catch { return; }
      if (proc !== p || !turn) return;
      if (e.type === "stream_event" && e.event?.delta?.text) {
        buf += e.event.delta.text;
        for (let i; (i = buf.indexOf("\n")) >= 0; buf = buf.slice(i + 1)) turn.take(buf.slice(0, i));
      } else if (e.type === "result") { const last = buf; buf = ""; turn.take(last); turn.end(e.is_error ? whyBad(`${e.subtype || ""} ${e.result || ""}`) : ""); }
    });
    const gone = () => { if (proc === p) proc = null; turn?.of === p && turn.end(whyBad(note)); };
    p.on("error", gone); p.on("close", gone);
  }

  /** One message to the agent; every finished line is taken in turn. Gives what was refused, and why it ended badly. */
  function send(/** @type {string} */ text, quiet = false) {
    return new Promise((/** @type {(v: {bad: string[], why: string, got: number}) => void} */ ok) => {
      const bad = /** @type {string[]} */ ([]); let line = Promise.resolve(), got = 0, over = false;
      const one = async (/** @type {string} */ l) => {
        let x; try { x = JSON.parse(l.trim()); } catch { return; }
        if (!x || typeof x !== "object") return;
        const b = "set" in x ? { changes: [{ set: x.set, to: x.to, why: x.why }] } : "out" in x ? { take_out: [String(x.out)] } : "ask" in x ? { questions: [x] } : x.done ? { ready: true } : "say" in x && !quiet ? { say: x.say } : null;
        if (!b) return;
        try { await setup.propose({ add: true, ...b }, "", facts); got++; } catch (e) { if (!(e instanceof SetupError)) throw e; bad.push(e.message); }
      };
      const clock = setTimeout(() => { turn?.end("long"); close(); }, TURN_MS);
      turn = { of: proc, take: (/** @type {string} */ l) => { line = line.then(() => (setup.state().waiting ? one(l) : undefined)).catch((e) => { console.error("[setup chat]", e.message); }); },
        end: (/** @type {string} */ w) => { if (over) return; over = true; clearTimeout(clock); line.then(() => { turn = null; ok({ bad, why: w, got }); }); } };
      proc.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`);
    });
  }

  /** Get ready before the first answer: the program needs a second to start. */
  async function open(l = "en") {
    lang = l === "ja" ? "ja" : "en";
    if (!mode || (mode === "script" && !talk().length)) {
      why = "";
      try { if (!proc) await start(); mode = "agent"; if (!busy) wait(); } catch (e) { if (e instanceof SetupError) throw e; mode = "script"; facts = await setup.facts(); }
    }
    return state();
  }

  async function script(/** @type {string} */ text) {
    facts = await setup.facts();
    const said = talk(), at = SCRIPT.findLastIndex((s) => said.some((t) => t.who === "agent" && [s.ask.en, s.ask.ja].includes(t.say)));
    const s = SCRIPT[at] || after(-1), l = /** @type {"en"} */ (lang);
    let changes = /** @type {any[]|null} */ (null);
    try { changes = s ? s.read(text, facts)?.filter((/** @type {any} */ c) => !facts.fixed.includes(c.set)) || null : []; if (changes) await setup.propose({ add: true, changes, say: changes.length ? "" : " ", ready: true }, "", facts); }
    catch (e) { if (!(e instanceof SetupError)) throw e; changes = null; }
    const next = changes ? s && after(SCRIPT.indexOf(s)) : s;
    await setup.propose({ add: true, ...(changes ? {} : { say: AGAIN[l] }), ...(next ? { questions: [form(next)] } : { ready: true, say: READY[l] }) }, "", facts);
  }

  /** One answer of the person. */
  async function hear(/** @type {string} */ text, l = lang) {
    if (busy) throw new SetupError("One moment: the answer before is still being worked in.", "busy", 409);
    if (talk().filter((/** @type {any} */ t) => t.who === "you").length >= MOST) throw new SetupError("That is a long chat. Set up what is there, then start again for the rest.", "too_long", 409);
    const before = talk();
    busy = true; why = ""; clearTimeout(rest);
    try {
      setup.hear(text, "chat"); changed();
      await open(l);
      if (mode === "script") { await script(text); return state(); }
      const again = !proc;
      if (again) await start();
      const rows = setup.state().waiting?.rows || [];
      // A program that starts in the middle of a chat (the studio was started again) reads what was said and planned so far.
      const so = (again || !told.has(proc)) && before.length ? `So far:\n${before.map((/** @type {any} */ t) => `${t.who === "you" ? "They" : "You"}: ${t.say}`).join("\n")}\nIn the plan: ${JSON.stringify(rows.map((/** @type {any} */ r) => ({ set: r.set, to: r.to })))}\n\nThey now say: ` : "";
      told.add(proc);
      const r = await send(so + text);
      if (r.bad.length && !r.why && proc) r.why = (await send(`These lines were refused, the others are in the plan:\n${r.bad.join("\n")}\nSend only those lines again, mended, or nothing.`, true)).why;
      why = r.why || (r.got ? "" : "failed");
      if (INSTEAD[why]) {
        const say = INSTEAD[why][/** @type {"en"} */ (lang)], q = after(-1);
        close(); mode = "script"; why = "";
        if (setup.state().waiting) await setup.propose({ add: true, say, ...(q ? { questions: [form(q)] } : { ready: true }) }, "", facts);
      }
    } finally { busy = false; wait(); changed(); }
    return state();
  }
  const told = new WeakSet();
  return { open, hear, state, close: () => { close(); mode = ""; why = ""; } };
}
