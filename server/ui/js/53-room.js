/* ---------- The room (docs/room.md) ----------
   The owner, 25 Dec 2026: "not really wow … vibrant color and contrast and immersion is what separates lazycow from usual
   admin console". Each step of the way has its own room: one full colour, edge to edge, and the videos are the brightest
   thing in it. This file says which room is open, floods the window with the next one from the step that was pressed,
   keeps the cow in the corner honest (asleep, working, off) and draws Today: your next videos, large. The looks are css/21-room.css. */

const roomSec = () => (!atHome() ? "make" : FEATURES[page]?.sec === "" ? "none" : secOf(page));
let roomT = 0, roomAt = 0, cowT = 0;
/** The open room, on <html>; "room-in" for its first second, so an entrance plays once and not at every repaint. */
function roomPaint() {
  const h = document.documentElement, s = roomSec(), now = performance.now();
  // A page draws itself again when its data arrives: what is drawn then joins the entrance where it is, not from the start.
  h.style.setProperty("--since", `${Math.round(now - roomAt)}ms`);
  if (h.dataset.sec === s) return;
  h.dataset.sec = s; if (moCalm()) return;
  roomAt = now; h.style.setProperty("--since", "0ms");
  // The cow lies still after half a minute, so a page left open costs nothing; the pointer on it, or another page, wakes it.
  h.classList.remove("cow-rest"); clearTimeout(cowT); cowT = setTimeout(() => h.classList.add("cow-rest"), 28_000);
  h.classList.add("room-in"); clearTimeout(roomT); roomT = setTimeout(() => h.classList.remove("room-in"), 1200);
}
/** Where the flood starts: the menu step of the page that opens. */
function roomFlood(sec) {
  const b = document.querySelector(`header button[data-sec="${sec}"]`), r = b?.getBoundingClientRect(), h = document.documentElement;
  h.style.setProperty("--fx", `${Math.round(r ? r.left + r.width / 2 : innerWidth / 2)}px`); h.style.setProperty("--fy", `${Math.round(r ? r.bottom : 0)}px`);
}
/** The cow in the corner does what the studio does. */
function roomCow(state, words) {
  document.documentElement.dataset.cow = state;
  const b = document.querySelector("header .brand"); if (b) b.title = `Lazycow Studio · ${words}`;
}

/** Today in one sentence, and the one press it asks for. */
function roomSay() {
  const wait = needsReview().length, making = jnCount("make"), next = upcomingPosts(1)[0];
  const go = (href, icon, key, kind) => `<a class="btn rp-key" href="${href}" data-kind="${kind}">${ico(icon)}${esc(tr(key))}</a>`;
  if (wait) return [tr(wait === 1 ? "rp.wait1" : "rp.wait", { n: wait }), go("#/review", "eye", "rp.towatch", "open")];
  const ask = cmView?.counts?.open || 0;  // somebody who wrote waits longer than a film that makes itself
  if (ask) return [tr(ask === 1 ? "rp.ask1" : "rp.ask", { n: ask }), go("#/comments", "chat", "cm.reply", "open")];
  // "All quiet" stood here beside a red 3 (27 Dec 2026): what has stopped comes before what makes itself, and quiet is said only when nothing is on the list.
  const live = WN.live(WN.expand(WN.items())), red = live.filter((x) => x.lv === "red").length;
  // The number is the red key's own (27 Dec 2026: "One thing has stopped" stood beside a 3), and the first of them is named.
  if (red) return [tr(live.length === 1 ? "rp.stop1" : "rp.stop", { n: live.length }), `<button type="button" class="btn rp-key" data-probopen="1" data-kind="open">${ico("alert")}${esc(tr("rp.look"))}</button>`, live[0].text];
  // Days with no post while approved videos lie ready: asked before what makes itself (30 Dec 2026: "why aren't they posted or scheduled?").
  // Somebody who posts by hand books nothing, so an empty day is no gap to them (1 Jan 2027).
  const bare = postsLogIn && !woByHand() ? rwNow().soon.filter((d) => Date.parse(d) - Date.parse(rwToday()) < 7 * 864e5) : [];
  if (bare.length && trayPool().length) return [bare.length === 1 ? tr("rw.today1", { d: rwName(bare[0]) }) : tr("rw.next7", { n: bare.length }), `<button type="button" class="btn rp-key" data-wnplan="1" data-kind="send">${ico("cal")}${esc(tr("plan.open"))}</button>`];
  if (making) return [tr(making === 1 ? "rp.making1" : "rp.making", { n: making }), go("#/making", "clapper", "rp.watch", "open")];
  if (next) return [tr(live.length ? "rp.booked" : "rp.quiet"), `<button type="button" class="btn rp-key" data-jnnew="1" data-kind="make">${ico("plus")}${esc(tr("rp.new"))}</button>`];
  // Somebody who posts by hand books nothing: "Nothing is booked yet." met them right after their first post (1 Jan 2027).
  const out = postsLogIn && !postsLog.some((p) => p.status === "scheduled") ? postsLog.filter((p) => p.status === "posted" && p.network !== "all" && Date.now() - Date.parse(p.at) < 7 * 864e5) : [];
  if (out.length) return [tr(new Set(out.map((p) => p.slug)).size === 1 ? "rp.out1" : "rp.out"), go("#/reels", "clapper", "rp.new", "make")];
  return [tr("rp.empty"), go("#/reels", "clapper", "rp.new", "make")];
}
/** The cow of the landing page, with your next videos for its patches. */
function roomCowHtml(pics) {
  const pic = (i, at) => (pics[i % (pics.length || 1)] ? `<image href="${pics[i % pics.length]}" ${at}/>` : "");
  return `<div class="rp-cow"><svg viewBox="0 0 1240 540" aria-hidden="true" focusable="false"><defs><clipPath id="rp-sa"><path d="M408 60C470 26 600 30 668 62C712 84 690 128 712 168C734 214 700 262 640 250C596 242 580 282 528 284C470 286 474 232 432 214C384 194 366 86 408 60Z"/></clipPath><clipPath id="rp-sb"><path d="M806 58C880 40 960 62 990 104C1010 136 980 160 992 200C1004 244 950 268 906 250C868 234 850 258 812 240C762 216 776 176 766 142C754 100 762 68 806 58Z"/></clipPath><clipPath id="rp-sc"><path d="M560 338C604 306 668 340 716 330C764 322 796 352 782 392C770 430 716 420 684 440C640 466 556 452 532 420C512 392 530 358 560 338Z"/></clipPath><clipPath id="rp-sd"><path d="M872 330C920 296 980 330 1026 320C1080 310 1112 350 1098 396C1086 440 1030 430 996 462C956 496 872 476 850 430C834 396 842 352 872 330Z"/></clipPath><clipPath id="rp-se"><path d="M1086 104C1130 92 1178 130 1196 186C1210 236 1186 276 1144 270C1104 264 1108 224 1078 204C1046 182 1040 116 1086 104Z"/></clipPath></defs><g class="breath"><path d="M1196 250C1236 262 1232 330 1206 372C1192 396 1200 420 1222 430" fill="none" stroke="#111" stroke-width="15" stroke-linecap="round"/><path d="M1206 414Q1244 414 1236 462Q1206 470 1196 442Z" fill="#111"/><path d="M262 520C236 520 236 300 300 170C352 70 470 34 700 34C960 34 1206 40 1212 260C1216 400 1206 520 1160 520Z" fill="#fff" stroke="#111" stroke-width="15" stroke-linejoin="round"/><g class="spot">${pic(0, `x="372" y="28" width="360" height="262" preserveAspectRatio="xMidYMid slice" clip-path="url(#rp-sa)"`)}<path d="M408 60C470 26 600 30 668 62C712 84 690 128 712 168C734 214 700 262 640 250C596 242 580 282 528 284C470 286 474 232 432 214C384 194 366 86 408 60Z" fill="none" stroke="#111" stroke-width="13"/></g><g class="spot">${pic(1, `x="752" y="46" width="254" height="216" preserveAspectRatio="xMidYMid slice" clip-path="url(#rp-sb)"`)}<path d="M806 58C880 40 960 62 990 104C1010 136 980 160 992 200C1004 244 950 268 906 250C868 234 850 258 812 240C762 216 776 176 766 142C754 100 762 68 806 58Z" fill="none" stroke="#111" stroke-width="13"/></g><g class="spot">${pic(2, `x="515" y="318" width="280" height="140" preserveAspectRatio="xMidYMid slice" clip-path="url(#rp-sc)"`)}<path d="M560 338C604 306 668 340 716 330C764 322 796 352 782 392C770 430 716 420 684 440C640 466 556 452 532 420C512 392 530 358 560 338Z" fill="none" stroke="#111" stroke-width="13"/></g><g class="spot">${pic(3, `x="838" y="305" width="268" height="185" preserveAspectRatio="xMidYMid slice" clip-path="url(#rp-sd)"`)}<path d="M872 330C920 296 980 330 1026 320C1080 310 1112 350 1098 396C1086 440 1030 430 996 462C956 496 872 476 850 430C834 396 842 352 872 330Z" fill="none" stroke="#111" stroke-width="13"/></g><g class="spot">${pic(4, `x="1040" y="94" width="166" height="186" preserveAspectRatio="xMidYMid slice" clip-path="url(#rp-se)"`)}<path d="M1086 104C1130 92 1178 130 1196 186C1210 236 1186 276 1144 270C1104 264 1108 224 1078 204C1046 182 1040 116 1086 104Z" fill="none" stroke="#111" stroke-width="13"/></g></g><path d="M470 520C452 470 500 452 560 456L742 466C782 470 786 520 752 520Z" fill="#fff" stroke="#111" stroke-width="15" stroke-linejoin="round"/><path d="M700 465L742 467C782 470 786 520 752 520L704 520Z" fill="#111"/><g class="nod"><g transform="translate(-6 74) scale(7) rotate(-14 32 36)" stroke="#111" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"><path d="M19 17Q15 10 19 7Q21 12 24 15" fill="#FFF4D6"/><path d="M45 17Q49 10 45 7Q43 12 40 15" fill="#FFF4D6"/><path class="ear" d="M14 24Q5 22 6 29Q11 31 17 28" fill="#111"/><path d="M50 24Q59 22 58 29Q53 31 47 28" fill="#111"/><path d="M16 22Q16 13 32 13Q48 13 48 22L49 38Q49 46 32 46Q15 46 15 38Z" fill="#fff"/><path d="M36 14.5Q46 14 46.5 22Q41 25 37 21Q34 18 36 14.5Z" fill="#111" stroke-width="0"/><g class="shut"><path d="M21 29Q24 32 27 29" fill="none"/><path d="M37 29Q40 32 43 29" fill="none"/></g><g class="open"><circle cx="24" cy="29" r="2.4" fill="#111" stroke-width="0"/><circle cx="40" cy="29" r="2.4" fill="#111" stroke-width="0"/></g><g class="chew"><ellipse cx="32" cy="43" rx="16" ry="9.5" fill="#FF9EB8"/><ellipse cx="26.5" cy="43" rx="2" ry="2.6" fill="#111" stroke-width="0"/><ellipse cx="37.5" cy="43" rx="2" ry="2.6" fill="#111" stroke-width="0"/></g></g></g><g class="zz" fill="none" stroke="#111" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path d="M296 52h36l-36 36h36"/><path d="M356 -34h50l-50 50h50"/></g></svg></div>`;
}
/** The pictures of the poster: what goes out next with its time, then, up to six, what was made last. The chosen one plays. */
function roomFilmsHtml() {
  const xs = fwNextPosts(), had = new Set(xs.map((x) => x.r));
  if (xs.length && FW.nextAt !== xs[0].p.at + xs[0].p.slug) { FW.nextAt = xs[0].p.at + xs[0].p.slug; FW.next = 0; }  // the first one went out: back to what is next
  const made = overview.reels.filter((r) => !r.house && r.hook && r.rendered && r.status !== "rejected" && !had.has(r)).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 6 - xs.length);
  const all = [...xs, ...made.map((r) => ({ r }))]; if (!all.length) return "";
  const i = Math.min(FW.next, all.length - 1);
  return `<ol class="rp-films" aria-label="${esc(tr(xs.length ? "rp.films" : "rp.made"))}">${all.map(({ r, p, nets }, k) => {
    const name = vxTitle(r), when = p ? whenText(p.at).replace(/ JST$/, "") : tr("rp.madeok");
    return `<li class="rp-film${k === i ? " rp-phone" : ""}">${k === i ? fwPlayer(r, `aria-label="${esc(name)}"`)
      : `<button type="button" data-fwnext="${k}" data-kind="open" aria-label="${esc(`${when}: ${name}`)}"><img src="${thumb(r.hook, 480)}&v=${r.updated || 0}" alt="" loading="lazy"><i aria-hidden="true">${ico("play")}</i></button>`}
      <p class="${k ? "" : "rp-next"}"><a href="${p ? "#/posting" : vxType(r) === "explainer" ? `#/explainer/${esc(r.slug)}` : `#/reel/${esc(r.slug)}`}" title="${esc(name)}"><b>${esc(when)}</b>${nets ? `<span class="fw-nets">${nets.slice(0, 4).map((n) => netLogo(chOf(n), "sm")).join("")}</span>` : ""}<span lang="ja">${esc(name)}</span></a></p></li>`; }).join("")}</ol>`;
}
/** Today: what is true now in one sentence and one key, beside your next videos; the five steps; then the short lists. */
function fwTodayHtml(need, next) {
  const [say, act, more] = roomSay(), week = fwWeekHtml(), night = nightHtml(), films = roomFilmsHtml();
  return `<div class="rp"><section class="rp-poster${films ? "" : " bare"}" aria-label="${esc(tr("nav.today"))}">
      <div class="rp-say"><h2>${esc(say)}</h2>${more ? `<p class="rp-sub">${esc(more)}</p>` : ""}<p class="rp-act">${act}</p>${rwTodayHtml()}</div>
      ${films || roomCowHtml([])}</section>
    ${lpaStripHtml()}<div class="hm-grid rp-lists">${need}${next}${night}</div>${week}</div>`;
}

Object.assign(I18N.en, {
  "rp.wait": "{n} videos wait for your yes.", "rp.wait1": "1 video waits for your yes.", "rp.ask": "{n} comments wait for an answer.", "rp.ask1": "A comment waits for an answer.", "rp.making": "{n} videos are being made.", "rp.making1": "A video is being made.",
  "rp.quiet": "All quiet. Your posts are booked.", "rp.booked": "Your posts are booked.", "rp.stop": "{n} things need you.", "rp.stop1": "One thing needs you.", "rp.look": "See what to do", "rp.empty": "Nothing is booked yet.", "rp.out1": "Your reel is out. Make the next one.", "rp.out": "Your reels are out. Make the next one.", "rp.towatch": "Watch them", "rp.watch": "See how far", "rp.new": "Make a video", "rp.films": "Your next videos", "rp.made": "Your newest videos", "rp.madeok": "Made",
});
Object.assign(I18N.ja, {
  "rp.wait": "{n}本が、あなたのOKを待っています。", "rp.wait1": "1本が、あなたのOKを待っています。", "rp.ask": "コメント{n}件が返信を待っています。", "rp.ask1": "コメント1件が返信を待っています。", "rp.making": "{n}本を作っています。", "rp.making1": "1本を作っています。",
  "rp.quiet": "静かな日です。予約はできています。", "rp.booked": "予約はできています。", "rp.stop": "{n}件、確認が必要です。", "rp.stop1": "1件、確認が必要です。", "rp.look": "直し方を見る", "rp.empty": "まだ予約がありません。", "rp.out1": "投稿できました。次の動画を作りましょう。", "rp.out": "投稿できています。次の動画を作りましょう。", "rp.towatch": "見てみる", "rp.watch": "進み具合を見る", "rp.new": "動画を作る", "rp.films": "次に出る動画", "rp.made": "新しい動画", "rp.madeok": "完成",
});
