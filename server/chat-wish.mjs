/**
 * FILE: server/chat-wish.mjs
 * PURPOSE: What a sentence is, in the chat of a project that is set up already: a wish, what the project is about, or neither.
 * OVERVIEW: sortOf(text, bare) gives "wish", "about", "moved" or "". Only a wish may change a setting. A question, a complaint
 *           and small talk never do, whatever network or kind of video they name. parts(text) cuts a sentence into its wishes,
 *           each with what it does: add, take out, or "only this".
 * DEPENDENCIES: none
 * USAGE: import { parts, sortOf } from "./chat-wish.mjs"  (server/setup-chat.mjs, for a studio without Claude)
 * NOTES: 30 Dec 2026: "TikTokにログインするには？" planned TikTok and "Is TikTok free?" too, because a name was enough to be a
 *        wish. So a sentence has to show that it is one: it starts like an order or a want, or there is nothing in it but
 *        names and numbers ("TikTok too, three a week"). When in doubt it is none: an answer costs nothing, a wrong plan trust.
 */
const HELLO = /^(?:[\s\p{P}]|(?:hi|hello|hey|ok(?:ay)?|so|and|but|also|then|now|please|sorry|yes|well|oh|actually|maybe|just|rather|instead|こんにちは|すみません|あと|それと|では|じゃあ|やっぱり|できれば)(?![\p{L}\p{N}'’])[\s,.!、。]*)+/iu;
const DO = "do(?= \\w+ (?:videos?|reels?)\\b)|add|post|publish|share|put|include|use|start|remove|drop|stop|quit|leave|skip|disconnect|unlink|take|turn|switch|change|make|set|rename|call|name|show|hide|keep|avoid|swap|replace|raise|lower|increase|reduce|get rid of|go (?:back )?(?:to|with)|give me|let['’]?s";
const ORDER = new RegExp(`^(?:${DO}|do not|don['’]?t|never|no longer|no more|not|no|only|more|less|fewer|without|everything (?:but|except))\\b`, "i");
const WANT = /^(?:i|we)(?:['’]?d| would| really| also| still| only| do)*(?: like| love)? (?:want|need|prefer|(?<=(?:['’]?d| would)(?: really| also)? )(?:like|love))\b(?! (?:some |your )?help| to (?:see|know|watch|find|learn|read|look|edit|delete|approve|reject|log|sign|connect|understand|download|check)\b)|^(?:i|we) (?:do not|don['’]?t|no longer) (?:want|need)\b(?! to (?:see|know)\b)|^(?:i|we) (?:(?:do not|don['’]?t|do) (?:use|want|need|post on)\b.{1,40}\bany ?more\b|no longer (?:use|post on)\b)|^(?:i|we)(?: can| could)?(?: only| just)?(?: manage| do| make| post)? .{0,24}\b(?:videos?|posts?|reels?|times) (?:a|per|each|every) week\b|\b(?:videos?|posts?|reels?) (?:a|per) week (?:is|are|would be) (?:enough|fine|plenty|good)\b|週(?:に|は)?\s*[\d一二三四五六七][本回](?:で|しか|が|まで|くらい).{0,8}(?:十分|じゅうぶん|無理|いい|よい|限界|充分)|^(?:it|they|this|that|the [\w ]{2,30}|our [\w ]{2,30}|my [\w ]{2,30}) should (?!i\b|we\b|have\b)/i;
/** "Can you …" is a request in the shape of a question. "Will you …" and "Do you …" are questions. */
const REQUEST = new RegExp(`^(?:(?:can|could|would) (?:you|we)|how about|why don['’]?t (?:you|we))(?: please| also| maybe| just)* (?=(?:${DO})\\b)`, "i");
const ASKS = /^(?:how|where|why|what|when|which|who|whose|is|are|am|was|were|do(?! not\b| \w+ (?:videos?|reels?)\b(?!.*\b(?:work|help|look)))|does|did|has|have|had|can|could|will|would|shall|should|may|might|isn['’]?t|aren['’]?t|doesn['’]?t|didn['’]?t|won['’]?t|can['’]?t|show me|tell me|explain|help)\b/i;
const ASKS_JA = /(?:か|かな|かしら|には|のは|って)[?？。\s]*$|どこ(?!にも|でも|も)|どう(?!ぞ|も)|なぜ|なんで|いつ(?!も)|何(?!も|でも|曜日でも)|いくら|方法|やり方|使い方|とは|教えて(?!い|ま)/;
const REQUEST_JA = /(?:て|で)(?:もら(?:え|い)|くれ|いただ|くだ)[^、。]{0,10}[?？。\s]*$/;
/** Something is wrong, or somebody is unhappy: that is no order. */
const TROUBLE = /\b(?:doesn['’]?t|does not|isn['’]?t|aren['’]?t|didn['’]?t|won['’]?t|can['’]?t|cannot|not) (?:work|load|show up|open|connect|go|find|happy|sure|good|there)\w*|\b(?:broken|fail(?:ed|s|ing)?|errors?|wrong|banned|rejected|stuck|missing|crash\w*|confus\w*|annoy\w*|terrible|awful|ugly|problems?|trouble|issues?|bugs?|hate|lost)\b|動か(?!し)|でき(?:な|ませ)|困|壊|エラー|失敗|おかし|(?:わか|分か)ら|見つから|見え(?:な|ませ)|消え|なくなっ|禁止|凍結|嫌|悪い|すぎ|間違|遅い|止まっ|真っ白|真っ黒|うるさ|変です/i;
/** One video, or the posts there are: work on its own page, never a setting. */
const ONE = /\b(?:this|that|the|my|our|a|an|one|another|last|next|new|yesterday['’]s|today['’]s)\s+(?:[\w-]+\s+){0,3}?(?:video|reel|clip|post|film|story|photo|picture|recipe|comment|song)\b(?!\s+(?:kinds?|types?|on (?:every|each)))/i;
const THEIRS = /\b(?:delete|remove|erase|cancel|move|edit|open|download|save|find|watch|see|take down)\b.{0,20}\b(?:videos|reels|posts|clips|comments|photos|bookings|captions?|subtitles?|music|sound|faces?)\b|(?:動画|投稿|リール|コメント|素材|予約|字幕|音楽|曲|顔|写真)(?:を|は)?(?:全部|すべて|みんな)?(?:消|削除|編集|直し|確認|承認|却下|取り消|キャンセル|ダウンロード|保存|見|探|使わ|動か)|(?:音楽|曲|音|字幕|文字)(?:を|は)?(?:変え|消|止め|直|大き|小さ|下げ|上げ|オフ|なし)|\b(?:turn (?:off|down|up|on)|change|swap|mute|remove|stop|lower|raise) (?:the |my |this )?(?:music|sound|song|captions?|subtitles?|volume)\b|\b(?:today|tomorrow|sundays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|weekends?)\b|(?:今日|明日|[月火水木金土日]曜日?)(?:は|に|の)|この(?:動画|リール|投稿|素材|曲|写真)|ログイン|サインイン|ログアウト|接続|連携|つな(?:ぐ|ぎ|げ|が)|見たい|知りたい|聞きたい|今すぐ/i;
const WISH_JA = /(?:て|で|たい|ほしい|欲しい|ください|下さい|お願い(?:します|いたします)?|なし|無し|いらない|いりません|要らない|要りません|不要|ておきます|ておく|だけ|のみ|する|します|やめる|やめます|外す|外します|追加|変更)(?:です)?(?:ね|よ)?[。.!！\s]*$/;
const TRADE = "shop|store|cafe|café|coffee|bakery|baker|restaurant|bar|pub|studio|farm|farmer|school|hotel|hostel|guesthouse|inn|campsite|business|company|startup|agency|app|brand|channel|salon|barber|gym|gallery|museum|workshop|teacher|tutor|coach|trainer|instructor|guide|chef|cook|artist|painter|illustrator|musician|band|dj|singer|dancer|photographer|designer|developer|writer|author|maker|potter|florist|carpenter|plumber|electrician|builder|mechanic|doctor|dentist|vet|clinic|therapist|lawyer|accountant|realtor|gardener|stylist|streamer|gamer|vlogger|blogger|club|charity|church|shelter|brewery|winery|family";
const ABOUT = new RegExp(`^(?:i|we)(?: now| also| mostly| mainly| only)?(?: (?:run(?! (?:out|into|late|low|away)\\b)|own|sell(?! (?:nothing|out|anything)\\b)|teach|bake|build|brew|grow(?! (?:tired|old)\\b)|rent|repair|cook|paint|offer|make(?! no\\b)(?! (?:(?:a|some|many|no|too many|the same|more|\\w+) )?(?:videos?|reels?|mistakes?|errors?|sure|sense|it|them|this|that)\\b))| have (?:an? |our |my )?(?:\\w+ ){0,2}(?:${TRADE})s?)\\b|^(?:i|we)(?:['’]?m|['’]?re| am| are)(?: now| also)? (?:an? |the )(?:[\\w-]+ ){0,3}?(?:${TRADE})s?\\b|^(?:i|we)(?:['’]?m|['’]?re| am| are) (?:an? )(?:[\\w-]+ ){0,3}that (?:\\w+s)\\b|^(?:it|this|the (?:project|channel)|we)(?:['’]?s| is|['’]?re| are)(?: now)? (?:all )?about (?!time\\b|to\\b)`, "i");
const ABOUT_JA = /^(?!.*(?:動画|投稿|リール)を?(?:作|やっ|し))(?:.*(?:やって|して|教えて|売って|作って|営んで|経営して|開いて|焼いて|育てて)い(?:ます|る)(?:[。!！\s]*)$|.*(?:屋|店|カフェ|教室|宿|工房|農園|会社|スタジオ|サロン|ブランド|チャンネル|レストラン|ホテル|について(?:の動画)?)(?:です|になりました|を(?:始め|開き|オープンし)ました)[。!！\s]*$)/;
const MOVED = /^(?:i|we)(?:['’]?ve| have)?(?: just| now)* moved to |^(?:i|we)(?: now)? live in |^(?:i|we)(?:['’]?m|['’]?re| am| are) (?:now |based )?in |(?:引っ越し|移転し|移り)(?:まし)?た|に住んでいます/i;
/** The studio or its captions in another language: that is a setting, no lessons. "Thai lessons" is a wish. */
const LANGUAGE = /^(?!.*(?:lessons?|teach|learn|class|course|tutor|vocab|phrases|教|習|レッスン|講座|会話|勉強|単語|授業))(?:.*[ぁ-んァ-ヶ一-龠]語(?:に|で|の(?:字幕|画面|表示)|版|表示|$)|.*\b(?:in|to|into) (?:english|japanese|thai|korean|chinese|spanish|french|german|italian|portuguese|vietnamese|indonesian|another language)\b|\W*(?:english|japanese|thai|korean|chinese|spanish|french|german|italian|portuguese|vietnamese|indonesian)(?: please)?\W*$)/i;
/** A trip is no move: "we are in Tokyo this week". */
const TRIP = /\b(?:today|tomorrow|until|for (?:a|the|two|three)|(?:this|next) (?:week|month|weekend|summer|winter))\b|今週|来週|今日|旅行|出張/i;

/** The sentence without its greeting, and "can you …" as the order it is. */
const order = (/** @type {string} */ t) => { const x = t.trim().replace(HELLO, ""), y = x.replace(REQUEST, ""); return { x: y, request: y !== x || REQUEST_JA.test(x) }; };
/** What a sentence is. `bare(text)`: what is left of it without the names of networks, kinds, places and numbers.
 *  @returns {"wish" | "about" | "moved" | ""} */
export function sortOf(/** @type {string} */ text, bare = (/** @type {string} */ t) => t) {
  const { x, request } = order(text), ja = /[ぁ-んァ-ヶ一-龠]/.test(x);
  if (!x || TROUBLE.test(x)) return "";
  if (!request && (/[?？]\s*$/.test(x) || ASKS.test(x) || ja && ASKS_JA.test(x))) return "";
  if (LANGUAGE.test(x)) return "";
  if (MOVED.test(x)) return TRIP.test(x) ? "" : "moved";
  if (ABOUT.test(x) || ja && ABOUT_JA.test(x)) return "about";
  if (THEIRS.test(x) && !/\bposting\b/i.test(x) || ONE.test(x) && !/\b(?:a|per|each|every) (?:week|day)\b/i.test(x)) return "";
  if (ORDER.test(x) || WANT.test(x) || ja && (WISH_JA.test(x) || request)) return "wish";
  return bare(x).replace(FILL, " ").replace(/[\s\d.,;:!、。・&+/()'’"“”「」『』ー~-]+/g, "") ? "" : "wish";
}
/** Words that say nothing by themselves, around names and numbers. */
const FILL = /\b(?:too|also|as well|and|or|on|to|in|at|for|from now(?: on)?|please|thanks?|thank you|instead of|instead|not|no|never|but|only|just|both|all|some|more|less|with|without|videos?|reels?|shorts?|posts?|times?|kinds?|stuff|things?|a|an|the|my|our|per|each|every|weeks?|clock|time|zone|prices?)\b|(?:動画|投稿|時間帯?|時計|値段|価格|種類|ください|お願い(?:します)?|だけ|のみ|なし|です|以外|本|回|週|毎日|[もをにはでへとのやが])/gi;

const TAKE = /\b(?:stop|remove|drop|no longer|no more|not|no|never|without|quit|leave|skip|avoid|except|disconnect|unlink|delete|hide|do not|don['’]?t|get rid of|turn(?:ed)? off|switch(?:ed)? off|off|take\b.{1,40}?\b(?:out|off|away))\b|やめ|外し|外す|はずし|使わない|出さない|投稿しない|消し|消す|なし|無し|いらない|いりません|要らない|要りません|不要|オフ|切って|除い|抜い|以外/i;
const GIVE = /\b(?:add|post|publish|share|put|include|use|start|too|also|as well|plus|turn(?:ed)? on|switch(?:ed)? on|want|like)\b|も|追加|投稿(?:し(?:て|た)|を?始)|加え|オンに/i, ONLY = /\b(?:only|just)\b|だけ|のみ/i, NEW = /\b(?:instead|switch(?: it| them)? to|change(?: it| them| the \w+)* to|make it|make them)\b|に(?:変え|変更|切り替え)|にして/i;
/** The wishes of a sentence in turn, each with what it does. One that does not say it goes on as the one before: "remove TikTok, X".
 *  @returns {{t: string, does: "take" | "only" | "new" | "add"}[]} */
export function parts(/** @type {string} */ text) {
  let does = /** @type {"take" | "only" | "new" | "add"} */ ("add");
  return text.split(new RegExp(`[,.;!、。！\\n]+(?=\\s|[^\\x00-\\x7f]|$)|(?<!everything|all)\\s+(?:but|and then|then)\\s+|\\s+and\\s+(?=(?:${DO}|do not|don['’]?t|never|no|not|only)\\b)|(?<=(?:やめ|外し|消し|追加し|出し)て)(?=\\S)`, "i")).map((x) => x?.trim()).filter(Boolean)
    .map((t) => ({ t, does: does = TAKE.test(t) && !/^no$/i.test(t) ? "take" : ONLY.test(t) ? "only" : NEW.test(t) ? "new" : GIVE.test(t) ? "add" : does }));
}
/** A part without the words that say what it does: the names in it stay. */
export const names = (/** @type {string} */ t) => t.replace(new RegExp(TAKE.source.replace("take\\b.{1,40}?\\b(?:out|off|away)", "take|out|away"), "gi"), " ");
