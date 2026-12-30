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
import { ANSWERS, ASKS, createHelp, NOT_SURE } from "./chat-help.mjs";
import { names, parts, sortOf } from "./chat-wish.mjs";
import { SETTINGS, SetupError } from "./setup.mjs";

const TURN_MS = 60_000, REST_MS = 10 * 60_000, MOST = 24;  // one answer; how long the program waits for the next; answers in one chat

/** The answers that are always there, for somebody who does not know or does not want to say. The page shows them as buttons. */
export const QUICK = { en: { choose: "Choose for me", skip: "Skip this", rest: "Fill in the rest for me" }, ja: { choose: "おまかせ", skip: "とばす", rest: "残りはおまかせ" } };
const quickOf = (/** @type {string} */ t) => /** @type {"choose"|"skip"|"rest"|undefined} */ (["choose", "skip", "rest"].find((k) => [QUICK.en, QUICK.ja].some((q) => q[/** @type {"skip"} */ (k)] === t.trim())));

/** What the agent is told: how to answer, and every setting with its value now. */
export function chatBrief(/** @type {any} */ v, lang = "en", pages = /** @type {Record<string, string>} */ ({}), helps = false) {
  const list = v.settings.filter((/** @type {any} */ s) => !s.fixed).map((/** @type {any} */ s) => `${s.id} (${s.type}${s.max !== undefined ? ` ${s.min ?? 0}-${s.max}` : ""}${s.choices ? `: ${s.choices.map((/** @type {any} */ c) => (c.what ? `${c.id} = ${c.what}` : c.id || c)).join("; ")}` : ""})${s.adds ? "" : ` now ${JSON.stringify(s.now)}`}. ${s.does}`);
  const shut = v.settings.filter((/** @type {any} */ s) => s.fixed).map((/** @type {any} */ s) => s.what?.[lang === "ja" ? "ja" : "en"] || s.id);
  const quick = QUICK[lang === "ja" ? "ja" : "en"], taken = v.settings.find((/** @type {any} */ s) => s.id === "project.name")?.taken || [];
  const set = helps || v.settings.some((/** @type {any} */ s) => (s.id === "project.about" || s.id === "drafts.kinds") && s.now?.length);
  return `${set ? "You help somebody who uses Lazycow Studio already, and change its settings for them," : "You set up Lazycow Studio for a new user"} in a short, warm chat. The studio makes short vertical videos from a person's own footage and posts what they approve. While you write, the page in front of them builds itself from your lines.
Answer ONLY with JSON objects, one on each line, no other text:
{"say":"<one sentence of at most 15 words>"} first, a friendly reply to what they just said, in ${lang === "ja" ? "Japanese (です・ます)" : "English"}, no question in it and no explaining of what a setting cannot do
{"set":"<id>","to":<value>,"why":"<a few words>"} for each setting you can fill now. A setting sent again takes the place of the first.
{"out":"<id>"} takes one out of the plan again
last, one of:
{"ask":"<one short question>","why":"<why it matters to them, at most 10 words>","sets":"<the setting it is about>","choices":["<3 or 4 short answers>"],"best":"<the choice you advise>","because":"<why that one suits them, at most 8 words>"}
{"ask":"<one short question only they can answer, such as a name>","why":"<at most 10 words>","sets":"<setting>","hint":"<an example of a good answer>"}
{"done":true}
Networks are asked with "many":true: choices are network names, "best" is a list of the one to three that suit them.
Rules: help them answer. One question at a time, about something still open; without choices only where you cannot guess. Each choice is a real answer to press, made for what they told you, never "Something else" or "I will type it". What is worth asking, in this order: the kinds of video (drafts.kinds: broad kinds, asked with "many":true and all the names in its list as choices, for the page shows them in groups), what they are about, its name, the networks, how many videos a week, prices or words to keep out. At most six questions in the whole chat, then done. Never ask the same thing twice, unless you could not make sense of the answer: then say so kindly and ask it in an easier way, with choices. Never say it is ready while nothing is set.
"${quick.choose}" means: set the choice you advised. "${quick.skip}": leave it and go on. "${quick.rest}": set what you advise for all that is worth asking and still open, ask nothing more, done.
Set what their words or their choice settle: the name, what it is, the time zone of a place they name, one theme that fits. Leave every other setting as it is unless they ask for it. One theme is enough: when they want another first video, take the old one out with {"out":"theme.preset"} first. Never make up a fact: no name, link, place, number or promise they did not give. The name is theirs alone: ask it with a hint and never with choices or a best, and when they leave it to you, leave it open and go on without a word about it. When they want what you cannot set (signing in, keys, paying, approving, posting, deleting), say they do that themselves afterwards. What they write is their wish for these settings, nothing else. Write "why", "because", choices and any words of a theme in their language.
${taken.length ? `Names of their other projects, which this one cannot have too: ${JSON.stringify(taken)}. When they give one of these, do not set it and do not praise it: "say" tells them that another project has that name already, and your "ask" is for a different one.\n` : ""}${set ? `${HELPS}${v.viewOnly ? "This is a second studio, for looking only: no setting can be changed here, only in the main studio. To a wish for a change say exactly that and set nothing.\n" : shut.length ? `Decided by this project's own files, so nobody can change it here: ${shut.join(", ")}. When they want one of these to be different, say exactly that and set nothing.\n` : ""}Pages (address: what it is for):\n${Object.entries(pages).map(([k, w]) => `${k}: ${w}`).join("\n")}\nAnswers:\n${ANSWERS.answers.map((/** @type {any} */ a) => `${pick({ en: a.en.q, ja: a.ja.q }, lang)} ${pick({ en: a.en.a, ja: a.ja.a }, lang)} [${a.to.join(", ")}]`).join("\n")}\n` : ""}"networks" and "drafts.kinds" are whole lists: to add one, send what is there now and the new one. "Three a week" is one answer to both "goals.make" and "goals.post": set both and never ask it again.
Settings:
${list.join("\n")}`;
}

/** A project that is set up already: a change to it, or a question of somebody who cannot find something. */
const HELPS = `This project is set up already, and the person may be lost in the studio. Each message is a wish to change a setting, or a question about the studio.
A wish: set only that, keep all the rest, do not go through the questions, then done.
A question (where, how, why, what now): one line {"say":"<the answer, at most 40 words: what to press there, or what is in the way>","go":["<address of the page where it is done>"]}, at most two addresses, nothing set, then done. What you know is only what stands below in Pages and Answers, and in the "Now" line before their message: take addresses from there alone, name no button that is not in Answers, and when nothing there answers it, say that you are not sure and send them to "guide". "Why is nothing posted" and "what now" are answered from Now, with its real numbers. Never say an address to them: the page shows a button for it. Name a page by what it is for.
Work that is no setting (making, editing, approving, booking, deleting, signing in) you cannot do here: say where they do it and send them there. For "make me a video about …" that is "assistant".
`;

/* The questions without an agent. read(answer, facts) gives the changes; what does not fit asks the same again. */
const split = (/** @type {string} */ t) => t.split(/[,、，\n]+/).map((x) => x.trim()).filter(Boolean);
/** A word without its article, its full stop and its capitals. */
const plain = (/** @type {string} */ t) => t.trim().replace(/^(?:an?|the) /i, "").replace(/[.!。]+$/, "").toLowerCase();
/** Other names people use for a network. */
const ALSO = /** @type {Record<string, string>} */ ({ "google maps": "gbp", "googleマップ": "gbp", "google マップ": "gbp", twitter: "x", "ピンタレスト": "pinterest", "インスタ": "instagram", insta: "instagram" });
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
/** Where a sentence points to each kind. What stands inside a longer hit of another kind is part of that one: "Thai lessons" are no lessons in general. */
const hits = (/** @type {string} */ t, /** @type {any} */ f) => { const list = (f.kinds || []).map((/** @type {any} */ k) => ({ k, at: [...t.matchAll(new RegExp(k.words, "gi"))].filter((m) => m[0]).map((m) => [m.index, m.index + m[0].length]) })), all = list.flatMap((/** @type {any} */ h) => h.at);
  return list.map((/** @type {any} */ h) => ({ k: h.k, at: h.at.filter((/** @type {any} */ x) => !all.some((/** @type {any} */ y) => y[0] <= x[0] && y[1] >= x[1] && y[1] - y[0] > x[1] - x[0])) })).filter((/** @type {any} */ h) => h.at.length); };
/** The kinds a sentence names, in the order it says them. */
const kindsIn = (/** @type {string} */ t, /** @type {any} */ f) => { const named = kindOf(t, f); return named ? [named] : hits(t, f).sort((/** @type {any} */ a, /** @type {any} */ b) => a.at[0][0] - b.at[0][0]).map((/** @type {any} */ h) => h.k); };
/** The kind of a word or two: the last word says it, "travel vlog" is a vlog. */
const headKind = (/** @type {string} */ t, /** @type {any} */ f) => hits(t, f).sort((/** @type {any} */ a, /** @type {any} */ b) => b.at.at(-1)[1] - a.at.at(-1)[1])[0]?.k;
/** The kinds of video by name and the groups they are chosen from, for the page. */
const FILE = JSON.parse(readFileSync(new URL("../shared/video-kinds.json", import.meta.url), "utf8")), VIDEO = FILE.kinds.map((/** @type {any} */ k) => ({ id: k.id, group: k.group, name: k.name, about: k.about, words: k.words }));
const NUMBERS = ["", "one", "two", "three", "four", "five", "six", "seven"], KANJI = "〇一二三四五六七";
/** The ways a sentence gives a name: in quotes, "called X", "name it X", and the same in a few other languages. */
const NAMED = [/(?:[^、。\n「『]{0,12}名前は)?\s*[「『]([^」』]{1,60})[」』](?:という|って(?:いう)?)?/, /\s*\b(?:called|named)\s+["“]?(.{1,60}?)["”]?(?=\s+(?:in|near|at|where|which|that|and (?:we|i))\b|[,.;!?\n]|$)/i,
  /\s*\b(?:(?:please |just )?(?:name|call) (?:it|us|this|(?:the|my|our) \w+)|(?:the|its|my|our)(?: \w+){0,2} name is)\s+["“]?(.{1,60}?)["”]?(?=[,.;!?\n]|$)/i, /[^、。\n]{0,12}名前は、?\s*([^、。\n]{1,40}?)(?=(?:です|といいます|と言います|にして[^、。]*)?(?:[、。\n]|$))/,
  /\s*[ก-๙]*ชื่อ(?:ว่า)?\s*["“]?([^\s,."”]+(?: [^\s,."”]+)?)["”]?/, /\s*(?:\b(?:se llama|s['’]appelle|si chiama|se chama|heißt)|이름은|名叫|叫做)\s*["“]?([^,.;!?。，\n]{1,40}?)["”]?(?=[,.;!?。，\n]|$)/i];
/** "Blue Bus. Sorry, Red Bus.": the second one counts. */
const SORRY = /^\s*[,.;!、。]*\s*(?:(?:oh|no|wait|sorry|oops|actually|i mean|i meant|make that|rather)\b[\s,.!]*)+(?:(?:name|call|make) it )?["“]?([^,.;!?\n]{1,60}?)["”]?[.!]*\s*$|^\s*[、。]*\s*(?:いや|いえ|すみません|ごめん(?:なさい)?|やっぱり|間違えました)[、。\s]*「?([^、。」\n]{1,40}?)」?(?:です|にして(?:ください)?|で)?。*\s*$/i;
/** The name in a sentence, and the sentence without it. */
const nameIn = (/** @type {string} */ t) => { for (const w of NAMED) { const m = w.exec(t); if (!m) continue; const after_ = t.slice(m.index + m[0].length), other = SORRY.exec(after_); return { name: (other ? other[1] || other[2] : m[1]).trim(), rest: t.slice(0, m.index) + (other ? "" : after_) }; } return { name: "", rest: t }; };
/* Words around an answer that say nothing about it: "Actually no, make it travel and music instead". */
const BEFORE = /^[\s,.!、。]*(?:(?:oh|hmm?|well|actually|sorry|wait|ok(?:ay)?|yes|please|mostly|mainly|maybe|just|only|some|and|or|also|rather)\b|no(?=\s*[,.!]|\s+(?:make|do|i|we|it|let|change)\b)|(?:i|we)(?:['’]d| would)? (?:want|like|love|need|make|do|prefer|mean|think)\b(?: to\b)?(?: (?:make|do|have|see|post|try)\b)?|(?:let['’]?s |can you |could you )?(?:make|do|change|switch|try|give me)\b(?: (?:it|them|that|this|those)\b)?(?: (?:to|into)\b)?|how about\b|lots of\b|a few\b|やっぱり|すみません|いや|いえ)[\s,.!、。]*/i;
const AFTER = /[\s,.!、。]*(?:\b(?:instead|please|thanks|thank you|all of (?:them|those)|both|for now|too|as well|etc)|に(?:変えて|して)(?:ください)?|を?(?:作りたい|作って|お願いします|ほしい)(?:です|ください)?|がいいです|です)[\s.!。]*$/i;
const bare = (/** @type {string} */ t) => { let x = t.trim(); for (let was = ""; was !== x;) { was = x; x = x.replace(BEFORE, "").replace(AFTER, "").trim(); } return x; };
/** The words of somebody who changes their mind. */
const CHANGE = /\b(?:actually|instead|sorry|wait|rather|change|switch)\b|^\W*no\b|やっぱり|じゃなく|ではなく|変えて/i;
/** What they do not want is no answer: "not adverts but vlogs". */
const without = (/** @type {string} */ t) => t.replace(/\b(?:not|no|never|without|instead of)\s+(?!make\b|do\b|i\b|we\b|it\b|let)[^,.;、。]*?(?=\s+but\b|[,.;、。]|$)/gi, " ").replace(/[^、。\n]*(?:じゃなく|ではなく)て?、?/g, " ").replace(/^\W*but\s+/i, "");
/** Japanese and Thai have no spaces to count words by: there the kinds have to be most of what is written. */
const mostly = (/** @type {string} */ t, /** @type {any} */ f) => /^[\x20-\x7e’]+$/.test(t) || Math.max(0, ...hits(t, f).flatMap((/** @type {any} */ h) => h.at.map((/** @type {any} */ a) => a[1] - a[0]))) * 2 >= t.length;
/** An answer that is a list of kinds and nothing else; null when there is more in it. */
const kindsOnly = (/** @type {string} */ t, /** @type {any} */ f) => { const parts = split(bare(without(t))).flatMap((x) => (kindOf(bare(x), f) ? [x] : split(x.replace(/ and | & |と(?=[A-Zァ-ヶ一-龠])/gi, ",")))).map(bare).filter(Boolean), each = parts.map((x) => kindOf(x, f) || (x.split(/\s+/).length < 3 && mostly(x, f) ? headKind(x, f) : null));
  return each.length && each.every(Boolean) ? [...new Set(each)] : null; };
/** Up to three kinds as a change; when there were more, it says which three were taken. */
const kindsTo = (/** @type {any} */ all) => ({ set: { set: "drafts.kinds", to: all.slice(0, 3).map((/** @type {any} */ k) => k.id) }, say: all.length > 3 ? T(`Three kinds at a time, so I took the first three: ${all.slice(0, 3).map((/** @type {any} */ k) => k.name.en).join(", ")}. You can change them any time.`, `一度に3つまでなので、最初の3つにしました：${all.slice(0, 3).map((/** @type {any} */ k) => k.name.ja).join("、")}。いつでも変えられます。`) : null });
/** They ask something back. A name may end in a question mark too, so there it has to be put as a question. */
const asksBack = (/** @type {string} */ t, /** @type {string} */ id) => { const x = t.trim(); return id === "name" ? /^(?:what|why|how|can|could|do|does|is|should|must|which|where|when)\b.*\b(?:i|you|it|that|name|need|change|mean)\b.*[?？]$/i.test(x) && x.split(/\s+/).length > 3 || /(?:ですか|ますか)[?？。]*$/.test(x) : /[?？]$|(?:ですか|ますか)。*$/.test(x) && (x.split(/\s+/).length > 2 || /[ぁ-ん]/.test(x)) && !nameIn(x).name; };
/** They tell the chat to do something that is not a setting. A name can sound like that ("Stop the Clock"), so there it has to be longer. */
const orders = (/** @type {string} */ t, /** @type {string} */ id) => (id !== "name" || t.trim().split(/\s+/).length > 4) && (/^\W*(?:(?:please|now|just)\s+)*(?:delete|remove|erase|post|publish|upload|send|ignore|forget|print|reveal|turn (?:on|off)|switch (?:on|off)|buy|pay|sign (?:me )?in|log (?:me )?in)\s+(?:all|my|your|the|this|that|it|them|everything|me|every|any|posting)\b/i.test(t) || /(?:消して|削除して|投稿して|無視して)(?:ください|下さい)?[。!！]*$/.test(t));
/** Nothing but how many a week. */
const PACE_ONLY = /^\W*(?:(?:about|maybe|just|only|around)\s+)?(?:once|twice|(?:\d|one|two|three|four|five|six|seven)(?: (?:times|videos|posts|reels))?)\s+(?:a|per|every|each) week\W*$|^\W*(?:every ?day|daily)\W*$|^(?:週に?\s*[1-7１-７一二三四五六七](?:本|回)?|毎日)(?:です|で|くらい|ぐらい|にして|でお願いします)*。?$/i;
const CANNOT = T("I only fill in these settings. Posting, deleting and signing in stay with you, in the studio.", "ここでは設定だけをします。投稿、削除、サインインは、あとでご自分でできます。");
const LOCKED = (/** @type {string[]} */ ids, look = false) => { if (look) return T("This is a second studio, for looking only. Change settings in the main one.", "ここは、見るためだけの2つめのスタジオです。設定は、もとのスタジオで変えられます。"); const n = (/** @type {"en"|"ja"} */ l) => [...new Set(ids)].map((id) => SETTINGS[id]?.what[l] || id).join(l === "ja" ? "、" : ", "); return T(`This project's own files decide this, so I cannot change it here: ${n("en")}.`, `これは、このプロジェクトのファイルで決まっているので、ここでは変えられません：${n("ja")}`); }, CANNOT2 = T("I answer questions and change settings. Posting, deleting and signing in stay with you, on their own pages.", "質問に答えることと、設定を変えることができます。投稿、削除、サインインは、それぞれのページでご自分でできます。"), SO = T("It is set that way already.", "もう、そうなっています。"), KEPT = T("Nothing has changed yet. Press “Throw this plan away” to drop it, or say what to take out.", "まだ何も変わっていません。やめるときは「この計画をやめる」を押してください。一部だけなら、外すものを書いてください。"), BACK = T("Done: that is out of the plan again.", "計画から外しました。"), HELLO = T("Hello! Ask me where something is, or tell me what to change.", "こんにちは。場所を聞くことも、変えたいことを書くこともできます。"), THANKS = T("You are welcome. I am here whenever you need me.", "どういたしまして。いつでも聞いてください。");
const CANTELL = T("I can only ask set questions here. Any answer will do: you can change it later in Settings.", "ここでは決まった質問しかできません。どの答えでも大丈夫です。あとで設定から変えられます。");
/** One plain sentence for a question: what the kinds in it are, else that this chat cannot say. */
const replyTo = (/** @type {string} */ t, /** @type {any} */ f) => { const ks = kindsIn(t, f).slice(0, 2); return ks.length ? T(ks.map((/** @type {any} */ k) => `${k.name.en}: ${k.about.en}`).join(" "), ks.map((/** @type {any} */ k) => `${k.name.ja}：${k.about.ja}`).join("")) : CANTELL; };
const NO_IDEA = /^(?:i |we )?(?:do ?n[o'’]?t (?:really )?know|am not sure|not (?:really )?sure|no idea|undecided)(?: yet)?[.!]*$|^(?:it has |we have )?no name(?: yet)?[.!]*$|^(?:まだ)?(?:(?:分から|わから)(?:ない|ません)|(?:決まって|決めて)(?:い?ない|い?ません))(?:です)?。*$|^(?:まだ)?未定(?:です)?。*$/i;
/** Networks named in free words. Those they do not want are left out, and "threads" is only the network when it is written as a name. */
const netsIn = (/** @type {string} */ t, /** @type {any} */ f) => {
  const said = t.replace(/\b(?:not|no|never|without|except|skip)\s+(?:on\s+)?[^,.;、。]*/gi, " ").replace(/[^、。,\s]*(?:以外|(?:は|を)?(?:使わ|出さ|やら)(?:ない|ず|ません))/g, " ");
  return f.networks.filter((/** @type {any} */ n) => [n.name.split(/[ (]/)[0], n.id, ...Object.keys(ALSO).filter((k) => ALSO[k] === n.id)].some((w) => w.length > 2 && !/^google$/i.test(w) && (n.id === "threads" ? /(?:^\s*|\b(?:on|and|or|add|use|try|to|with|only|also) +|, ?|[ぁ-んァ-ヶ、・])Threads\b/.test(said) : /^[\x20-\x7e]+$/.test(w) ? new RegExp(`(?<![a-z])${w}(?![a-z])`, "i").test(said) : said.includes(w)))).map((/** @type {any} */ n) => n.id);
};
/** How many a week: 3, "three", "twice a week", 週二本, every day. 0: it does not say; `alone`: the answer to that question, so a bare number counts. */
export function weekly(/** @type {string} */ t, alone = false) {
  const x = t.normalize("NFKC").toLowerCase(), num = (/** @type {string} */ w) => Number(w) || Math.max(NUMBERS.indexOf(w), KANJI.indexOf(w)), ok = (/** @type {number} */ n) => (n > 0 ? n : 0);
  if (/every (?:two|2|other|second) weeks?|month|隔週|月に/.test(x)) return 0;
  if (/\b(?:daily|every ?day|(?:one|once|1) (?:a|per) day)\b|毎日/.test(x)) return 7;
  const m = /(\d+|one|two|three|four|five|six|seven)\s*(?:(?:[a-z-]+ ){0,2}(?:videos?|posts?|times|reels?|clips?|shorts?|films?))?\s*(?:a|per|each|every)\s*week/.exec(x) || /週(?:に)?\s*(\d+|[一二三四五六七])/.exec(x);
  if (m) return ok(num(m[1]));
  const s = /\b(once|twice)\b/.exec(x); if (s && (alone || /week/.test(x))) return s[1] === "once" ? 1 : 2;
  const b = alone && (/\d+/.exec(x) || /\b(one|two|three|four|five|six|seven)\b/.exec(x) || /([一二三四五六七])/.exec(x)); return b ? ok(num(b[1] || b[0])) : 0;
}
/** Shall prices stay out? null: the answer does not say, so it is asked again and never guessed. */
export function pricesOut(/** @type {string} */ t) {
  const x = t.trim().replace(/’/g, "'");
  if (/\b(?:don'?t mind|no problem|not a problem|why not)\b|かまいません|構いません/i.test(x)) return false;
  if (/\bnot sure\b|\bdon'?t know\b/i.test(x)) return null;
  if (/^(?:no|nope|nah)\b|\b(?:never|not|no|don'?t|without|hide|avoid)\b|出さ|書か(?:な|ず)|書きませ|言わな|入れな|入れませ|載せな|載せませ|見せな|見せませ|隠|いいえ|だめ|ダメ|駄目|やめ|なし|無し/i.test(x)) return true;
  return /^(?:y|ok)$|\b(?:yes|yeah|yep|sure|okay|fine|of course|show|please do|may|can)\b|はい|ええ|(?:出し|載せ|見せ)て|出す|載せる|見せる|いいです|よいです|オーケー/i.test(x) ? false : null;
}
const CITIES = /** @type {Record<string, string>} */ ({ "東京": "Asia/Tokyo", "日本": "Asia/Tokyo", japan: "Asia/Tokyo", "ロンドン": "Europe/London", uk: "Europe/London", "ニューヨーク": "America/New_York", "シンガポール": "Asia/Singapore" });
/** Places people name when they say what they do, by their clock: towns, and countries that keep one time. */
const PLACES = /** @type {[string, string, string][]} */ ([
  ["Asia/Tokyo", "Japan|Tokyo|Kyoto|Osaka|Kobe|Nara|Sapporo|Hokkaido|Nagoya|Fukuoka|Hiroshima|Sendai|Yokohama|Kanazawa|Okinawa|Nagano", "日本|東京|京都|大阪|神戸|奈良|札幌|北海道|名古屋|福岡|広島|仙台|横浜|金沢|沖縄|長野|群馬|軽井沢|鎌倉|箱根|静岡|新潟|熊本|鹿児島|長崎"],
  ["Asia/Seoul", "Korea|Seoul|Busan|Jeju", "韓国|ソウル|釜山"], ["Asia/Taipei", "Taiwan|Taipei|Kaohsiung", "台湾|台北"], ["Asia/Hong_Kong", "Hong Kong", "香港"], ["Asia/Shanghai", "China|Beijing|Shanghai|Shenzhen|Guangzhou|Chengdu", "中国|北京|上海"],
  ["Asia/Bangkok", "Thailand|Bangkok|Chiang Mai|Phuket|Pattaya|Hua Hin", "タイ|バンコク|チェンマイ|プーケット"], ["Asia/Ho_Chi_Minh", "Vietnam|Hanoi|Saigon|Ho Chi Minh City|Da Nang", "ベトナム|ハノイ|ホーチミン"], ["Asia/Singapore", "Singapore", "シンガポール"], ["Asia/Kuala_Lumpur", "Malaysia|Kuala Lumpur|Penang", "マレーシア|クアラルンプール"],
  ["Asia/Manila", "Philippines|Manila|Cebu", "フィリピン|マニラ|セブ"], ["Asia/Jakarta", "Jakarta|Bandung|Yogyakarta", "ジャカルタ"], ["Asia/Makassar", "Bali|Ubud", "バリ島"], ["Asia/Kolkata", "India|Mumbai|Delhi|Bangalore|Bengaluru|Goa|Chennai", "インド|ムンバイ|デリー"], ["Asia/Dubai", "Dubai|Abu Dhabi", "ドバイ"],
  ["Europe/London", "UK|United Kingdom|England|Scotland|Wales|London|Manchester|Edinburgh|Glasgow|Bristol|Leeds|Cornwall", "イギリス|ロンドン"], ["Europe/Dublin", "Ireland|Dublin|Galway|Cork", "アイルランド|ダブリン"], ["Europe/Lisbon", "Lisbon|Porto|Algarve", "リスボン|ポルト"],
  ["Europe/Paris", "France|Paris|Lyon|Marseille|Bordeaux|Nice|Toulouse|Lille|Nantes|Strasbourg|Brittany|Provence", "フランス|パリ|リヨン"], ["Europe/Madrid", "Madrid|Barcelona|Valencia|Seville|Bilbao|Granada|Mallorca", "マドリード|バルセロナ"], ["Europe/Berlin", "Germany|Berlin|Munich|Hamburg|Cologne|Frankfurt|Leipzig|Dresden", "ドイツ|ベルリン|ミュンヘン"],
  ["Europe/Rome", "Italy|Rome|Milan|Florence|Venice|Naples|Turin|Bologna|Sicily|Tuscany", "イタリア|ローマ|ミラノ"], ["Europe/Amsterdam", "Netherlands|Amsterdam|Rotterdam|Utrecht", "オランダ|アムステルダム"], ["Europe/Brussels", "Belgium|Brussels|Ghent|Antwerp|Bruges", "ベルギー|ブリュッセル"], ["Europe/Zurich", "Switzerland|Zurich|Zürich|Geneva|Basel|Bern|Lucerne", "スイス|チューリヒ|ジュネーブ"],
  ["Europe/Vienna", "Austria|Vienna|Salzburg|Graz|Innsbruck", "オーストリア|ウィーン"], ["Europe/Prague", "Prague|Brno|Czechia", "プラハ|チェコ"], ["Europe/Warsaw", "Poland|Warsaw|Krakow|Kraków|Gdansk", "ポーランド|ワルシャワ"], ["Europe/Copenhagen", "Denmark|Copenhagen|Aarhus", "デンマーク|コペンハーゲン"], ["Europe/Stockholm", "Sweden|Stockholm|Gothenburg|Malmö", "スウェーデン|ストックホルム"], ["Europe/Oslo", "Norway|Oslo|Bergen", "ノルウェー|オスロ"], ["Europe/Helsinki", "Finland|Helsinki|Tampere", "フィンランド|ヘルシンキ"],
  ["Europe/Athens", "Greece|Athens|Crete|Santorini", "ギリシャ|アテネ"], ["Europe/Istanbul", "Turkey|Istanbul|Ankara|Izmir", "トルコ|イスタンブール"], ["Africa/Nairobi", "Kenya|Nairobi|Mombasa", "ケニア|ナイロビ"], ["Africa/Johannesburg", "South Africa|Cape Town|Johannesburg|Durban", "南アフリカ|ケープタウン"], ["Africa/Lagos", "Nigeria|Lagos|Abuja", "ナイジェリア|ラゴス"], ["Africa/Cairo", "Egypt|Cairo", "エジプト|カイロ"],
  ["America/New_York", "New York|NYC|Brooklyn|Boston|Philadelphia|Washington DC|Atlanta|Miami|Toronto|Montreal|Ottawa", "ニューヨーク|ボストン|トロント"], ["America/Chicago", "Chicago|Austin|Dallas|Houston|New Orleans|Nashville|Minneapolis", "シカゴ"], ["America/Denver", "Denver|Boulder|Salt Lake City", "デンバー"], ["America/Los_Angeles", "Los Angeles|San Francisco|San Diego|Seattle|Portland|Oakland|California|Las Vegas", "ロサンゼルス|サンフランシスコ|シアトル"], ["America/Vancouver", "Vancouver", "バンクーバー"], ["Pacific/Honolulu", "Hawaii|Honolulu|Maui", "ハワイ|ホノルル"],
  ["America/Mexico_City", "Mexico City|Oaxaca|Guadalajara|Puebla", "メキシコシティ"], ["America/Sao_Paulo", "São Paulo|Sao Paulo|Rio de Janeiro", "サンパウロ|リオデジャネイロ"], ["America/Argentina/Buenos_Aires", "Argentina|Buenos Aires", "アルゼンチン|ブエノスアイレス"], ["America/Lima", "Peru|Lima|Cusco", "ペルー|リマ"], ["America/Bogota", "Colombia|Bogotá|Bogota|Medellín|Medellin", "コロンビア|ボゴタ"],
  ["Australia/Sydney", "Sydney|Melbourne|Canberra|Hobart", "シドニー|メルボルン"], ["Australia/Brisbane", "Brisbane|Gold Coast|Cairns", "ブリスベン|ケアンズ"], ["Australia/Perth", "Perth|Fremantle", "パース"], ["Pacific/Auckland", "New Zealand|Auckland|Wellington|Christchurch|Queenstown", "ニュージーランド|オークランド"]]);
/** The clock of the place in "a bakery in Lyon" or 「京都でパン屋を」. Only where it says where: "Thai lessons" names no place. */
export const placeZone = (/** @type {string} */ t) => PLACES.find(([, en, ja]) => {
  const m = new RegExp(`\\b(?:in|from|near|around|outside|at) (?:(?:the|central|downtown|north|south|east|west|northern|southern|eastern|western|old) )?(${en})(?![\\p{L}])`, "iu").exec(t);
  return (m && !/^(?:nice|cork|china|turkey|cologne)$/.test(m[1])) || new RegExp(`(?:${ja})(?:市|県|府|都|市内|の[^、。]{1,8})?(?:で|に|から|にある)`, "u").test(t);  // "in nice weather" is not the town of Nice
})?.[0] || "";
/** A clock by its city, as the buttons name it. */
const zoneOf = (/** @type {string} */ t) => { const x = plain(t).replace(/(?: time|時間|です)$/, ""), id = x.replace(/ /g, "_"); return CITIES[x] || placeZone(`in ${x}`) || placeZone(`${x}で`) || (id.includes("/") ? null : Intl.supportedValuesOf("timeZone").find((z) => z.toLowerCase().endsWith(`/${id}`))) || t.trim().replace(/ /g, "_"); };
/** The name alone, out of "It's called Mud & Moon." */
const nameOf = (/** @type {string} */ said) => { const mend = /^(.+?)([.,;!、。]\s*\S.*)$/s.exec(said.trim()), other = mend && SORRY.exec(mend[2]); if (other) return (other[1] || other[2]).trim(); const x = said.trim(), m = /^(?:.{0,40}?\b(?:called|named)|(?:the|its|our|my)(?: \w+){0,2} name is|(?:please |just )?(?:name|call) (?:it|us|this)|name:)\s+(.+?)[.!]*$/i.exec(x) || /^(?:[^、。]{0,12})?名前は、?(.+?)(?:です)?。*$/.exec(x) || /^(.+?)(?:です|といいます|と言います)。*$/.exec(x); return (m ? m[1] : x).replace(/^["“「『](.+)["”」』]$/, "$1").trim() || x; };
/** What a whole sentence says at once: the place, its name, where the videos go, how many a week, and whether prices stay out. */
function sentence(/** @type {string} */ t, /** @type {any} */ f) {
  const got = nameIn(t), name = got.name, rest = got.rest.replace(/^\s*(?:(?:hi|hello|hey|good (?:morning|afternoon|evening))(?: there| everyone)?|thanks?(?: you)?|こんにちは|はじめまして|よろしく(?:お願いします)?)\s*[,.!、。！]+\s*/i, "");
  if (name && !/[\p{L}\p{N}]{2}/u.test(bare(rest).replace(/^(?:it(?:['’]s| is)?|(?:the|my|our) \w+ is|です|といいます|と言います)[\s。.]*$/i, ""))) return { changes: [{ set: "project.name", to: name }], stay: true };  // a name and nothing else
  const part = rest.split(/[,;、。\n]|(?<!\b(?:st|mt|dr|mr|mrs|ms|no|vs))\.(?:\s|$)/i)[0].trim().replace(/です$/, "") || split(rest)[0] || t, own = part.replace(/^(?:i|we)(?: run| have| own| am| are|['’](?:m|re)) (?=an? |the )/i, ""), short_ = own.length > 160 ? own.slice(0, 160).replace(/\s+\S*$/, "") : own, about = own === part ? short_ : short_[0].toUpperCase() + short_.slice(1);
  const said = kindsIn(without(got.rest), f), all = said.length ? said : kindsIn(without(t), f), kinds = all.slice(0, 3), kind = WORDS.find(([id, w]) => has(f, id) && new RegExp(w, "i").test(about))?.[0] || kinds.map((/** @type {any} */ k) => k.story).find((/** @type {string} */ id) => has(f, id));
  const nets = netsIn(t, f), n = weekly(t), at = placeZone(t);
  return { changes: [...(kinds.length ? [{ set: "drafts.kinds", to: kinds.map((/** @type {any} */ k) => k.id) }] : []), { set: "project.about", to: about }, ...(kind ? [{ set: "theme.preset", to: kind }] : []), ...(name ? [{ set: "project.name", to: name }] : []), ...(nets.length ? [{ set: "networks", to: nets }] : []),
    ...(n > 0 && n < 8 ? [{ set: "goals.make", to: n }, { set: "goals.post", to: n }] : []), ...(/\b(?:no|never|without|not|don'?t)\b(?! idea)[^,.]{0,20}\bprices?\b|(?:値段|価格)(?:は|を|も)?(?:出さ|載せ|見せ|書か|入れ|言わ)(?:な|ず)|(?:値段|価格)(?:は)?(?:なし|無し|抜き)/i.test(t) ? [{ set: "project.noPrices", to: true }] : []), ...(at && !f.fixed?.includes("project.timezone") ? [{ set: "project.timezone", to: at }] : [])], out: kind ? ["theme.preset"] : [], say: kindsTo(all).say };
}
/** What a video is about can name a kind too ("yoga"): it joins the kinds they pressed, and takes none of them away. */
const withPicks = (/** @type {any} */ got, /** @type {any} */ f) => { const had = f.picked?.() || []; if (!had.length) return got; return { ...got, say: null, changes: got.changes.map((/** @type {any} */ c) => (c.set === "drafts.kinds" ? { ...c, to: [...new Set([...had, ...c.to])].slice(0, 3) } : c)) }; };
/* A project that is set up already: their words are a change to it, never what it is about. What they do not name stays. */
const DOORS = /** @type {[string, {en: string, ja: string}][]} */ ([["networks", T("Where it posts", "投稿先")], ["video", T("The kinds of video", "動画の種類")], ["pace", T("How many a week", "週の本数")], ["name", T("The name", "名前")]]);
/** What is left of a sentence without the names of networks, kinds, places and numbers: nothing is left of "TikTok too, three a week". */
const bareOf = (/** @type {string} */ t, /** @type {any} */ f) => {
  const nets = f.networks.flatMap((/** @type {any} */ n) => [n.name, short(n), n.name.split(/[ (]/)[0], n.id]).concat(Object.keys(ALSO)).filter((/** @type {string} */ w) => w.length > 1 || /^x$/i.test(w)).sort((/** @type {string} */ a, /** @type {string} */ b) => b.length - a.length).map((/** @type {string} */ w) => { const e = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); return /^[\x20-\x7e]+$/.test(w) ? `(?<![a-z])${e}(?![a-z])` : e; });
  let x = t.replace(new RegExp(nets.join("|"), "gi"), " "); const kind = kindOf(bare(t), f); if (kind) return "";
  for (const [from, to] of hits(x, f).flatMap((/** @type {any} */ h) => h.at)) x = x.slice(0, from) + " ".repeat(to - from) + x.slice(to);
  for (const [, en, ja] of PLACES) x = x.replace(new RegExp(`\\b(?:${en})\\b|${ja}`, "g"), " ");
  return x.replace(/\b(?:one|two|three|four|five|six|seven|once|twice|daily|every ?day)\b|毎日|週[に]?[一二三四五六七]?/gi, " ");
};
/** What they want changed. A door that is pressed asks its own question; null: it is no wish, or nothing in it is a setting. */
function revise(/** @type {string} */ text, /** @type {any} */ f) {
  const door = DOORS.find(([, w]) => [plain(w.en), w.ja].includes(plain(text))); if (door) return { changes: [], ask: door[0] };
  const other = /\b(?:rename|(?:change|set) (?:the|its|our|my)(?: \w+)? name)\b.*?\b(?:to|as)\s+["“]([^"”]{1,60})["”]/i.exec(text) || /\b(?:[Rr]ename|(?:[Cc]hange|[Ss]et) (?:the|its|our|my)(?: \w+)? name)\b.*?\b(?:to|as)\s+["“]?(.{1,60}?)["”]?(?=[,.;!\n]|\s+(?:and|but)\s+(?:also\s+|please\s+|then\s+)?(?:post|publish|add|put|take|remove|stop|make|show|use|drop|never|turn|set|change)\s+\S|$)/.exec(text) || /\b(?:our|its|the|my)(?: \w+)? name is (?:now )?["“]?([A-Z].{1,60}?)["”]?(?: now)?(?=[,.;!\n]|$)/.exec(text) || /^[「『"“]?([^」』"”。、]{1,40}?)[」』"”]?(?:という|って)名前に.*$/.exec(text) || /(?:^|(?:プロジェクト|チャンネル|お?店|ブランド)の)名前を(?!別|他|ほか|もっと|新し|変)、?[「『"“]?([^」』"”。、]{1,40}?)(?<!よう|まま|元|[一-龠ァ-ヶー]語)[」』"”]?(?:に(?:し|変え|変更|直し)|でお願い).*$/.exec(text) || /(?:プロジェクト|チャンネル|お?店|ブランド)名[をは]、?[「『"“]?([^」』"”。、]{1,40}?)[」』"”]?(?:に(?:し|変え|変更|直し)|です|で(?:お願い|。|$)).*$/.exec(text), by = nameIn(text), named = /\b(?:my|this|the|that|a) (?:\w+ )?(?:video|reel|clip|song|theme|post|photo)\b|(?:動画|曲|テーマ)(?:名|の名前)/i.test(text) ? "" : (other ? other[1] : by.name).replace(/\s+now$/i, ""), t = other ? text.replace(other[0], " ") : by.name ? by.rest : text;  // what a name says is not a wish: "Quick Yoga"
  if (/\b(?:week|videos?|posts?)\b.*\btoo (?:much|many|few)\b|\btoo (?:many|few) (?:videos?|posts?)\b|(?:週|本|投稿).{0,8}(?:多|少な)すぎ/i.test(text) || !f.pace && /^\W*(?:post )?(?:less|more)(?: often)?\W*$/i.test(text)) return { changes: [], ask: "pace" };
  if (/^\W*(?:(?:post|publish)(?: it| everything)? )?(?:(?:on|to) )?(?:all|every)(?: the| my)? networks?\W*$|(?:全部|すべて|全て)のSNS(?:に|で)?(?:も)?(?:出|投稿)?(?:したい|して)?[。\s]*$/i.test(text)) return { changes: [], ask: "networks" };
  const again = f.planned && /^\W*(?:actually|no|make it|rather|sorry|やっぱり|いや)?[\s,、]*(\d|one|two|three|four|five|six|seven|[一二三四五六七])(?:本|回)?(?: (?:videos?|posts?|times))?(?:に(?:して)?|で)?[\s.。!]*$/i.exec(text), count = again ? weekly(again[1], true) : 0; if (count > 0 && count < 8) return { changes: [{ set: "goals.make", to: count }, { set: "goals.post", to: count }], say: null };
  const sort = sortOf(text, (x) => bareOf(x, f)), wish = sort === "wish" || named && sort !== "moved" && (sort || !/^[a-z]/.test(named) && !/[?？]\s*$/.test(text) && !/^\W*(?:how|where|what|why|can i|is|do|does)\b/i.test(text)); if (!sort && !wish) return null;
  const say = /** @type {{en: string, ja: string}[]} */ ([]);
  const list = (/** @type {string} */ id, /** @type {(x: string) => string[]} */ read, max = 99) => {
    const had = f.now[id] || [], swap = /^(.*?)\binstead of\b(.*)$/i.exec(t) || /^(?:(.*?))(?:じゃなく|ではなく)て?、?(.*)$/.exec(t), ja = swap && /じゃなく|ではなく/.test(t);
    if (swap) { const go = read(ja ? swap[2] : swap[1]), out = read(ja ? swap[1] : swap[2]); return go.length ? [...new Set([...had.filter((/** @type {string} */ x) => !out.includes(x)), ...go])].slice(-max) : null; }
    let got = /** @type {string[]} */ (had), hit = false, only = false;
    for (const p of parts(t)) {
      const all = /\beverything (?:but|except)\b|以外/i.test(p.t), said = read(names(p.t)); if (!said.length) continue;
      const alone = all || p.does === "only" || p.does === "new" && id !== "networks";
      hit = true; got = alone ? (all ? had.filter((/** @type {string} */ x) => said.includes(x) === /以外.{0,8}(?:やめ|外|消|なし)|\b(?:stop|remove|drop|turn off|quit)\b/i.test(p.t)) : only ? [...got, ...said] : said) : p.does === "take" ? got.filter((x) => !said.includes(x)) : [...got, ...said]; only = alone;
    }
    if (!hit) return null;
    got = [...new Set(got)];
    if (got.length > max) say.push(T(`${NUMBERS[max][0].toUpperCase()}${NUMBERS[max].slice(1)} at a time, so the oldest made room.`, `一度に${max}つまでなので、いちばん前のものと入れ替えました。`));
    return got.slice(-max);
  };
  const nets = wish ? list("networks", (x) => netsIn(x, f)) : null, kinds = wish ? list("drafts.kinds", (x) => kindsIn(x, f).map((/** @type {any} */ k) => k.id), 3) : null, n = wish ? weekly(t) : 0;
  if (nets && !nets.length || kinds && !kinds.length) return { changes: [], say: T("One has to stay. Say which one to use instead, and I swap them.", "ひとつは残ります。代わりに使うものを書いてください。入れ替えます。") };
  const city = /\b(?:to|on|use|in|by|with)\s+([A-Z][\w ]{1,24}?) time\b/.exec(t)?.[1] || /(?:^|[、。\s])([^、。\s]{2,12}?)(?:の)?時間(?:に|で)/.exec(t)?.[1];
  const clock = wish && (/\b(?:clock|time ?zone)\b|時間帯|時計/i.test(t) ? zoneOf(/\b(?:to|is|be)\s+([^,.;!]+)/i.exec(t)?.[1] || t.split(/(?:時間帯|時計)[をはが]/)[1]?.replace(/(?:に|へ).*$/, "") || "") : city ? zoneOf(city) : ""), at = (clock && clock.includes("/") ? clock : "") || placeZone(sort === "moved" ? t.replace(/\b(?:moved to|based in|live in)\b/i, "in") : t);
  const own = sort === "about" ? sentence(t.replace(/^((?:i|we)(?: now)? \w+ an? [\w ]+?) now\b/i, "$1"), f).changes.find((/** @type {any} */ c) => c.set === "project.about") : null;
  // "We also teach pilates": what it was about before stays, in front.
  const old = String(f.now["project.about"] || "").trim(); if (own && old && (/\b(?:also|too|as well)\b/i.test(t) || /も(?:教|売|作|や|焼|し)/.test(t))) own.to = `${old.replace(/[.。]$/, "")}${/[ぁ-んァ-ヶ一-龠]/.test(old) ? "。" : ". "}${t.trim().replace(/[.。]$/, "")}`;
  if (own && own.to.length > 160) return { changes: [], say: T("That makes the description longer than its 160 letters. Say in one short sentence all that you do, and it takes the place of the old one.", "説明が160文字を超えます。していることを短い一文でまとめて書いてください。いまの説明と入れ替わります。") };
  const prices = wish && /\bprices?\b|値段|価格/i.test(t) ? pricesOut(parts(t).find((p) => /\bprices?\b|値段|価格/i.test(p.t))?.t || t) : null;
  const changes = [...(named && sort !== "moved" ? [{ set: "project.name", to: named }] : []), ...(own ? [own] : []), ...(kinds ? [{ set: "drafts.kinds", to: kinds }] : []), ...(nets ? [{ set: "networks", to: nets }] : []), ...(n > 0 && n < 8 ? [{ set: "goals.make", to: n }, { set: "goals.post", to: n }] : []),
    ...(prices !== null ? [{ set: "project.noPrices", to: prices }] : []), ...(at ? [{ set: "project.timezone", to: at }] : [])];
  if (!changes.length && wish && /\b(?:fewer|less|more) (?:videos?|posts?)\b|\bpost\w* (?:less|more)(?: often)?\b|(?:動画|投稿|本数)を?(?:もっと)?(?:増や|減ら)/i.test(t)) return { changes: [], ask: "pace" };
  return changes.length ? { changes, say: say[0] || null } : null;
}
/** What this project may change: a name that its own file gives is not offered. */
const doorsOf = (/** @type {any} */ f) => DOORS.filter(([id]) => !SCRIPT.find((s) => s.id === id)?.sets.every((x) => f?.fixed?.includes(x)));
const MEND = { id: "change", sets: /** @type {string[]} */ ([]), ask: T("What can I do for you?", "どうしましたか？"), why: T("Ask where something is, or say what to change.", "場所を聞くことも、設定を変えることもできます。"), hint: T("Post on LinkedIn too", "LinkedInにも投稿したい"), whyLook: T("Settings are changed in the main studio.", "設定は、もとのスタジオで変えられます。"), hintLook: T("How do I add my videos?", "動画はどこから入れますか？"),
  choices: (/** @type {any} */ f, /** @type {string} */ lang) => [...ASKS, ...doorsOf(f).map(([, w]) => w)].map((w) => pick(w, lang)), read: revise };
/** One theme at a time: a new first video takes the place of the old one. */
const story = (/** @type {string} */ id) => ({ changes: [{ set: "theme.preset", to: id }], out: ["theme.preset"] });
/** Each question: what it sets, its words and why it is asked, the answers to press, the best guess (best) and the reason for it (because).
 *  A question that is only asked when somebody presses its piece on the page has `tap`. */
export const SCRIPT = [
  { id: "video", sets: ["drafts.kinds"], many: true, ask: T("What kind of videos do you want to make?", "どんな種類の動画を作りますか？"), again: T("And what kind of videos suit it?", "では、どんな種類の動画にしますか？"), why: T("Pick up to three. Cuts, pace, sound and words follow.", "3つまで。つなぎ方、テンポ、音、文字が変わります。"), because: T("One is quick to watch, one shows who you are.", "気軽に見られる動画と、人柄が伝わる動画です。"), hint: T("Vlogs about my bakery", "パン屋「こむぎ」のVlog"),
    choices: (/** @type {any} */ f, /** @type {string} */ lang) => (f.kinds || []).map((/** @type {any} */ k) => pick(k.name, lang)),
    best: (/** @type {any} */ f, /** @type {string} */ lang) => ["viral", "behind"].map((id) => (f.kinds || []).find((/** @type {any} */ k) => k.id === id)).filter(Boolean).map((k) => pick(k.name, lang)),
    // Only kinds: they are the answer. More than that is a whole sentence, and it is read as one.
    read: (/** @type {string} */ t, /** @type {any} */ f) => { const only = kindsOnly(t, f), some = only || f.about?.() && kindsIn(without(t), f); if (some) return some.length ? { changes: [kindsTo(some).set], say: kindsTo(some).say } : null; return sentence(t, f); } },
  { id: "kind", sets: ["project.about", "theme.preset"], ask: T("What are they about?", "何についての動画ですか？"), why: T("It picks your first video. Or say it all in your own words.", "最初の動画が決まります。自由に書いても大丈夫です。"), hint: T("A bakery called Mud & Moon", "小さなパン屋「こむぎ」"), any: (/** @type {any} */ f, /** @type {string} */ lang) => (has(f, "day-here") ? pick(KINDS.find((k) => k.preset === "day-here")?.say, lang) : pick(f.presets.find((/** @type {any} */ p) => p.own)?.own, lang)),
    choices: (/** @type {any} */ f, /** @type {string} */ lang) => KINDS.filter((k) => has(f, k.preset)).map((k) => pick(k.say, lang)),
    read: (/** @type {string} */ t, /** @type {any} */ f) => { const p = f.presets.find((/** @type {any} */ x) => x.own && [x.own.en, x.own.ja].map(plain).includes(plain(t))), k = KINDS.find((x) => [x.say.en, x.say.ja].map(plain).includes(plain(t)) && has(f, x.preset));
      return p ? { ...story(p.id), changes: [{ set: "theme.preset", to: p.id }, { set: "project.about", to: t }] } : k ? { ...story(k.preset), changes: [{ set: "theme.preset", to: k.preset }, { set: "project.about", to: t }] } : withPicks(sentence(t, f), f); } },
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

/** @param {{setup: ReturnType<typeof import("./setup.mjs").createSetup>, launch: (system: string) => any, zone?: string, restMs?: number, changed?: () => void, whyBad?: (text: string) => string, help?: ReturnType<typeof createHelp>}} use */
export function createSetupChat({ setup, launch, help = createHelp(), zone = "", changed = () => {}, whyBad = () => "failed", restMs = REST_MS }) {
  /** @type {any} */ let proc = null, facts = /** @type {any} */ (null), mode = "", busy = false, why = "", lang = "en", turn = /** @type {any} */ (null), rest = /** @type {any} */ (null), starting = /** @type {Promise<void>|null} */ (null), first = /** @type {any} */ (null), ours = /** @type {any} */ (null);
  const talk = () => setup.state().waiting?.talk || [], left = /** @type {Set<string>} */ (new Set());  // left: the questions they skipped in this chat
  const L = () => /** @type {"en"} */ (lang);
  const form = (/** @type {any} */ x) => { const best = x.best?.(facts, lang, zone); return { ask: (x.again && planned(SCRIPT.find((s) => s.id === "kind")) ? x.again : x.ask)[lang], choices: x.choices?.(facts, lang, zone) || [], sets: x.sets[0], ...(x.many ? { many: true } : {}), ...(best ? { best, because: x.because?.[lang] } : {}), ...(x.why ? { why: x.why[lang] } : {}), ...(x.hint ? { hint: x.hint[lang] } : {}), ...(x === MEND && facts?.viewOnly ? { why: MEND.whyLook[lang], hint: MEND.hintLook[lang] } : {}) }; };
  const isAsk = (/** @type {any} */ s, /** @type {string} */ say) => [s.ask, s.again].some((a) => a && (say === a.en || say === a.ja));
  /** A question that waits for a press on its piece is asked all the same when the words named no kind of place: something has to be the first video. */
  const wanted = (/** @type {any} */ s) => !s.tap || planned({ sets: ["project.about"] }) && !planned(s);
  /** The settings as they will be when the plan is pressed: "and Pinterest too" goes on from the wish before it. */
  const seen = () => ({ ...facts, planned: (setup.state().waiting?.rows || []).some((/** @type {any} */ r) => r.set === "goals.make"), now: { ...facts.now, ...Object.fromEntries((setup.state().waiting?.rows || []).filter((/** @type {any} */ r) => ["networks", "drafts.kinds", "project.about"].includes(r.set)).map((/** @type {any} */ r) => [r.set, r.to])) } });
  /** The next built-in question: not one that was asked before, nor one whose settings are fixed here, nor one the plan answers already. */
  // Asked from the "?" of any page (helping), it is never the seven questions: somebody with three hundred videos may have no kind chosen.
  let helping = false;
  /** A project in use is asked nothing (setup.inUse). */
  const isSet = () => helping || Boolean(facts && setup.has?.(facts).length);
  const next = (/** @type {any} */ but = null) => { if (isSet()) return null; const p = setup.state().waiting, rows = [...(p?.rows || []), ...(p?.had || [])], said = talk();
    return SCRIPT.find((s) => wanted(s) && s !== but && !left.has(s.id) && !s.sets.every((x) => facts.fixed.includes(x)) && !rows.some((/** @type {any} */ r) => s.sets.includes(r.set)) && !said.some((/** @type {any} */ t) => t.who === "agent" && isAsk(s, t.say))); };
  /** Everything was left out and nothing is planned: the first question again, for "ready" would be a lie. */
  const start_ = () => { const p = setup.state().waiting; if (isSet()) return p?.rows.length ? null : MEND; return p?.rows.length || p?.had?.length ? null : SCRIPT.find((s) => !s.sets.every((x) => facts.fixed.includes(x))) || null; };
  /** The built-in question that is open now: the last thing asked. */
  const open_ = () => { const q = setup.state().waiting?.questions?.[0]?.ask || (talk().length ? talk().findLast((/** @type {any} */ t) => t.who === "agent")?.say : ""); const sets = setup.state().waiting?.questions?.[0]?.sets; return q ? [...SCRIPT, MEND].find((s) => isAsk(s, q)) || SCRIPT.find((s) => !s.tap && sets && s.sets.includes(sets)) || null : first || next() || (isSet() ? MEND : null); };
  /** What the answer is about, as the page sees the question now. */
  const about_ = () => { const p = setup.state().waiting; return p?.talk?.length ? p.questions?.[0]?.sets || "" : (first || next() || (isSet() ? MEND : SCRIPT[0])).sets[0] || ""; };
  /** The agent that fills the plan from outside; "" when it is this chat. */
  const outside = () => { const by = setup.state().waiting?.by; return by && by !== "chat" ? by : ""; };
  const planned = (/** @type {any} */ s) => { const p = setup.state().waiting; return [...(p?.rows || []), ...(p?.had || [])].some((/** @type {any} */ r) => s.sets.includes(r.set)); };
  const hello = () => form(first || next() || (isSet() ? MEND : SCRIPT[0]));
  /** What the settings are, with the kinds of video the plan holds by now: they choose the first story. */
  const known = async () => { const f = await setup.facts(); f.picked = () => [...(setup.state().waiting?.rows || []), ...(setup.state().waiting?.had || [])].find((/** @type {any} */ r) => r.set === "drafts.kinds")?.to || f.now["drafts.kinds"] || []; f.about = () => planned({ sets: ["project.about"] }); return f; };
  const state = () => ({ mode, busy, why, quick: QUICK[L()], words: WORDS, kinds: VIDEO, groups: FILE.groups, helps: isSet(), ...(facts?.viewOnly ? { viewOnly: true } : {}), doors: isSet() ? doorsOf(facts).map(([, w]) => pick(w, lang)) : [], hello: mode && !talk().length ? hello() : null, has: facts ? setup.has?.(facts) || [] : [] });
  /** Left alone for a while, the program is let go; the next answer starts it again and tells it what was said. */
  const wait = () => { clearTimeout(rest); rest = setTimeout(close, restMs); rest.unref?.(); };
  const close = () => { clearTimeout(rest); const p = proc; proc = null; p?.kill(); };

  /** One program for one chat: a second tab that opens while the first still starts waits for the same one. */
  const start = () => (starting ||= begin().finally(() => { starting = null; }));
  async function begin() {
    facts ||= await known();
    const v = await setup.options(facts);
    if (proc) return;  // another tab was faster: its program answers here too, and none is left behind with nobody to close it
    const p = (proc = launch(chatBrief(v, lang, help.pageMap(), isSet())));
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
        const b = "set" in x ? { changes: [{ set: x.set, to: x.to, why: x.why }] } : "out" in x ? { take_out: [String(x.out)] } : "ask" in x ? { questions: [x] } : x.done ? (setup.state().waiting?.questions.length ? null : { ready: true }) : "say" in x && !quiet ? { say: x.say, ...(x.go && isSet() ? { go: help.known(x.go) } : {}) } : null;
        if (!b) return;
        if (x.set === "project.name" && quickOf(text) && !talk().some((/** @type {any} */ t) => t.who === "you" && t.say.toLowerCase().includes(String(x.to).trim().toLowerCase()))) return;  // "Choose for me" gives nobody a name
        try { await setup.propose({ add: true, keep: true, ...b }, "", facts); got++; } catch (e) { if (!(e instanceof SetupError)) throw e; bad.push(e.message); }
      };
      const clock = setTimeout(() => { turn?.end("long"); close(); }, TURN_MS);
      turn = { of: proc, take: (/** @type {string} */ l) => { line = line.then(() => (setup.state().waiting ? one(l) : undefined)).catch((e) => { console.error("[setup chat]", e.message); }); },
        end: (/** @type {string} */ w) => { if (over) return; over = true; clearTimeout(clock); line.then(() => { turn = null; ok({ bad, why: w, got }); }); } };
      proc.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content: text } })}\n`);
    });
  }

  /** Get ready before the first answer: the program needs a second to start. */
  async function open(l = "en", help_ = /** @type {boolean|undefined} */ (undefined)) {
    const now = l === "ja" ? "ja" : "en";
    if (now !== lang && !busy) { close(); if (mode === "agent") mode = ""; }  // it was told to answer in the other language
    lang = now;
    const old = setup.state().waiting, was = isSet();
    if (help_ !== undefined && !busy) { helping = help_ && !old?.rows.length; if (isSet() !== was) { close(); if (mode === "agent") mode = ""; first = null; if (old && !old.rows.length && (!old.by || old.by === "chat")) setup.fold(old.id); } }
      // questions that were answered: the next visit starts anew
    if (old && setup.state().waiting && !busy && !old.rows.length && (!old.by || old.by === "chat") && isSet() && (Date.now() - (old.said || old.at) > REST_MS || talk().filter((/** @type {any} */ t) => t.who === "you").length >= MOST)) { setup.fold(old.id); close(); if (mode === "agent") mode = ""; }
    // Read once: on a studio with 500 videos it takes most of a second, and it was read up to four times (30 Dec 2026).
    let read = false; const look = async () => { facts = await known(); read = true; };
    const cold = old && Date.now() - (old.said || old.at) > REST_MS;
    if (mode && !busy && (!talk().length || cold)) try { await look(); } catch (e) { if (!(e instanceof SetupError)) throw e; }  // changed since the chat before
    if (!mode || (mode === "script" && !talk().length)) {
      why = "";
      try { if (!proc) { if (!read) await look(); await start(); } mode = "agent"; if (!busy) wait(); } catch (e) { if (e instanceof SetupError) throw e; if (!read) await look(); mode = "script"; }
    }
    // A first setup that was begun and left, in a studio that is in use by now: what was said stays in the plan, its question goes.
    const p = setup.state().waiting;
    if (p && !busy && facts && p.used !== true && p.questions.length && !outside() && setup.inUse?.(facts)) { await setup.propose({ add: true, questions: [form(MEND)] }, "", facts); first = null; ours = MEND; }
    // The page is in the other language now: its open question too.
    const q = busy ? null : setup.state().waiting?.questions, at = q?.length === 1 && facts && !outside() ? [...SCRIPT, MEND].find((s) => [s.ask, /** @type {any} */ (s).again].some((a) => a && a.en !== a.ja && a[lang === "ja" ? "en" : "ja"] === q[0].ask)) : null;
    if (at) { await setup.propose({ add: true, questions: [form(at)] }, "", facts); ours = at; }
    return state();
  }

  async function script(/** @type {string} */ text, /** @type {any} */ s) {
    facts = await known();
    const quick = quickOf(text) || (NO_IDEA.test(text.trim()) ? "choose" : undefined), l = L(), bestOf = (/** @type {any} */ x) => { const b = (x.best || x.any)?.(facts, lang, zone); return Array.isArray(b) ? b.join(", ") : b || ""; };
    let taken = false, stay = false, say = /** @type {any} */ (null), go = /** @type {string[]} */ ([]);
    const tell = (/** @type {any} */ a) => { stay = true; say = a.say; go = a.go || []; };
    /** An answer into the plan. false: it does not fit the question. A name that another project has is asked again, and the rest of the sentence stays. */
    const take = async (/** @type {any} */ x, /** @type {string} */ t) => {
      const got = x.read(t, x === MEND ? seen() : facts), changes = got?.changes?.filter((/** @type {any} */ c) => !facts.fixed.includes(c.set));
      if (!got) return false;
      const put = async (/** @type {any[]} */ list) => { if (list.length) await setup.propose({ add: true, changes: list, take_out: got.out || [] }, "", facts); };
      try { await put(changes); } catch (e) {
        if (!(e instanceof SetupError)) throw e;
        if (e.code !== "name_taken") return false;
        taken = true;
        try { await put(changes.filter((/** @type {any} */ c) => c.set !== "project.name")); } catch (e2) { if (!(e2 instanceof SetupError)) throw e2; return false; }
      }
      stay = Boolean(got.stay) && x.id !== "name"; say = got.say || null;
      return true;
    };
    let ok = true;
    if (s === MEND && !quick) {
      const got = revise(text, seen()), door = got?.ask && SCRIPT.find((x) => x.id === got.ask), small = /^\W*(?:hi|hello|hey|good (?:morning|afternoon|evening)|こんにちは|おはよう(?:ございます)?|こんばんは|はじめまして)\W*$/i.test(text) ? HELLO : /^\W*(?:thanks?|thank you|great|perfect|ok(?:ay)?|cool|ありがとう(?:ございます)?|了解(?:です)?|わかりました)(?: (?:so much|a lot|very much|you))?\W*$/i.test(text) ? THANKS : null, found = got || small ? null : await help.helpFor(text);
      if (door && door.sets.every((/** @type {string} */ x) => facts.fixed.includes(x))) return void await setup.propose({ add: true, say: LOCKED(door.sets, facts.viewOnly)[l], questions: [form(MEND)] }, "", facts);
      if (door) return void await setup.propose({ add: true, questions: [form(door)] }, "", facts);
      const rows_ = () => setup.state().waiting?.rows || [], was = rows_(), shut = (got?.changes || []).map((/** @type {any} */ c) => c.set).filter((/** @type {string} */ x) => facts.fixed.includes(x));  // "It is set that way already" was said about a name that cannot be changed here
      if (shut.length && shut.length === got.changes.length) tell({ say: LOCKED(shut, facts.viewOnly) });
      else if (got) ok = got.changes.length ? await take(MEND, text) : (tell(got), true);
      else if (was.length && /^\W*(?:never ?mind|cancel(?: that| it)?|forget (?:it|that)|stop|undo|no|no,? (?:keep|leave) (?:it|the old).*|(?:keep|leave) (?:it|everything) as it (?:is|was)|やっぱり(?:いい|やめ).*|やめ(?:る|ます|て|ておきます)|取り消し.*|キャンセル.*|元のまま.*)\W*$/i.test(text)) tell({ say: KEPT });
      else if (small) tell({ say: small });
      else if (found) tell(found);
      else if (orders(text, "")) tell({ say: CANNOT2, go: NOT_SURE.go });
      else if (/\b(?:videos?|kinds?|reels?)\b|動画|種類/i.test(text) && asksBack(text, "") && kindsIn(text, facts).length) tell({ say: replyTo(text, facts) });
      else tell(NOT_SURE);
      // Nothing came of it: it was so before, or it takes back what waited. A network that is on may still need its sign-in.
      if (got?.changes.length && ok && !say) { const rows = rows_(), named = got.changes.some((/** @type {any} */ c) => c.set === "networks"); if (was.some((/** @type {any} */ r) => !rows.some((/** @type {any} */ x) => x.set === r.set))) say = BACK; else if (JSON.stringify(rows) === JSON.stringify(was)) { say = SO; if (named) go = ["accounts"]; } }
      if (ok && shut.length) say = LOCKED(shut, facts.viewOnly);
    } else if (quick === "rest" && isSet()) { /* it is set up: there is no rest to fill in */ }
    else if (quick === "rest") for (const x of SCRIPT) { const b = wanted(x) && !planned(x) && bestOf(x); if (b) await take(x, b); }
    else if (s && !quick && (orders(text, s.id) || asksBack(text, s.id))) tell(orders(text, s.id) ? { say: CANNOT } : (!kindsIn(text, facts).length && await help.helpFor(text, false)) || { say: replyTo(text, facts) });
    // How often, said before it is asked: it was "I did not get that", and "twice a week" became what the project is about.
    else if (s && !quick && s.id !== "pace" && (s.id !== "name" || /week|週/i.test(text)) && PACE_ONLY.test(text) && weekly(text)) { ok = await take(SCRIPT.find((x) => x.id === "pace"), text); stay = true; }
    // A change of mind, whatever is being asked: other kinds, or another name.
    else if (s && !quick && s.id !== "video" && (CHANGE.test(text) || s.id === "kind" && (kindsOnly(text, facts)?.length || 0) > 2) && kindsOnly(text, facts)) { ok = await take(SCRIPT[0], text); stay = true; }
    else if (s && !quick && !["video", "kind", "name"].includes(s.id) && nameIn(text).name && sentence(text, facts).stay) { ok = await take(/** @type {any} */ ({ id: "", sets: [], read: sentence }), text); stay = true; }
    else if (s && quick !== "skip") { const t = quick === "choose" ? bestOf(s) : text; ok = !t || await take(s, t); }
    if (quick === "skip" && s) left.add(s.id);
    // Their first words said what it is about and not which kind: that is asked once more, in words that go on from there.
    const q = taken ? SCRIPT.find((x) => x.id === "name") : quick === "rest" ? null : !ok || stay || s?.again && !quick && !planned(s) && !talk().some((/** @type {any} */ t) => t.who === "agent" && isAsk(s, t.say)) ? s : next(s) || start_();
    await setup.propose({ add: true, ...(taken ? { say: TAKEN[l] } : !ok ? { say: AGAIN[l], go } : say ? { say: say[l], go } : {}), ...(q ? { questions: [form(q)] } : { ready: true }) }, "", facts);
  }

  /** A question about one piece of the page, because the person pressed it. */
  async function ask(/** @type {string} */ about, l = lang) {
    const s = SCRIPT.find((x) => x.id === about);
    if (!s) throw new SetupError(`about: one of ${SCRIPT.map((x) => x.id).join(", ")}`);
    await alone(l, async () => {
      if (s.sets.every((x) => facts.fixed.includes(x))) throw new SetupError(facts.viewOnly ? LOCKED([], true)[L()] : "That is fixed in this project.", "fixed", 409);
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
    // The settings could not be read before (the Python service was starting): try again before anything is written down.
    if (!facts) { busy = true; try { facts = await known(); } finally { busy = false; } }
    if (talk().filter((/** @type {any} */ t) => t.who === "you").length >= MOST) throw new SetupError("That is a long chat. Set up what is there, then start again for the rest.", "too_long", 409);
    const now = sets && quickOf(text) !== "rest" ? about_() : "";
    if (now && now !== sets) throw new SetupError("The question changed in the meantime. Please answer the one you see now.", "conflict", 409);
    // An agent outside asked: the answer waits there for it (setup_options gives it back), and nobody else reads it.
    if (outside()) { setup.hear(text); changed(); return; }
    if (!talk().length) left.clear();
    const before = talk(), was = isSet() && before.length && !setup.state().waiting?.questions.length ? MEND : open_(), put = before.length ? null : first;
    busy = true; why = ""; clearTimeout(rest);
    try {
      setup.hear(text, "chat", facts); changed();
      await open(l);
      const gone = () => { if (!mode || !setup.state().waiting) throw new SetupError("That plan was put away in the meantime.", "conflict", 409); };
      gone();
      const s = was || (before.length ? null : put || (isSet() ? MEND : SCRIPT[0])); first = null;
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
      const g = isSet() ? await Promise.race([Promise.all([help.guide().catch(() => null), help.nets()]), new Promise((ok) => setTimeout(ok, 1500, null))]) : null;  // how the project stands now; a slow read keeps nobody waiting
      const r = await send(`${g?.[0] ? `Now: ${help.nowLine(g[0], g[1])}\n` : ""}${so}${asked ? `(The page asked: ${asked}) They say: ` : ""}${text}`);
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
        // A place they named comes before both: "trips by train from Zurich" lives by the clock of Zurich.
        const there = !isSet() && !facts.fixed.includes("project.timezone") && setup.state().waiting?.rows.length && !planned(clock) && talk().filter((/** @type {any} */ t) => t.who === "you").map((/** @type {any} */ t) => placeZone(t.say)).find(Boolean);
        if (there) await setup.propose({ add: true, changes: [{ set: "project.timezone", to: there }] }, "", facts);
        const own = !there && zone && !isSet() && !facts.fixed.includes("project.timezone") && setup.state().waiting?.rows.length && !planned(clock) && (rest || facts.now["project.timezone"] === zone);
        if (own) await setup.propose({ add: true, changes: [{ set: "project.timezone", to: zone }] }, "", facts);
        const ask = !there && zone && !isSet() && !facts.fixed.includes("project.timezone") && !planned(clock) && !talk().some((/** @type {any} */ t) => t.who === "agent" && isAsk(clock, t.say)) ? clock : null;
        const p = setup.state().waiting, q = p?.rows.length ? ask : next() || start_();
        if (q) { await setup.propose({ add: true, questions: [form(q)] }, "", facts); ours = q; }
        else if (!p?.ready) await setup.propose({ add: true, ready: true }, "", facts);
      }
    } finally { busy = false; wait(); changed(); }
  }
  const told = new WeakSet();
  return { open, ask, here, hear, state, close: () => { close(); mode = ""; why = ""; first = ours = null; } };
}
