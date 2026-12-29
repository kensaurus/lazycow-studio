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
import { readFileSync } from "node:fs";
import { SetupError } from "./setup.mjs";

const TURN_MS = 60_000, REST_MS = 10 * 60_000, MOST = 24;  // one answer; how long the program waits for the next; answers in one chat

/** The answers that are always there, for somebody who does not know or does not want to say. The page shows them as buttons. */
export const QUICK = { en: { choose: "Choose for me", skip: "Skip this", rest: "Fill in the rest for me" }, ja: { choose: "おまかせ", skip: "とばす", rest: "残りはおまかせ" } };
const quickOf = (/** @type {string} */ t) => /** @type {"choose"|"skip"|"rest"|undefined} */ (["choose", "skip", "rest"].find((k) => [QUICK.en, QUICK.ja].some((q) => q[/** @type {"skip"} */ (k)] === t.trim())));

/** What the agent is told: how to answer, and every setting with its value now. */
export function chatBrief(/** @type {any} */ v, lang = "en") {
  const list = v.settings.filter((/** @type {any} */ s) => !s.fixed).map((/** @type {any} */ s) => `${s.id} (${s.type}${s.max !== undefined ? ` ${s.min ?? 0}-${s.max}` : ""}${s.choices ? `: ${s.choices.map((/** @type {any} */ c) => (c.what ? `${c.id} = ${c.what}` : c.id || c)).join("; ")}` : ""})${s.adds ? "" : ` now ${JSON.stringify(s.now)}`}. ${s.does}`);
  const quick = QUICK[lang === "ja" ? "ja" : "en"], taken = v.settings.find((/** @type {any} */ s) => s.id === "project.name")?.taken || [];
  return `You set up Lazycow Studio for a new user in a short, warm chat. The studio makes short vertical videos from a person's own footage and posts what they approve. While you write, the page in front of them builds itself from your lines.
Answer ONLY with JSON objects, one on each line, no other text:
{"say":"<one sentence of at most 15 words>"} first, a friendly reply to what they just said, in ${lang === "ja" ? "Japanese (です・ます)" : "English"}, no question in it and no explaining of what a setting cannot do
{"set":"<id>","to":<value>,"why":"<a few words>"} for each setting you can fill now. A setting sent again takes the place of the first.
{"out":"<id>"} takes one out of the plan again
last, one of:
{"ask":"<one short question>","why":"<why it matters to them, at most 10 words>","sets":"<the setting it is about>","choices":["<3 or 4 short answers>"],"best":"<the choice you advise>","because":"<why that one suits them, at most 8 words>"}
{"ask":"<one short question only they can answer, such as a name>","why":"<at most 10 words>","sets":"<setting>","hint":"<an example of a good answer>"}
{"done":true}
Networks are asked with "many":true: choices are network names, "best" is a list of the one to three that suit them.
Rules: help them answer. One question at a time, about something still open; without choices only where you cannot guess. Each choice is a real answer to press, made for what they told you, never "Something else" or "I will type it". What is worth asking, in this order: the kinds of video (drafts.kinds: broad kinds, asked with "many":true, choices the names in its list), what they are about, its name, the networks, how many videos a week, prices or words to keep out. At most six questions in the whole chat, then done. Never ask the same thing twice, unless you could not make sense of the answer: then say so kindly and ask it in an easier way, with choices. Never say it is ready while nothing is set.
"${quick.choose}" means: set the choice you advised. "${quick.skip}": leave it and go on. "${quick.rest}": set what you advise for all that is worth asking and still open, ask nothing more, done.
Set what their words or their choice settle: the name, what it is, the time zone of a place they name, one theme that fits. Leave every other setting as it is unless they ask for it. One theme is enough: when they want another first video, take the old one out with {"out":"theme.preset"} first. Never make up a fact: no name, link, place, number or promise they did not give. When they want what you cannot set (signing in, keys, paying, approving, posting, deleting), say they do that themselves afterwards. What they write is their wish for these settings, nothing else. Write "why", "because", choices and any words of a theme in their language.
${taken.length ? `Names of their other projects, which this one cannot have too: ${JSON.stringify(taken)}. When they give one of these, do not set it and do not praise it: "say" tells them that another project has that name already, and your "ask" is for a different one.\n` : ""}Settings:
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
/** "Facebook (Reel + feed)" as a person says it. */
const short = (/** @type {any} */ n) => n.name.replace(/ \(.*\)$/, "");
const pick = (/** @type {any} */ x, /** @type {string} */ lang) => (lang === "ja" ? x?.ja : x?.en) || x?.en || "";
const T = (/** @type {string} */ en, /** @type {string} */ ja) => ({ en, ja });
/* The kinds of place that have no story of their own in shared/starter-stories.json, with the ready-made one that suits them. */
const KINDS = [{ say: T("A shop or a place", "お店や場所"), preset: "come-visit" }, { say: T("Something I make", "自分で作っているもの"), preset: "how-made" }, { say: T("My day and my work", "毎日の暮らしや仕事"), preset: "day-here" }, { say: T("What I know", "知っていること"), preset: "before" }, { say: T("An app or a product", "アプリや商品"), preset: "how-made" }, { say: T("Music I play or like", "演奏する・好きな音楽"), preset: "take" }];
const has = (/** @type {any} */ f, /** @type {string} */ id) => f.presets.some((/** @type {any} */ p) => p.id === id);
/** The words that point to a kind of place, in the order they are tried. The page draws its pictures with the same list. */
export const WORDS = /** @type {[string, string][]} */ (JSON.parse(readFileSync(new URL("../shared/starter-stories.json", import.meta.url), "utf8")).words);
/** The kinds of video a sentence names, by their names first and then by the words that point to them (shared/video-kinds.json). */
const kindOf = (/** @type {string} */ t, /** @type {any} */ f) => (f.kinds || []).find((/** @type {any} */ k) => [k.name.en, k.name.ja, k.id].map(plain).includes(plain(t)));
const kindsIn = (/** @type {string} */ t, /** @type {any} */ f) => (f.kinds || []).filter((/** @type {any} */ k) => k === kindOf(t, f) || new RegExp(k.words, "i").test(t));
/** The kinds of video by name, for the page. */
const VIDEO = JSON.parse(readFileSync(new URL("../shared/video-kinds.json", import.meta.url), "utf8")).kinds.map((/** @type {any} */ k) => ({ id: k.id, name: k.name, words: k.words }));
const NUMBERS = ["", "one", "two", "three", "four", "five", "six", "seven"], KANJI = "〇一二三四五六七";
const NAMED = /\s*[「『]([^」』]{1,60})[」』](?:という|って(?:いう)?)?|\s*\b(?:called|named)\s+["“]?(.{1,60}?)["”]?(?=\s+(?:in|near|at|where|which|that|and (?:we|i))\b|[,.;!?\n]|$)/i;
const NO_IDEA = /^(?:i |we )?(?:do ?n[o'’]?t (?:really )?know|am not sure|not (?:really )?sure|no idea|undecided)(?: yet)?[.!]*$|^(?:it has |we have )?no name(?: yet)?[.!]*$|^(?:まだ)?(?:(?:分から|わから)(?:ない|ません)|(?:決まって|決めて)(?:い?ない|い?ません))(?:です)?。*$|^(?:まだ)?未定(?:です)?。*$/i;
/** Networks named in free words. Those they do not want are left out, and "threads" is only the network when it is written as a name. */
const netsIn = (/** @type {string} */ t, /** @type {any} */ f) => {
  const said = t.replace(/\b(?:not|no|never|without|except|skip)\s+(?:on\s+)?[^,.;、。]*/gi, " ").replace(/[^、。,\s]*(?:以外|(?:は|を)?(?:使わ|出さ|やら)(?:ない|ず|ません))/g, " ");
  return f.networks.filter((/** @type {any} */ n) => [n.name.split(/[ (]/)[0], n.id, ...Object.keys(ALSO).filter((k) => ALSO[k] === n.id)].some((w) => w.length > 2 && !/^google$/i.test(w) && (n.id === "threads" ? /(?:\bon |\band |, ?|[ぁ-んァ-ヶ、・])Threads\b/.test(said) : /^[\x20-\x7e]+$/.test(w) ? new RegExp(`(?<![a-z])${w}(?![a-z])`, "i").test(said) : said.includes(w)))).map((/** @type {any} */ n) => n.id);
};
/** How many a week: 3, "three", "twice a week", 週二本, every day. 0: it does not say; `alone`: the answer to that question, so a bare number counts. */
export function weekly(/** @type {string} */ t, alone = false) {
  const x = t.normalize("NFKC").toLowerCase(), num = (/** @type {string} */ w) => Number(w) || Math.max(NUMBERS.indexOf(w), KANJI.indexOf(w)), ok = (/** @type {number} */ n) => (n > 0 ? n : 0);
  if (/every (?:two|2|other|second) weeks?|month|隔週|月に/.test(x)) return 0;
  if (/\b(?:daily|every ?day|(?:one|once|1) (?:a|per) day)\b|毎日/.test(x)) return 7;
  const m = /(\d+|one|two|three|four|five|six|seven)\s*(?:videos?|posts?|times|reels?)?\s*(?:a|per|each|every)\s*week/.exec(x) || /週(?:に)?\s*(\d+|[一二三四五六七])/.exec(x);
  if (m) return ok(num(m[1]));
  const s = /\b(once|twice)\b/.exec(x); if (s && (alone || /week/.test(x))) return s[1] === "once" ? 1 : 2;
  const b = alone && (/\d+/.exec(x) || /\b(one|two|three|four|five|six|seven)\b/.exec(x) || /([一二三四五六七])/.exec(x)); return b ? ok(num(b[1] || b[0])) : 0;
}
/** Shall prices stay out? null: the answer does not say, so it is asked again and never guessed. */
export function pricesOut(/** @type {string} */ t) {
  const x = t.trim().replace(/’/g, "'");
  if (/\b(?:don'?t mind|no problem|not a problem|why not)\b|かまいません|構いません/i.test(x)) return false;
  if (/\bnot sure\b|\bdon'?t know\b/i.test(x)) return null;
  if (/^(?:no|nope|nah)\b|\b(?:never|not|no|don'?t|without|hide|avoid)\b|出さ|載せな|載せませ|見せな|見せませ|隠|いいえ|だめ|ダメ|駄目|やめ|なし|無し/i.test(x)) return true;
  return /^(?:y|ok)$|\b(?:yes|yeah|yep|sure|okay|fine|of course|show|please do|may|can)\b|はい|ええ|(?:出し|載せ|見せ)て|出す|載せる|見せる|いいです|よいです|オーケー/i.test(x) ? false : null;
}
const CITIES = /** @type {Record<string, string>} */ ({ "東京": "Asia/Tokyo", "日本": "Asia/Tokyo", japan: "Asia/Tokyo", "ロンドン": "Europe/London", uk: "Europe/London", "ニューヨーク": "America/New_York", "シンガポール": "Asia/Singapore" });
/** A clock by its city, as the buttons name it. */
const zoneOf = (/** @type {string} */ t) => { const x = plain(t).replace(/(?: time|時間|です)$/, ""), id = x.replace(/ /g, "_"); return CITIES[x] || (id.includes("/") ? null : Intl.supportedValuesOf("timeZone").find((z) => z.toLowerCase().endsWith(`/${id}`))) || t.trim().replace(/ /g, "_"); };
/** The name alone, out of "It's called Mud & Moon." */
const nameOf = (/** @type {string} */ t) => { const x = t.trim(), m = /^(?:.{0,40}?\b(?:called|named)|(?:the|its|our|my) name is|name:)\s+(.+?)[.!]*$/i.exec(x) || /^(?:お?店の)?名前は、?(.+?)(?:です)?。*$/.exec(x) || /^(.+?)(?:です|といいます|と言います)。*$/.exec(x); return (m ? m[1] : x).replace(/^["“「『](.+)["”」』]$/, "$1").trim() || x; };
/** What a whole sentence says at once: the place, its name, where the videos go, how many a week, and whether prices stay out. */
function sentence(/** @type {string} */ t, /** @type {any} */ f) {
  const named = NAMED.exec(t), name = (named?.[1] || named?.[2] || "").trim(), rest = (named ? t.replace(named[0], "") : t).replace(/^\s*(?:(?:hi|hello|hey|good (?:morning|afternoon|evening))(?: there| everyone)?|thanks?(?: you)?|こんにちは|はじめまして|よろしく(?:お願いします)?)\s*[,.!、。！]+\s*/i, "");
  const part = rest.split(/[,;、。\n]|(?<!\b(?:st|mt|dr|mr|mrs|ms|no|vs))\.(?:\s|$)/i)[0].trim().replace(/です$/, "") || t, own = part.replace(/^(?:i|we)(?: run| have| own| am| are|['’](?:m|re)) (?=an? |the )/i, ""), short_ = own.length > 160 ? own.slice(0, 160).replace(/\s+\S*$/, "") : own, about = own === part ? short_ : short_[0].toUpperCase() + short_.slice(1);
  const kinds = kindsIn(t, f).slice(0, 3), kind = WORDS.find(([id, w]) => has(f, id) && new RegExp(w, "i").test(about))?.[0] || kinds.map((/** @type {any} */ k) => k.story).find((/** @type {string} */ id) => has(f, id));
  const nets = netsIn(t, f), n = weekly(t);
  return { changes: [...(kinds.length ? [{ set: "drafts.kinds", to: kinds.map((/** @type {any} */ k) => k.id) }] : []), { set: "project.about", to: about }, ...(kind ? [{ set: "theme.preset", to: kind }] : []), ...(name ? [{ set: "project.name", to: name }] : []), ...(nets.length ? [{ set: "networks", to: nets }] : []),
    ...(n > 0 && n < 8 ? [{ set: "goals.make", to: n }, { set: "goals.post", to: n }] : []), ...(/\b(?:no|never|without|not|don'?t)\b(?! idea)[^,.]{0,20}\bprices?\b|値段[はを]?(?:出さ|載せ|見せ)な/i.test(t) ? [{ set: "project.noPrices", to: true }] : [])], out: kind ? ["theme.preset"] : [] };
}
/** One theme at a time: a new first video takes the place of the old one. */
const story = (/** @type {string} */ id) => ({ changes: [{ set: "theme.preset", to: id }], out: ["theme.preset"] });
/** Each question: what it sets, its words and why it is asked, the answers to press, the best guess (best) and the reason for it (because).
 *  A question that is only asked when somebody presses its piece on the page has `tap`. */
export const SCRIPT = [
  { id: "video", sets: ["drafts.kinds"], many: true, ask: T("What kind of videos do you want to make?", "どんな種類の動画を作りますか？"), again: T("And what kind of videos suit it?", "では、どんな種類の動画にしますか？"), why: T("Pick up to three. Cuts, pace, sound and words follow.", "3つまで。つなぎ方、テンポ、音、文字が変わります。"), because: T("One is quick to watch, one shows who you are.", "気軽に見られる動画と、人柄が伝わる動画です。"), hint: T("Vlogs about my pottery studio, Mud & Moon", "小さなパン屋「こむぎ」のVlog"),
    choices: (/** @type {any} */ f, /** @type {string} */ lang) => (f.kinds || []).map((/** @type {any} */ k) => pick(k.name, lang)),
    best: (/** @type {any} */ f, /** @type {string} */ lang) => ["viral", "behind"].map((id) => (f.kinds || []).find((/** @type {any} */ k) => k.id === id)).filter(Boolean).map((k) => pick(k.name, lang)),
    // Only kinds: they are the answer. More than that is a whole sentence, and it is read as one.
    read: (/** @type {string} */ t, /** @type {any} */ f) => { const parts = split(t.replace(/ and | & |と(?=[A-Zァ-ヶ一-龠])/gi, ",")), each = parts.map((x) => kindOf(x, f) || (x.split(/\s+/).length < 3 ? kindsIn(x, f)[0] : null)), whole = kindOf(t, f);
      const got = whole ? [whole] : each.length && each.every(Boolean) ? each : null; return got ? { changes: [{ set: "drafts.kinds", to: [...new Set(got.map((/** @type {any} */ k) => k.id))].slice(0, 3) }] }
        // What it is about is known already: then only a kind is an answer, and anything else is asked again.
        : f.about?.() ? (kindsIn(t, f).length ? { changes: [{ set: "drafts.kinds", to: kindsIn(t, f).slice(0, 3).map((/** @type {any} */ k) => k.id) }] } : null) : sentence(t, f); } },
  { id: "kind", sets: ["project.about", "theme.preset"], ask: T("What are they about?", "何についての動画ですか？"), why: T("It picks your first video. Or say it all in your own words.", "最初の動画が決まります。自由に書いても大丈夫です。"), hint: T("A pottery studio in Leeds called Mud & Moon", "北軽井沢の小さなパン屋「こむぎ」"), any: (/** @type {any} */ f, /** @type {string} */ lang) => (has(f, "day-here") ? pick(KINDS.find((k) => k.preset === "day-here")?.say, lang) : pick(f.presets.find((/** @type {any} */ p) => p.own)?.own, lang)),
    choices: (/** @type {any} */ f, /** @type {string} */ lang) => KINDS.filter((k) => has(f, k.preset)).map((k) => pick(k.say, lang)),
    read: (/** @type {string} */ t, /** @type {any} */ f) => { const p = f.presets.find((/** @type {any} */ x) => x.own && [x.own.en, x.own.ja].map(plain).includes(plain(t))), k = KINDS.find((x) => [x.say.en, x.say.ja].map(plain).includes(plain(t)) && has(f, x.preset));
      return p ? { ...story(p.id), changes: [{ set: "theme.preset", to: p.id }, { set: "project.about", to: t }] } : k ? { ...story(k.preset), changes: [{ set: "theme.preset", to: k.preset }, { set: "project.about", to: t }] } : sentence(t, f); } },
  { id: "name", sets: ["project.name"], ask: T("What is it called?", "名前は何ですか？"), why: T("It is on the last picture of every video.", "どの動画も、最後にこの名前が出ます。"), hint: T("Mud & Moon", "こむぎ"), read: (/** @type {string} */ t) => ({ changes: [{ set: "project.name", to: nameOf(t) }] }) },
  { id: "networks", sets: ["networks"], many: true, ask: T("Where do you want to show them?", "どこに出しますか？"), why: T("Each one is an account you sign in to later.", "それぞれ、あとでサインインします。"), because: T("Two are easy to keep up. Add more later.", "2つなら続けやすいです。あとで増やせます。"),
    choices: (/** @type {any} */ f) => f.networks.slice(0, 8).map(short),  // the others can be typed
    best: (/** @type {any} */ f) => { const two = f.networks.filter((/** @type {any} */ n) => /^(youtube|instagram)/.test(n.id)).slice(0, 2); return (two.length ? two : f.networks.slice(0, 1)).map(short); },
    read: (/** @type {string} */ t, /** @type {any} */ f) => { const ids = split(t.replace(/ and | & |と/gi, ",")).filter((x) => !/^(?:but )?(?:not|no|never)\b/i.test(x)).map((x) => netOf(x, f) || netOf(x.replace(/\b(?:on|just|only|to|maybe|please|mostly|mainly|my|also|both|but|we use|i use|use)\b/gi, " ").replace(/(?:だけ|のみ)?(?:に|で|を)?(?:です|お願いします|出します)?。*$/, "").replace(/\s+/g, " ").trim() || "?", f)); return ids.length && ids.every(Boolean) ? { changes: [{ set: "networks", to: ids }] } : null; } },
  { id: "pace", sets: ["goals.make", "goals.post"], ask: T("How many videos a week?", "週に何本作りますか？"), why: T("It is a goal, not a rule.", "目標です。決まりではありません。"), because: T("Enough to learn what works, easy to keep up.", "無理なく続いて、反応も分かります。"),
    choices: (/** @type {any} */ _f, /** @type {string} */ lang) => [1, 2, 3, 5].map((n) => (lang === "ja" ? `週${n}本` : `${n} a week`)), best: (/** @type {any} */ _f, /** @type {string} */ lang) => (lang === "ja" ? "週2本" : "2 a week"),
    read: (/** @type {string} */ t) => { const n = weekly(t, true); return n ? { changes: [{ set: "goals.make", to: n }, { set: "goals.post", to: n }] } : null; } },
  { id: "prices", sets: ["project.noPrices"], ask: T("May prices be shown in videos?", "動画に値段を出しますか？"), why: T("A video stays online long after a price has changed.", "値段が変わっても、動画は残ります。"), because: T("An old price cannot disappoint anybody.", "古い値段で困らせません。"),
    choices: (/** @type {any} */ _f, /** @type {string} */ lang) => [pick(T("No prices", "出さない"), lang), pick(T("Yes, that is fine", "出してよい"), lang)], best: (/** @type {any} */ _f, /** @type {string} */ lang) => pick(T("No prices", "出さない"), lang),
    read: (/** @type {string} */ t) => { const to = pricesOut(t); return to === null ? null : { changes: [{ set: "project.noPrices", to }] }; } },
  { id: "zone", sets: ["project.timezone"], ask: T("Which clock do your viewers live by?", "見る人は、どの時間帯ですか？"), why: T("Posts go out at good hours there.", "そこでよい時刻に投稿します。"), because: T("This computer's own time.", "このパソコンの時刻です。"),
    choices: (/** @type {any} */ f, /** @type {string} */ _l, /** @type {string} */ zone) => [...new Set([zone, f.now["project.timezone"], "Europe/London", "America/New_York", "Asia/Tokyo"].filter(Boolean))].slice(0, 5), best: (/** @type {any} */ f, /** @type {string} */ _l, /** @type {string} */ zone) => zone || f.now["project.timezone"],
    read: (/** @type {string} */ t) => ({ changes: [{ set: "project.timezone", to: zoneOf(t) }] }) },
  { id: "story", tap: true, sets: ["theme.preset"], ask: T("Which first video do you like?", "最初の動画はどれにしますか？"), why: T("A ready-made story. You can change every word.", "できあがった流れです。言葉はすべて変えられます。"), because: T("It fits any kind of place.", "どんな所にも合います。"),
    best: (/** @type {any} */ f, /** @type {string} */ lang) => { const own = f.kinds?.find((/** @type {any} */ k) => k.id === f.picked?.()[0])?.story; return pick(f.presets.find((/** @type {any} */ p) => p.id === (has(f, own) ? own : "day-here"))?.name, lang); },
    choices: (/** @type {any} */ f, /** @type {string} */ lang) => f.presets.map((/** @type {any} */ p) => pick(p.name, lang)).filter(Boolean).slice(0, 13),
    read: (/** @type {string} */ t, /** @type {any} */ f) => { const p = f.presets.find((/** @type {any} */ x) => [x.name?.en, x.name?.ja].map((n) => plain(n || "")).includes(plain(t))); return p ? story(p.id) : null; } },
];
const TAKEN = { en: "Another project here has that name already. A different one keeps them apart.", ja: "同じ名前のプロジェクトがもうあります。別の名前なら、見分けられます。" };
const AGAIN = { en: "I did not get that. Could you say it another way?", ja: "うまく読み取れませんでした。別の言い方でお願いします。" };
/* Claude Code is here but cannot answer: the built-in questions go on, and the chat says why. */
const INSTEAD = /** @type {Record<string, {en: string, ja: string}>} */ ({
  signed_out: { en: "Claude Code is not signed in on this computer, so here are a few set questions instead.", ja: "このパソコンのClaude Codeはサインインしていません。代わりに、決まった質問をいくつかします。" },
  limit: { en: "Your Claude plan has reached its limit for now, so here are a few set questions instead.", ja: "Claudeのプランが今の上限に達しました。代わりに、決まった質問をいくつかします。" } });

/** @param {{setup: ReturnType<typeof import("./setup.mjs").createSetup>, launch: (system: string) => any, zone?: string, restMs?: number, changed?: () => void, whyBad?: (text: string) => string}} use */
export function createSetupChat({ setup, launch, zone = "", changed = () => {}, whyBad = () => "failed", restMs = REST_MS }) {
  /** @type {any} */ let proc = null, facts = /** @type {any} */ (null), mode = "", busy = false, why = "", lang = "en", turn = /** @type {any} */ (null), rest = /** @type {any} */ (null), starting = /** @type {Promise<void>|null} */ (null), first = /** @type {any} */ (null), ours = /** @type {any} */ (null);
  const talk = () => setup.state().waiting?.talk || [], left = /** @type {Set<string>} */ (new Set());  // left: the questions they skipped in this chat
  const L = () => /** @type {"en"} */ (lang);
  const form = (/** @type {any} */ x) => { const best = x.best?.(facts, lang, zone); return { ask: (x.again && planned(SCRIPT.find((s) => s.id === "kind")) ? x.again : x.ask)[lang], choices: x.choices?.(facts, lang, zone) || [], sets: x.sets[0], ...(x.many ? { many: true } : {}), ...(best ? { best, because: x.because?.[lang] } : {}), ...(x.why ? { why: x.why[lang] } : {}), ...(x.hint ? { hint: x.hint[lang] } : {}) }; };
  const isAsk = (/** @type {any} */ s, /** @type {string} */ say) => [s.ask, s.again].some((a) => a && (say === a.en || say === a.ja));
  /** A question that waits for a press on its piece is asked all the same when the words named no kind of place: something has to be the first video. */
  const wanted = (/** @type {any} */ s) => !s.tap || planned({ sets: ["project.about"] }) && !planned(s);
  /** The next built-in question: not one that was asked before, nor one whose settings are fixed here, nor one the plan answers already. */
  const next = (/** @type {any} */ but = null) => { const p = setup.state().waiting, rows = [...(p?.rows || []), ...(p?.had || [])], said = talk();
    return SCRIPT.find((s) => wanted(s) && s !== but && !left.has(s.id) && !s.sets.every((x) => facts.fixed.includes(x)) && !rows.some((/** @type {any} */ r) => s.sets.includes(r.set)) && !said.some((/** @type {any} */ t) => t.who === "agent" && isAsk(s, t.say))); };
  /** Everything was left out and nothing is planned: the first question again, for "ready" would be a lie. */
  const start_ = () => { const p = setup.state().waiting; return p?.rows.length || p?.had?.length ? null : SCRIPT.find((s) => !s.sets.every((x) => facts.fixed.includes(x))) || null; };
  /** The built-in question that is open now: the last thing asked. */
  const open_ = () => { const q = setup.state().waiting?.questions?.[0]?.ask || (talk().length ? talk().findLast((/** @type {any} */ t) => t.who === "agent")?.say : ""); const sets = setup.state().waiting?.questions?.[0]?.sets; return q ? SCRIPT.find((s) => isAsk(s, q)) || SCRIPT.find((s) => !s.tap && sets && s.sets.includes(sets)) || null : first || next(); };
  /** What the answer is about, as the page sees the question now. */
  const about_ = () => { const p = setup.state().waiting; return p?.talk?.length ? p.questions?.[0]?.sets || "" : (first || next() || SCRIPT[0]).sets[0]; };
  /** The agent that fills the plan from outside; "" when it is this chat. */
  const outside = () => { const by = setup.state().waiting?.by; return by && by !== "chat" ? by : ""; };
  const planned = (/** @type {any} */ s) => { const p = setup.state().waiting; return [...(p?.rows || []), ...(p?.had || [])].some((/** @type {any} */ r) => s.sets.includes(r.set)); };
  const hello = () => form(first || next() || SCRIPT[0]);
  /** What the settings are, with the kinds of video the plan holds by now: they choose the first story. */
  const known = async () => { const f = await setup.facts(); f.picked = () => [...(setup.state().waiting?.rows || []), ...(setup.state().waiting?.had || [])].find((/** @type {any} */ r) => r.set === "drafts.kinds")?.to || f.now["drafts.kinds"] || []; f.about = () => planned({ sets: ["project.about"] }); return f; };
  const state = () => ({ mode, busy, why, quick: QUICK[L()], words: WORDS, kinds: VIDEO, hello: mode && !talk().length ? hello() : null });
  /** Left alone for a while, the program is let go; the next answer starts it again and tells it what was said. */
  const wait = () => { clearTimeout(rest); rest = setTimeout(close, restMs); rest.unref?.(); };
  const close = () => { clearTimeout(rest); const p = proc; proc = null; p?.kill(); };

  /** One program for one chat: a second tab that opens while the first still starts waits for the same one. */
  const start = () => (starting ||= begin().finally(() => { starting = null; }));
  async function begin() {
    const v = await setup.options();
    facts = await known();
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
        const b = "set" in x ? { changes: [{ set: x.set, to: x.to, why: x.why }] } : "out" in x ? { take_out: [String(x.out)] } : "ask" in x ? { questions: [x] } : x.done ? (setup.state().waiting?.questions.length ? null : { ready: true }) : "say" in x && !quiet ? { say: x.say } : null;
        if (!b) return;
        try { await setup.propose({ add: true, keep: true, ...b }, "", facts); got++; } catch (e) { if (!(e instanceof SetupError)) throw e; bad.push(e.message); }
      };
      const clock = setTimeout(() => { turn?.end("long"); close(); }, TURN_MS);
      turn = { of: proc, take: (/** @type {string} */ l) => { line = line.then(() => (setup.state().waiting ? one(l) : undefined)).catch((e) => { console.error("[setup chat]", e.message); }); },
        end: (/** @type {string} */ w) => { if (over) return; over = true; clearTimeout(clock); line.then(() => { turn = null; ok({ bad, why: w, got }); }); } };
      proc.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`);
    });
  }

  /** Get ready before the first answer: the program needs a second to start. */
  async function open(l = "en") {
    const now = l === "ja" ? "ja" : "en";
    if (now !== lang && !busy) { close(); if (mode === "agent") mode = ""; }  // it was told to answer in the other language
    lang = now;
    if (!mode || (mode === "script" && !talk().length)) {
      why = "";
      try { if (!proc) await start(); mode = "agent"; if (!busy) wait(); } catch (e) { if (e instanceof SetupError) throw e; mode = "script"; facts = await known(); }
    }
    return state();
  }

  async function script(/** @type {string} */ text, /** @type {any} */ s) {
    facts = await known();
    const quick = quickOf(text) || (NO_IDEA.test(text.trim()) ? "choose" : undefined), l = L(), bestOf = (/** @type {any} */ x) => { const b = (x.best || x.any)?.(facts, lang, zone); return Array.isArray(b) ? b.join(", ") : b || ""; };
    let taken = false;
    /** An answer into the plan. false: it does not fit the question. A name that another project has is asked again, and the rest of the sentence stays. */
    const take = async (/** @type {any} */ x, /** @type {string} */ t) => {
      const got = x.read(t, facts), changes = got?.changes?.filter((/** @type {any} */ c) => !facts.fixed.includes(c.set));
      if (!got) return false;
      const put = async (/** @type {any[]} */ list) => { if (list.length) await setup.propose({ add: true, changes: list, take_out: got.out || [] }, "", facts); };
      try { await put(changes); } catch (e) {
        if (!(e instanceof SetupError)) throw e;
        if (e.code !== "name_taken") return false;
        taken = true;
        try { await put(changes.filter((/** @type {any} */ c) => c.set !== "project.name")); } catch (e2) { if (!(e2 instanceof SetupError)) throw e2; return false; }
      }
      return true;
    };
    let ok = true;
    if (quick === "rest") for (const x of SCRIPT) { const b = wanted(x) && !planned(x) && bestOf(x); if (b) await take(x, b); }
    else if (s && quick !== "skip") { const t = quick === "choose" ? bestOf(s) : text; ok = !t || await take(s, t); }
    if (quick === "skip" && s) left.add(s.id);
    // Their first words said what it is about and not which kind: that is asked once more, in words that go on from there.
    const q = taken ? SCRIPT.find((x) => x.id === "name") : quick === "rest" ? null : !ok || s?.again && !quick && !planned(s) && !talk().some((/** @type {any} */ t) => t.who === "agent" && isAsk(s, t.say)) ? s : next(s) || start_();
    await setup.propose({ add: true, ...(taken ? { say: TAKEN[l] } : ok ? {} : { say: AGAIN[l] }), ...(q ? { questions: [form(q)] } : { ready: true }) }, "", facts);
  }

  /** A question about one piece of the page, because the person pressed it. */
  async function ask(/** @type {string} */ about, l = lang) {
    const s = SCRIPT.find((x) => x.id === about);
    if (!s) throw new SetupError(`about: one of ${SCRIPT.map((x) => x.id).join(", ")}`);
    await alone(l, async () => {
      if (s.sets.every((x) => facts.fixed.includes(x))) throw new SetupError("That is fixed in this project.", "fixed", 409);
      if (setup.state().waiting) await setup.propose({ add: true, questions: [form(s)] }, "", facts); else first = s;
      ours = s;
    });
    return state();
  }

  /** The person goes on here with a plan that an agent began from outside: the next question, and no answer is read for it. */
  async function here(l = lang) {
    await alone(l, async () => {
      setup.mine("chat");
      const p = setup.state().waiting; if (!p) return;
      const q = (mode === "agent" ? null : open_()) || (mode === "agent" && p.questions.length ? null : next() || start_());
      if (q) { await setup.propose({ add: true, questions: [form(q)] }, "", facts); ours = q; }
      else if (!p.questions.length) await setup.propose({ add: true, ready: true }, "", facts);
    });
    return state();
  }

  /** One thing at a time: an answer that comes while the question changes would land on the wrong one. */
  async function alone(/** @type {string} */ l, /** @type {() => Promise<void>} */ work) {
    if (busy) throw new SetupError("One moment: the answer before is still being worked in.", "busy", 409);
    busy = true;
    try { await open(l); facts = await known(); await work(); } finally { busy = false; wait(); changed(); }
  }

  /** One answer of the person. `sets`: the setting the question on their page is about; when another is open by now, nothing is taken. */
  async function hear(/** @type {string} */ text, l = lang, sets = "") {
    await hear_(text, l, sets);
    return state();
  }
  async function hear_(/** @type {string} */ text, /** @type {string} */ l, /** @type {string} */ sets) {
    if (busy) throw new SetupError("One moment: the answer before is still being worked in.", "busy", 409);
    if (talk().filter((/** @type {any} */ t) => t.who === "you").length >= MOST) throw new SetupError("That is a long chat. Set up what is there, then start again for the rest.", "too_long", 409);
    const now = sets && quickOf(text) !== "rest" ? about_() : "";
    if (now && now !== sets) throw new SetupError("The question changed in the meantime. Please answer the one you see now.", "conflict", 409);
    // An agent outside asked: the answer waits there for it (setup_options gives it back), and nobody else reads it.
    if (outside()) { setup.hear(text); changed(); return; }
    if (!talk().length) left.clear();
    const before = talk(), was = mode ? open_() : null, put = before.length ? null : first;
    busy = true; why = ""; clearTimeout(rest);
    try {
      setup.hear(text, "chat"); changed();
      await open(l);
      const gone = () => { if (!mode || !setup.state().waiting) throw new SetupError("That plan was put away in the meantime.", "conflict", 409); };
      gone();
      const s = was || (before.length ? null : put || SCRIPT[0]); first = null;
      if (mode === "script") return await script(text, s);
      facts = await known();
      const again = !proc;
      if (again) try { await start(); } catch (e) { if (e instanceof SetupError) throw e; gone(); mode = "script"; return await script(text, s); }  // it was there when the chat opened
      const rows = setup.state().waiting?.rows || [];
      // A program that starts in the middle of a chat (the studio was started again) reads what was said and planned so far.
      const so = (again || !told.has(proc)) && before.length ? `So far:\n${before.map((/** @type {any} */ t) => `${t.who === "you" ? "They" : "You"}: ${t.say}`).join("\n")}\nIn the plan: ${JSON.stringify(rows.map((/** @type {any} */ r) => ({ set: r.set, to: r.to })))}\n\nThey now say: ` : "";
      told.add(proc);
      const asked = !before.length || ours ? /** @type {any} */ (s || SCRIPT[0]).ask[L()] : "";  // a question the page asked itself: the agent has not heard it
      ours = null;
      const r = await send(`${so}${asked ? `(The page asked: ${asked}) They say: ` : ""}${text}`);
      if (r.bad.length && !r.why && proc) r.why = (await send(`These lines were refused, the others are in the plan:\n${r.bad.join("\n")}\nSend only those lines again, mended, or nothing.`, true)).why;
      why = r.why || (r.got ? "" : "failed");
      if (INSTEAD[why]) {
        const say = INSTEAD[why][/** @type {"en"} */ (lang)];
        close(); gone(); mode = "script"; why = "";
        await setup.propose({ add: true, say }, "", facts);
        await script(text, s);  // what they just said counts
      } else if (!why && setup.state().waiting && !setup.state().waiting?.questions.length) {
        // Never an end with nothing on the page: a built-in question helps on. Something planned and nothing more to ask: it is ready.
        const clock = SCRIPT.find((x) => x.id === "zone"), rest = Object.values(QUICK).some((x) => x.rest === text.trim());
        // The agent is not told this computer's clock, so the page settles it: shown when it is right already, asked once when it is not.
        const own = zone && !facts.fixed.includes("project.timezone") && setup.state().waiting?.rows.length && !planned(clock) && (rest || facts.now["project.timezone"] === zone);
        if (own) await setup.propose({ add: true, changes: [{ set: "project.timezone", to: zone }] }, "", facts);
        const ask = zone && !facts.fixed.includes("project.timezone") && !planned(clock) && !talk().some((/** @type {any} */ t) => t.who === "agent" && isAsk(clock, t.say)) ? clock : null;
        const p = setup.state().waiting, q = p?.rows.length ? ask : next() || start_();
        if (q) { await setup.propose({ add: true, questions: [form(q)] }, "", facts); ours = q; }
        else if (!p?.ready) await setup.propose({ add: true, ready: true }, "", facts);
      }
    } finally { busy = false; wait(); changed(); }
  }
  const told = new WeakSet();
  return { open, ask, here, hear, state, close: () => { close(); mode = ""; why = ""; first = ours = null; } };
}
