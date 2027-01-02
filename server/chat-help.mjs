/**
 * FILE: server/chat-help.mjs
 * PURPOSE: The chat's answers for somebody who is lost: where a thing is done, what to do now, and why nothing goes out.
 * OVERVIEW: shared/answers.json holds what people ask, one short answer each and the page where it is done. helpFor() reads
 *           a question with patterns, for a studio without Claude; "what now" and "why is nothing posted" are answered from
 *           the project itself: its open problems, what waits for a yes, what is booked. pageMap() and nowLine() tell an
 *           agent the same, so that it sends nobody to a page that is not there.
 * DEPENDENCIES: shared/answers.json; guide.mjs and problems.mjs (their answers)
 * USAGE: import { createHelp } from "./chat-help.mjs"  (server/review.mjs, for server/setup-chat.mjs and GET /api/guide?ask=)
 * NOTES: It opens pages and changes nothing. What is a wish and what is a question: chat-wish.mjs. A question that names a
 *        network is answered from that network's own state, and what cannot be seen from here is said to be so.
 */
import { readFileSync } from "node:fs";

export const ANSWERS = JSON.parse(readFileSync(new URL("../shared/answers.json", import.meta.url), "utf8"));
const T = (/** @type {string} */ en, /** @type {string} */ ja) => ({ en, ja });
/** The questions to press, for who does not know what can be asked. */
export const ASKS = [T("What should I do now?", "今、何をすればいいですか？"), T("Why is nothing going out?", "投稿が出ないのはなぜですか？"), ...["add", "make"].map((id) => { const a = ANSWERS.answers.find((/** @type {any} */ x) => x.id === id); return T(a.en.q, a.ja.q); })];

const LOST = /\bwhat (?:now|next)\b|\bwhat (?:should|shall|do|can|must) i do\b(?! (?:with|about|to|if))|\bwhere (?:do|should|shall) i (?:start|begin)\b|\b(?:i['’]?m|i am|we are|feel(?:ing)?) (?:\w+ )?(?:lost|stuck|confused)\W*$|^\W*(?:please |can you |i need |i want )?(?:help|lost|stuck|confused)(?: me)?(?: please)?\W*$|\bnext step\b|何(?:を|から)(?:すれば|したら|やれば|始め)|次(?:は|に)(?:何|なに|どう)|困って|迷って|(?:使い方|やり方)(?:が|は)?(?:わから|分から)|^(?:ヘルプ|助けて)/i;
const STILL = /\b(?:why|nothing|not(?! want)|isn['’]?t|aren['’]?t|doesn['’]?t|didn['’]?t|won['’]?t|no)\b.{0,40}\b(?:post(?:s|ed|ing)?|publish(?:ed|ing)?|go(?:es|ing)? out|went out|upload(?:ed|ing)?|appear(?:ed|ing)?|(?:go(?:ne|ing)?|went|are|is) live)\b|\b(?:posts?|posting|videos?|reels?)\b.{0,24}\b(?:stopped|stuck|missing|fail(?:ed|s|ing)?|not (?:working|out|there))\b|(?:投稿|予約|公開|アップ)\S{0,8}(?:されない|されていない|されてない|されません|できない|できません|出ない|出ません|止まっ|失敗)|(?:なぜ|どうして|なんで).{0,14}(?:投稿|出ない|出ません)/i;
const WRONG = /\bnothing works\b|うまくいか|\b(?:what(?:['’]s| is) wrong|errors?|problems?|broken|not working|doesn['’]?t work|fail(?:ed|s|ing|ure)?|crash\w*)\b|エラー|不具合|問題|失敗|壊れ|動かない|動きません|おかしい/i;
/** Clips that do not come in are no posts that do not go out. */
const CLIPS = /\b(?:clips?|footage|photos?|files?|folders?)\b|素材|写真|クリップ|ファイル|フォルダ/i;
/** Nothing goes out by itself: the one worry that deserves a plain answer. */
const ALONE = /\bwithout (?:me\b|my\b|asking|telling)|\b(?:by itself|on its own|behind my back)\b.{0,30}\bpost|\bpost\w*\b.{0,30}\b(?:by itself|on its own|behind my back)\b|勝手に|許可なく/i;
/** It did go out, at an hour they do not like: that is the clock, and nothing is stuck. */
const HOUR = /\bat (?:night|midnight|\d+ ?am)\b|middle of the night|夜中|深夜|早朝/i;
/** The next step on the way, as one thing to do. */
const STEP = /** @type {Record<string, {en: string, ja: string}>} */ ({ footage: T("Next, add your clips: choose a folder, or drop videos on the page.", "次は素材です。フォルダーを選ぶか、動画をページに落としてください。"), make: T("Next, make a video: pick a theme and press Make.", "次は動画作りです。テーマを選んで「作る」を押してください。"), review: T("Next, watch your newest video with the sound on, then press Approve or Reject.", "次は確認です。新しい動画を音を出して見て、承認か却下を押してください。"),
  post: T("Next, give an approved video its day and networks.", "次は投稿です。承認した動画に、出す日とSNSを決めてください。"), learn: T("Next, see what people watched, and change one thing in the next video.", "次は結果です。何が見られたかを見て、次の動画でひとつだけ変えてみてください。") });
/** They want somebody else to say yes: no person's approval is ever given for them. */
const YES = /\bapprov\w+\b.{0,24}\b(?:for me|by (?:itself|themselves)|automatically|yourself)\b|\b(?:auto(?:matically)?[ -]?approv\w*|without (?:me |my )?(?:approv\w+|review\w*|yes))\b|(?:代わり|自動|勝手)に?.{0,8}承認|承認(?:なし|無し|しないで|せずに|を自動)/i;
const NEXT = /\bnext (?:post|one)\b|\bnext (?:video|reel)\b.{0,24}\b(?:post|go|out|when)|\bwhen\b.{0,30}\b(?:posted|post|go(?:es)? out|next)\b|\bwhat time\b.{0,30}\b(?:posts?|posted|go(?:es)? out)\b|次の(?:投稿|動画)は?(?:いつ|何時)|(?:投稿|動画)は(?:いつ|何時)|何時に(?:出|投稿)/i;
/** About a post that should be there already. */
const PAST = /\b(?:yesterday|today|last (?:night|week)|did|didn['’]?t|failed|went|has|was|rejected|missing|twice)\b|昨日|今日|きのう|先週|失敗|出て(?:い)?(?:ない|ません|ますか)|出ました|されました/i;
/** What people want to know of a network: is it on, does it work, what is wrong with it. */
const STANDS = /\b(?:connected|working|works?|ready|public|visible|need|needs|on|off|broken|banned|blocked|rejected|down|did|does|is|are|my)\b(?!.*\b(?:free|cost|price)\b)|つなが|動[いか]|使え|出て|凍結|禁止|拒否|公開|だけ|アカウントが/i;
const HOW = /\b(?:how (?:do|to|can)|where)\b|どこ|どう(?:やって|すれば|したら)|には[?？]?$|方法|やり方/i, MUDDLED = /\b(?:lost|stuck|confused|nothing works)\b|困って|うまくいかない|わかりません|分かりません/i;

/** What they look for: "find my snow videos", 「雪の動画を探して」. */
const FINDS = [/\b(?:find|search(?: for)?|look(?:ing)? for|show me|see|where (?:is|are))\s+(?:me )?(?:all )?(?:(?:my|the|a|our|any)\s+)?([\w'’ -]{2,24}?)\s+(?:videos?|reels?)\b/i, /\b(?:videos?|reels?)\s+(?:about|of|with|from|on)\s+(?:(?:my|the|a|our)\s+)?([\w'’ -]{2,30}?)\W*$/i, /^([^、。\s]{1,14}?)(?:について)?の(?:動画|リール)(?:を|は|が)?(?:探|どこ|見つ|見せ|見たい)/];
/** `pages`: the pages of shared/guide.json; `guide`: they and how the project stands (server/guide.mjs).
 *  `nets`: every network with its name, whether this project uses it, and whether it is connected (null: not to be seen from here).
 *  @param {{guide?: () => Promise<any>, pages?: any, problems?: () => any[], zone?: () => string, nets?: () => Promise<{id: string, name: string, used: boolean, ok: boolean | null}[]>}} use */
/** Somebody who wants it to stop is not told how to make it go out ("nothing goes out" read as a fault, 2 Jan 2027). */
const AWAY = /\b(?:stop|pause)\b.{0,40}\b(?:everything|all|nothing)\b|\bso (?:that )?nothing\b|\b(?:go(?:ing)?|am|be|i['’]m) away\b|留守|止めたい/i;
export function createHelp({ guide = async () => ({}), pages = {}, problems = () => [], zone = () => "", nets = async () => [] } = {}) {
  const open = () => problems().filter((p) => p.level === "red" || p.level === "amber").sort((a, b) => (a.level === "red" ? 0 : 1) - (b.level === "red" ? 0 : 1));
  const to = (/** @type {any} */ p) => (String(p.fix?.href || "").startsWith("#/") ? p.fix.href.slice(2) : "");
  const step = (/** @type {any} */ g, /** @type {string} */ id) => g.steps?.find((/** @type {any} */ s) => s.id === id)?.n || 0;
  const when = (/** @type {string} */ at, /** @type {string} */ lang) => { try { return new Intl.DateTimeFormat(lang === "ja" ? "ja-JP" : "en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", ...(zone() ? { timeZone: zone() } : {}) }).format(new Date(at)); } catch { return ""; } };
  const titled = (/** @type {any} */ p) => T(p.title, p.ja?.title || p.title), dot = (/** @type {string} */ s) => (/[.!?。！？]$/.test(s) ? s : `${s}.`), maru = (/** @type {string} */ s) => (/[.!?。！？]$/.test(s) ? s : `${s}。`);

  const alias = /** @type {Record<string, string>} */ ({ YouTube: "you ?tube|ユーチューブ", Instagram: "(?<![a-z])insta(?:gram)?(?![a-z])|インスタ", Facebook: "facebook|フェイスブック", TikTok: "tik ?tok|ティックトック", X: "(?<![a-z])x(?![a-z])|twitter|ツイッター", "Google Maps": "google ?(?:maps?|マップ|business)", Pinterest: "pinterest|ピンタレスト", LINE: "(?<![a-z])LINE(?![a-z])", note: "(?<![a-z])note(?=[にへのは])", Threads: "(?:(?<=on |to )threads|(?<![a-z])Threads)" });
  /** The network a sentence names. */
  const named = async (/** @type {string} */ t) => { const list = await nets().catch(() => []); return list.find((n) => new RegExp(alias[n.name] || `(?<![a-z])${n.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`, ["LINE", "Threads", "note"].includes(n.name) ? "" : "i").test(t)); };
  /** Networks in use whose sign-in is known to be missing. */
  const unlinked = async () => (await nets().catch(() => [])).filter((n) => n.used && n.ok === false).map((n) => n.name);
  /** How one network stands. What cannot be seen from here is said to be so. */
  function network(/** @type {{id: string, name: string, used: boolean, ok: boolean | null}} */ n) {
    const p = open().find((x) => x.alert?.network === n.id || String(x.title).includes(n.name)), N = n.name;
    if (p) { const t = titled(p); return { say: T(`There is something with ${N}. ${dot(t.en)}`, `${N}に確認が必要です。${maru(t.ja)}`), go: [...new Set([to(p) || "accounts", "accounts"])] }; }
    if (!n.used) return { say: T(`${N} is not in use in this project. To use it, write “Post on ${N} too”. Its card is under Accounts.`, `${N}は、このプロジェクトでは使っていません。使うときは「${N}にも投稿したい」と書いてください。カードは「アカウント」にあります。`), go: ["accounts"] };
    if (n.ok === false) return { say: T(`${N} is not connected yet, so the studio cannot post there. Its card shows the one step that is missing.`, `${N}はまだつながっていないので、スタジオからは投稿できません。カードに、残りの手順が出ています。`), go: ["accounts"] };
    if (n.ok) return { say: T(`${N} is connected, and I see no problem with it. Under Post you see what is booked there, and what went out.`, `${N}はつながっています。問題も見当たりません。予約と投稿済みは「投稿」で見られます。`), go: ["posting", "accounts"] };
    return { say: T(`I cannot see from here how your ${N} account stands. Its card shows how it posts and what it still needs.`, `${N}のアカウントの状態は、ここからは分かりません。カードに、投稿の方法と必要なことが出ています。`), go: ["accounts", "posting"] };
  }
  /** What a network decided is not to be seen from here. */
  const DECIDED = /\b(?:reject\w*|banned?|suspend\w*|blocked|took (?:it|my \w+) down|removed|strike|copyright)\b|凍結|禁止|拒否|著作権|削除され/i;
  const decided = (/** @type {string} */ N) => ({ say: T(`The studio cannot see what ${N} decided. ${N} gives the reason in its own app or by email. Sent has the link to each post.`, `${N}の判断は、スタジオからは見えません。理由は${N}のアプリかメールに届きます。「投稿済み」に、それぞれの投稿へのリンクがあります。`), go: ["posting/sent", "accounts"] });
  /** When the next one goes out. */
  const next = (/** @type {any} */ g) => { const at = g.nextPost, n = step(g, "post"); return at && n ? { say: T(`The next post goes out ${when(at, "en")}. ${n} ${n === 1 ? "is" : "are"} booked.`, `次の投稿は${when(at, "ja")}です。予約は${n}件あります。`), go: ["posting"] } : null; };
  /** What stands in the way of the next post: a real one of this project, never a guess. */
  function still(/** @type {any} */ g, /** @type {string[]} */ off = [], past = false) {
    const bad = open().filter((p) => p.level === "red"), first = bad[0], review = step(g, "review"), booked = step(g, "post"), films = step(g, "make"), clips = step(g, "footage"), ready = g.now?.find((/** @type {any} */ n) => n.id === "ready");
    if (first) { const t = titled(first), n = bad.length; return { say: T(`${n === 1 ? "One thing stands" : `${n} things stand`} in the way. ${n === 1 ? "" : "The first: "}${dot(t.en)}`, `止めているものが${n}つあります。${n === 1 ? "" : "最初のひとつ："}${maru(t.ja)}`), go: [to(first) || "home"] }; }
    if (off.length && (booked || past)) return { say: T(`${off.join(", ")} ${off.length === 1 ? "is" : "are"} not connected yet, so nothing goes out there by itself.${booked ? ` ${booked} ${booked === 1 ? "post is" : "posts are"} booked.` : ""}`, `${off.join("、")}がまだつながっていないので、そこには自動で投稿されません。${booked ? `予約は${booked}件あります。` : ""}`), go: ["accounts", "posting"] };
    if (past) return { say: T("I see no post that failed. Under Sent, every post is listed with how it ended.", "失敗した投稿は見当たりません。「投稿済み」に、すべての投稿とその結果が並びます。"), go: ["posting/sent", "accounts"] };
    if (booked) { const at = g.nextPost, n = booked; return { say: T(`Nothing is wrong: ${n === 1 ? "1 post is" : `${n} posts are`} booked${at ? `, the next one for ${when(at, "en")}` : ""}.`, `問題はありません。${n}件の投稿が予約済みです${at ? `。次は${when(at, "ja")}です` : ""}。`), go: ["posting"] }; }
    if (review) return { say: T(`${review === 1 ? "1 video waits" : `${review} videos wait`} for your yes. Nothing goes out before that.`, `${review}本の動画が承認を待っています。承認するまで、投稿は出ません。`), go: ["review"] };
    if (ready) return { say: T(`${ready.en} Give it a day, and it goes out.`, `${ready.ja}日を決めると、投稿されます。`), go: ["posting"] };
    if (!films) return clips ? { say: T("There is no video yet, so nothing can go out. Make the first one.", "動画がまだないので、投稿するものがありません。最初の1本を作りましょう。"), go: ["reels"] } : { say: T("There are no clips yet, so there is nothing to make a video from. Add some first.", "素材がまだないので、動画を作れません。まず素材を入れましょう。"), go: ["footage/sources"] };
    return { say: T("Nothing is booked. Make or approve a video, then give it a day.", "予約がありません。動画を作るか承認して、投稿日を決めましょう。"), go: ["posting", "reels"] };
  }
  /** The one thing to do now: what is broken first, then what its numbers ask for, then the next step on the way. */
  function now(/** @type {any} */ g) {
    const bad = open().filter((p) => p.level === "red")[0]; if (bad) return still(g);
    const own = g.now?.[0]; if (own) return { say: T(own.en, own.ja), go: [own.page] };
    const s = g.steps?.find((/** @type {any} */ x) => x.here) || g.steps?.[0]; if (!s) return NOT_SURE;
    return { say: STEP[s.id] || T(`${s.en.goal} ${s.en.do[0]}`, `${s.ja.goal}${s.ja.do[0]}`), go: [s.go] };
  }
  function wrong(/** @type {any} */ g, /** @type {string[]} */ off = []) {
    const all = open(), p = all[0]; if (!p && off.length) return { say: T(`Nothing is broken, but ${off.join(", ")} still ${off.length === 1 ? "needs" : "need"} one step: the sign-in.`, `止まっているものはありません。ただ、${off.join("、")}のサインインがまだです。`), go: ["accounts"] };
    if (!p) return { say: T("I see no problem right now. History shows every job and how it ended.", "いま問題はありません。「履歴」に、すべての作業と結果があります。"), go: ["log"] };
    const t = titled(p); return p.level === "red" ? still(g) : { say: T(`Nothing is broken. ${all.length === 1 ? "One thing is" : `${all.length} things are`} worth a look: ${dot(t.en)}`, `止まっているものはありません。見ておきたいことが${all.length}つあります：${maru(t.ja)}`), go: [to(p) || "home"] };
  }

  /** The answer to a question, or null: nothing here fits it. `whole` false: the project is not set up yet, so its state answers nothing. */
  async function helpFor(/** @type {string} */ text, whole = true) {
    const t = String(text || "").normalize("NFKC").trim(); if (!t) return null;
    const said = ANSWERS.answers.find((/** @type {any} */ a) => [a.en.q, a.ja.q].some((q) => q.normalize("NFKC") === t));
    if (!said && (YES.test(t) || ALONE.test(t))) { const a = ANSWERS.answers.find((/** @type {any} */ x) => x.id === (YES.test(t) ? "myyes" : "safe")); return { say: T(a.en.a, a.ja.a), go: a.to }; }  // true from the first minute, set up or not
    const net = !said && whole ? await named(t) : null;
    if (!said && whole) {
      if (net && !/\b(?:delete|remove|take down)\b.{0,30}\b(?:videos?|posts?|reels?)\b|(?:動画|投稿)を.{0,4}(?:消|削除)|\bbetter\b/i.test(t) && (STILL.test(t) || WRONG.test(t) || !HOW.test(t) && STANDS.test(t) && !/無料|料金|いくら/.test(t))) return DECIDED.test(t) ? decided(net.name) : network(net);
      if (STILL.test(t) && !AWAY.test(t) && !CLIPS.test(t) && !HOUR.test(t) && !/\b(?:twice|two times)\b|二回|2回|二重/i.test(t)) return still(await guide(), await unlinked(), PAST.test(t) && !/\b(?:nothing|why)\b|なぜ|どうして|なんで/i.test(t));
      if (NEXT.test(t) && !HOW.test(t)) { const g = await guide(); return next(g) || still(g, await unlinked()); }
      if (LOST.test(t)) return now(await guide());
    }
    // The pattern that covers most of the sentence knows it best: "change the language" is no "change a video".
    const best = said || ANSWERS.answers.map((/** @type {any} */ a) => ({ a, n: Math.max(0, ...[...t.matchAll(new RegExp(a.words, "gi"))].map((m) => m[0].length)) })).filter((/** @type {any} */ x) => x.n).sort((/** @type {any} */ x, /** @type {any} */ y) => Number(x.a.last || 0) - Number(y.a.last || 0) || y.n - x.n)[0]?.a;
    if (whole && best?.id === "find") { const w = FINDS.map((re) => re.exec(t)?.[1]).find((x) => x && !/^(?:my|the|a|our|i|new|old|last|own|all|made|finished|作った|私|自分|完成した|前)\b|^(?:作った|私|自分|完成した|前|この|その)$/i.test(x)); if (w) return { say: T(`Under Make, in Videos, write “${w}” in the box above them.`, `「作る」の「動画」の上の欄に、「${w}」と書いてください。`), go: best.to }; }
    if (net && !best) return network(net);
    if (whole && WRONG.test(t) && !best) return wrong(await guide(), await unlinked());
    // "How do I stop TikTok?": the answer names what to write, and its card.
    const N = net?.name, out = /\b(?:stop|remove|leave|quit|disconnect|turn off|take)\b|やめ|外|止め|消/i.test(t); if (net && ["connect", "unbook", "pause"].includes(best?.id) && (HOW.test(t) || /^(?:can|could|may|should) i\b/i.test(t)) && !/sign|log|password|account|connect|ログイン|サインイン|つな|接続|アカウント/i.test(t.replace(/disconnect/gi, ""))) return { say: out ? T(`Write “Stop posting to ${N}” here, or switch it off on its card.`, `ここに「${N}をやめたい」と書くか、カードでオフにします。`) : net.used ? T(`${N} is in use here. Its card shows how it signs in; then give a video a day under Post.`, `${N}は使う設定です。サインインはカードから。あとは「投稿」で動画に日を決めます。`) : T(`Write “Post on ${N} too” here, or switch it on on its card. Then sign in there, once.`, `ここに「${N}にも投稿したい」と書くか、カードでオンにします。そのあと一度だけサインインします。`), go: ["accounts"] };
    if (whole && !best && MUDDLED.test(t)) return now(await guide());
    return best ? { say: T(best.en.a, best.ja.a), go: best.to } : null;
  }
  /** Every address there is, with what it is for: for an agent, and to check what it answers. */
  const pageMap = () => Object.fromEntries([...Object.entries(pages), ...Object.entries(ANSWERS.places)].map(([id, p]) => [id, /** @type {any} */ (p).en]));
  /** Only pages that are there: those of the map, and those a problem of this project points to. */
  const known = (/** @type {any} */ list) => { const map = pageMap(), more = open().map(to).filter(Boolean); return [...new Set((Array.isArray(list) ? list : [list]).map((x) => String(x || "").replace(/^#?\//, "")).filter((x) => Object.hasOwn(map, x.split("?")[0]) || more.includes(x)))].slice(0, 2); };
  /** How the project stands, in one line for an agent. */
  const nowLine = (/** @type {any} */ g, /** @type {{name: string, used: boolean, ok: boolean | null}[]} */ on = []) => JSON.stringify({ ...(on.some((n) => n.used) ? { networks_in_use: Object.fromEntries(on.filter((n) => n.used).map((n) => [n.name, n.ok ? "connected" : n.ok === false ? "not connected yet" : "sign-in cannot be seen from here: its card under accounts shows it"])) } : {}), clips: step(g, "footage"), videos: step(g, "make"), waiting_for_yes: step(g, "review"), booked: step(g, "post"), next_post: g.nextPost ? when(g.nextPost, "en") : null, already_out: step(g, "learn"), problems: open().slice(0, 4).map((p) => ({ what: p.title, bad: p.level === "red", page: to(p) || "home" })), do_next: (g.now || []).slice(0, 3).map((/** @type {any} */ n) => ({ what: n.en, page: n.page })) });
  return { helpFor, pageMap, known, nowLine, guide, nets: () => nets().catch(() => []) };
}
/** Nothing fits: say so, and show where everything is. */
export const NOT_SURE = { say: T("I am not sure about that one. These two pages show everything there is.", "それは分かりませんでした。この2つのページに、すべての機能があります。"), go: ["guide", "more"] };
