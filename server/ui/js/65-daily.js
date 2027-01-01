/* ---------- A camera's day as a Short (docs/plan-gtm.md feature 3, py/studio/daily.py, server/daily.mjs) ----------
   Footage › Add footage, under the kept cameras: one row per camera with its switch, its last seven days as squares (made,
   nothing to show, went wrong; the words are the tip), what became of the last one, and Make one now. The gear opens what
   can be set: the part of the picture, the hour, the length and the words. Many days opens the other film: the same view
   over all the days in the folder, a moment of each (py/studio/manydays.py); its strip shows which days are there. Off until a person turns a camera on; every
   reel waits in Review. The folder is chosen in the folder picker (16-lanes.js, want "daily"). Keys dl_v.*, css/36-daily.css. */
Object.assign(I18N.en, {
  "dl_v.h": "A Short a day from a camera", "dl_v.why": "Once a day the studio looks through what the camera filmed, picks the stretch with the most light and movement, and makes one upright time-lapse with the date, a line of words and music. It waits in Review for your yes. Clips, one long film or a picture every few minutes all work. A day with nothing worth showing makes nothing.",
  "dl_v.add": "Add a camera's folder", "dl_v.use": "Use this folder", "dl_v.on": "Every day", "dl_v.make": "Make one now", "dl_v.making": "Making it…", "dl_v.set": "Settings of {n}", "dl_v.none": "Choose the folder your camera saves to.",
  "dl_v.see": "See it", "dl_v.started": "Being made. It comes to Review.", "dl_v.made": "The camera's {d} is being rendered. It comes to Review.", "dl_v.saved": "Saved.",
  "dl_v.d.made": "{d}: made", "dl_v.d.nothing": "{d}: {w}", "dl_v.d.failed": "{d}: went wrong", "dl_v.d.none": "{d}: not looked at",
  "dl_v.c.little": "too little to show", "dl_v.c.still": "nothing moved", "dl_v.c.black": "too dark", "dl_v.c.white": "too bright", "dl_v.c.blurred": "blurred", "dl_v.c.frozen": "the picture stood still", "dl_v.c.recording": "still recording", "dl_v.c.empty": "no films that day", "dl_v.c.unreadable": "the films could not be read",
  "dl_v.again": "again at {t}", "dl_v.stopped": "press Make one now to try again", "dl_v.held": "{n} wait for your yes", "dl_v.gone": "The folder is not there.", "dl_v.next": "first one after {t}",
  "dl_v.crop": "Part of the picture", "dl_v.auto": "Auto", "dl_v.left": "Left", "dl_v.middle": "Middle", "dl_v.right": "Right", "dl_v.trim": "Cut off edges (%)", "dl_v.trimwhy": "Cuts a strip off each side before the film is made: a clock the camera writes into the picture, a roof in the corner, a smeared edge. The rest is enlarged to fill the frame.", "dl_v.top": "Top", "dl_v.bottom": "Bottom", "dl_v.hour": "Look at", "dl_v.seconds": "Length (s)", "dl_v.ja": "Words (empty: from your approved words)", "dl_v.en": "English under them", "dl_v.match": "Only files like", "dl_v.blur": "Blur faces", "dl_v.save": "Save", "dl_v.remove": "Remove", "dl_v.removed": "Removed. Its films and reels stay.",
  "job.daily": "A camera's day",
  "dl_v.load": "Reading the cameras…", "dl_v.many": "Many days", "dl_v.manywhy": "One film of the same view over many days: a moment of each, near the same hour. It suits a season, a building site or a plant. One photo a day is enough. It waits in Review.",
  "dl_v.mfrom": "From", "dl_v.mto": "To", "dl_v.mlook": "Looking for the days…", "dl_v.mmore": "Reading dates: {n} files to go", "dl_v.mcount": "{n} days, {a} to {b}", "dl_v.mfew": "{n} days here. A film needs {m}.", "dl_v.mline": "Words (empty: it counts the days)", "dl_v.mdates": "Show the date", "dl_v.mgo": "Make the film",
  "dl_v.m.made": "{n} days in one film. It is being rendered and comes to Review.", "dl_v.m.left": "{n} left out", "dl_v.c.few": "too few days can be shown",
});
Object.assign(I18N.ja, {
  "dl_v.h": "カメラから、毎日1本のショート", "dl_v.why": "1日に1回、カメラがその日に撮ったものを見て、明るくて動きのあるところを選び、日付とことばと音楽の付いた縦のタイムラプスを1本作ります。レビューで、あなたの「はい」を待ちます。短い動画でも、1日分の長い動画でも、数分おきの写真でも使えます。見せるものがない日は作りません。",
  "dl_v.add": "カメラのフォルダを追加", "dl_v.use": "このフォルダを使う", "dl_v.on": "毎日", "dl_v.make": "今すぐ1本作る", "dl_v.making": "作っています…", "dl_v.set": "{n}の設定", "dl_v.none": "カメラの保存先フォルダを選んでください。",
  "dl_v.see": "見る", "dl_v.started": "作っています。できたらレビューに出ます。", "dl_v.made": "カメラの{d}を書き出しています。できたらレビューに出ます。", "dl_v.saved": "保存しました。",
  "dl_v.d.made": "{d}：作りました", "dl_v.d.nothing": "{d}：{w}", "dl_v.d.failed": "{d}：失敗しました", "dl_v.d.none": "{d}：まだ見ていません",
  "dl_v.c.little": "見せられる映像が短すぎます", "dl_v.c.still": "動きがありません", "dl_v.c.black": "暗すぎます", "dl_v.c.white": "明るすぎます", "dl_v.c.blurred": "ぼやけています", "dl_v.c.frozen": "映像が止まっています", "dl_v.c.recording": "まだ撮影中です", "dl_v.c.empty": "この日の映像がありません", "dl_v.c.unreadable": "映像を読めません",
  "dl_v.again": "{t}にもう一度", "dl_v.stopped": "「今すぐ1本作る」でもう一度", "dl_v.held": "{n}本が確認待ち", "dl_v.gone": "フォルダが見つかりません。", "dl_v.next": "最初の1本は{t}のあと",
  "dl_v.crop": "使う部分", "dl_v.auto": "自動", "dl_v.left": "左", "dl_v.middle": "中央", "dl_v.right": "右", "dl_v.trim": "端を切り取る（％）", "dl_v.trimwhy": "動画を作る前に、上下左右の端を切り取ります。カメラが書き込む時計や、隅に写る屋根、にじんだ端を消せます。残りは画面いっぱいに広げます。", "dl_v.top": "上", "dl_v.bottom": "下", "dl_v.hour": "見る時刻", "dl_v.seconds": "長さ（秒）", "dl_v.ja": "ことば（空なら承認済みから選びます）", "dl_v.en": "下に出す英語", "dl_v.match": "このファイル名だけ", "dl_v.blur": "顔をぼかす", "dl_v.save": "保存", "dl_v.remove": "外す", "dl_v.removed": "外しました。映像とリールは残ります。",
  "job.daily": "カメラの1日",
  "dl_v.load": "カメラを読んでいます…", "dl_v.many": "何日分を1本に", "dl_v.manywhy": "同じ景色の何日分もを、1本の動画にします。毎日ほぼ同じ時刻の一場面を、日付順につなぎます。季節の移り変わりや工事、植物に向いています。1日1枚の写真でも作れます。できたらレビューに出ます。",
  "dl_v.mfrom": "最初の日", "dl_v.mto": "最後の日", "dl_v.mlook": "日を調べています…", "dl_v.mmore": "日付を読んでいます：あと{n}件", "dl_v.mcount": "{n}日分（{a}〜{b}）", "dl_v.mfew": "{n}日分しかありません。{m}日分から作れます。", "dl_v.mline": "ことば（空なら日数を入れます）", "dl_v.mdates": "日付を出す", "dl_v.mgo": "動画を作る",
  "dl_v.m.made": "{n}日分を1本にしました。書き出しが終わるとレビューに出ます。", "dl_v.m.left": "{n}日分は使えませんでした", "dl_v.c.few": "見せられる日が足りません",
});
const dailyv = { v: null, err: "", busy: false, open: "", many: "", days: {}, typed: {}, job: null, asked: false };
const dlDay = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "short" });
const dlHere = () => atHome() && page === "footage" && footTabNow() === "add";
async function dailyLoad() {
  if (dailyv.busy) return;
  dailyv.busy = true; dailyv.err = "";
  try { dailyv.v = await api("/api/daily"); if (dailyv.v.making) dailyv.job = dailyv.v.making; } catch (e) { dailyv.err = e.message; }
  dailyv.busy = false;
  if (dlHere()) renderHome(true);
}
/** The live job: its steps while it runs, then what came of it. A look by itself that found nothing says nothing. */
function dailyJob(j) {
  const was = dailyv.job?.status; dailyv.job = j;
  if (isActive(j)) { if (was !== j.status && dlHere()) renderHome(true); else { const el = document.getElementById("dlNow"); if (el) el.textContent = jobLabel(j.label) || tr("dl_v.making"); } return; }
  const r = j.result;
  if (j.status === "done" && r?.many && r.state === "made") { const n = Object.keys(r.left || {}).length; toast(`${ico("check", "sm")} ${esc(tr("dl_v.m.made", { n: r.days }))}${n ? ` ${esc(tr("dl_v.m.left", { n }))}: ${esc(Object.keys(r.left).slice(0, 4).map(dlDay).join(", "))}` : ""}`, 12000); }
  else if (r?.many) toast(`${ico("info", "sm")} ${esc(r.code ? tr(`dl_v.c.${r.code}`) : r.why || "")}`, 12000);
  else if (j.status === "done" && r?.state === "made" && !r.same) toast(`${ico("check", "sm")} ${esc(tr("dl_v.made", { d: dlDay(r.day) }))}`, 9000);
  else if (dailyv.asked && r) toast(`${ico(r.state === "made" ? "check" : "info", "sm")} ${esc(dlSays(r))}`, 9000);
  dailyv.asked = false;
  if (j.status === "error") toast(`${ico("alert", "sm")} ${esc(plainFail((j.lines || []).slice(-1)[0]))}`, 10000);
  dailyv.v = null;
  if (dlHere()) renderHome(true);
}
const dlSays = (r) => tr(`dl_v.d.${r.state || "none"}`, { d: dlDay(r.day), w: r.code ? tr(`dl_v.c.${r.code}`) : r.why || "" });
/** The last seven days, oldest first, as squares. */
function dlDays(c) {
  const by = Object.fromEntries(c.runs.map((r) => [r.day, r])), last = new Date(`${c.day}T12:00:00Z`);
  return `<span class="dl-days">${Array.from({ length: 7 }, (_, i) => new Date(last - (6 - i) * 864e5).toISOString().slice(0, 10)).map((d) => {
    const r = by[d] || { day: d }, tip = dlSays(r), mark = { made: ico("check", "sm"), nothing: "–", failed: ico("alert", "sm") }[r.state] || "";
    const pic = r.state === "made" ? shCover(r.slug, 120) : "", inside = `${pic ? `<img src="${esc(pic)}" alt="" loading="lazy">` : ""}<small aria-hidden="true">${esc(new Date(`${d}T12:00:00`).toLocaleDateString(vzL(), { weekday: "narrow" }))}</small><span aria-hidden="true">${mark}</span><span class="sr">${esc(tip)}</span>`;
    return r.state === "made" ? `<a class="dl-d made" href="#/reel/${esc(r.slug)}" title="${esc(tip)}">${inside}</a>` : `<span class="dl-d ${r.state || "none"}" title="${esc(tip)}">${inside}</span>`;
  }).join("")}</span>`;
}
function dlLine(c) {
  const r = c.runs[0], wait = r && dailyv.v.retries?.[`${c.id} ${r.day}`], at = (t) => new Date(t).toLocaleTimeString(lang === "ja" ? "ja-JP" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  if (!c.there) return `<span class="bad">${ico("alert", "sm")} ${esc(tr("dl_v.gone"))}</span>`;
  if (c.held) return `<a href="#/review">${ico("eye", "sm")} ${esc(tr("dl_v.held", { n: c.waiting.length }))}</a>`;
  if (!r) return c.on ? `<span class="meta">${esc(tr("dl_v.next", { t: `${c.hour}:00` }))}</span>` : "";
  if (r.state === "made") return `<a href="#/reel/${esc(r.slug)}">${ico("play", "sm")} ${esc(dlDay(r.day))} · ${esc(tr("dl_v.see"))}</a>`;
  return `<span class="meta" title="${esc(r.why || "")}">${esc(dlSays(r))}${c.on && wait ? ` · ${esc(wait.stopped ? tr("dl_v.stopped") : tr("dl_v.again", { t: at(wait.next) }))}` : ""}</span>`;
}
/** The days in the folder, asked once per camera when its form opens. Files with no date in their name are opened a few
    seconds at a time, so the studio's other pages go on: it asks until none is left, or the form is closed. */
async function dlFind(id) {
  const mine = dailyv.days[id] = { looking: true, later: 0 };
  while (dailyv.days[id] === mine) {
    let got;
    try { got = await api(`/api/daily/days?id=${encodeURIComponent(id)}`); } catch (e) { got = { err: e.message }; }
    if (dailyv.days[id] !== mine) return;
    if (got.later && dailyv.many === id) { mine.later = got.later; const el = document.getElementById("dlLook"); if (el) el.textContent = tr("dl_v.mmore", { n: got.later }); continue; }
    if (got.later) { delete dailyv.days[id]; return; }
    dailyv.days[id] = got;
  }
  if (dlHere()) renderHome(true);
}
/** Every calendar day from the first to the last, up to 120 marks: filled where the camera has something. */
function dlStrip(all, a, b) {
  const has = new Set(all), first = new Date(`${all[0]}T12:00:00Z`), n = Math.round((new Date(`${all[all.length - 1]}T12:00:00Z`) - first) / 864e5) + 1;
  if (n > 120) return "";
  return `<span class="dl-strip" aria-hidden="true">${Array.from({ length: n }, (_, i) => new Date(+first + i * 864e5).toISOString().slice(0, 10)).map((d) => `<i class="${has.has(d) ? "has" : ""}${d >= a && d <= b ? " in" : ""}" title="${esc(dlDay(d))}"></i>`).join("")}</span>`;
}
const dlCount = (D, a, b) => { const n = D.days.filter((d) => d >= a && d <= b).length; return n < D.least ? { few: true, says: tr("dl_v.mfew", { n, m: D.least }) } : { says: tr("dl_v.mcount", { n, a: dlDay(a), b: dlDay(b) }) }; };
function dlMany(c) {
  const D = dailyv.days[c.id], v = dailyv.v;
  if (!D || D.looking) { if (!D) dlFind(c.id); return `<p class="dl-form dl-many meta" role="status" id="dlLook">${esc(D?.later ? tr("dl_v.mmore", { n: D.later }) : tr("dl_v.mlook"))}</p>`; }
  if (D.err || !D.days.length) return `<p class="dl-form dl-many meta">${esc(D.err || tr("dl_v.mfew", { n: 0, m: D.least }))}</p>`;
  const lo = D.days[0], hi = D.days[D.days.length - 1], T = dailyv.typed[c.id] || {}, a = T.from || lo, b = T.to || hi, now = dlCount(D, a, b), day = (k, val) => `<label><span>${esc(tr(`dl_v.m${k}`))}</span><input type="date" name="${k}" value="${val}" min="${lo}" max="${hi}" required></label>`;
  return `<form class="dl-form dl-many" data-dlmany="${esc(c.id)}">
    <span class="dl-have"><span data-dlstrip>${dlStrip(D.days, a, b)}</span><b data-dlcount class="${now.few ? "bad" : ""}" role="status">${esc(now.says)}</b></span>
    ${day("from", a)}${day("to", b)}
    <label><span>${esc(tr("dl_v.seconds"))}</span><input name="seconds" type="number" min="${v.seconds.min}" max="${v.seconds.max}" step="0.5" value="${esc(T.seconds || c.seconds)}"></label>
    <label class="dl-mline"><span>${esc(tr("dl_v.mline"))}</span><input name="line" maxlength="80" value="${esc(T.line || "")}"></label>
    <label class="switch"><input type="checkbox" name="dates" ${T.from && !T.dates ? "" : "checked"}><span>${esc(tr("dl_v.mdates"))}</span></label>
    <span class="dl-acts"><button type="submit" class="primary" data-kind="make" ${now.few || (dailyv.job && isActive(dailyv.job)) ? "disabled" : ""}>${ico("film", "sm")}${esc(tr("dl_v.mgo"))}</button></span></form>`;
}
function dlSet(c) {
  const v = dailyv.v, seg = ["auto", "left", "middle", "right"].map((k) => `<label class="dl-c"><input type="radio" name="crop" value="${k}" ${String(c.crop) === k ? "checked" : ""}><span>${esc(tr(`dl_v.${k}`))}</span></label>`).join("");
  const f = (k, val, more = "") => `<label class="dl-${k}"><span>${esc(tr(`dl_v.${k}`))}</span><input name="${k}" value="${esc(val)}" ${more}></label>`;
  return `<form class="dl-form" data-dlform="${esc(c.id)}">
    <fieldset><legend>${esc(tr("dl_v.crop"))}</legend><span class="dl-crop">${seg}</span></fieldset>
    <label class="dl-hour"><span>${esc(tr("dl_v.hour"))}</span><select name="hour">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === c.hour ? "selected" : ""}>${h}:00</option>`).join("")}</select></label>
    ${f("seconds", c.seconds, `type="number" min="${v.seconds.min}" max="${v.seconds.max}" step="1"`)}
    ${f("ja", c.line.ja.replace(/\n/g, " "), 'maxlength="80"')}${f("en", c.line.en, 'maxlength="120"')}${f("match", c.match, 'placeholder="*.mp4" maxlength="80"')}
    <fieldset><legend>${esc(tr("dl_v.trim"))} ${why("dl_v.trimwhy")}</legend><span class="dl-trim">${["left", "top", "right", "bottom"].map((k) => `<label><span>${esc(tr(`dl_v.${k}`))}</span><input name="trim_${k}" type="number" min="0" max="40" step="0.5" value="${esc(c.trim?.[k] || 0)}"></label>`).join("")}</span></fieldset>
    <label class="switch"><input type="checkbox" name="blur" ${c.blur ? "checked" : ""}><span>${esc(tr("dl_v.blur"))}</span></label>
    <span class="dl-acts"><button type="submit" class="primary" data-kind="do">${ico("check", "sm")}${esc(tr("dl_v.save"))}</button>
      <button type="button" data-dldel="${esc(c.id)}" data-kind="drop">${ico("x", "sm")}${esc(tr("dl_v.remove"))}</button></span></form>`;
}
function dailyHtml() {
  if (!dailyv.v && !dailyv.err) dailyLoad();
  const V = dailyv.v, busy = dailyv.job && isActive(dailyv.job), open = (c) => dailyv.open === c.id && !c.new, many = (c) => dailyv.many === c.id && !c.new;
  const row = (c) => `<li class="dl-row${c.on ? " on" : ""}">
      <label class="switch"><input type="checkbox" data-dlon="${esc(c.id)}" data-from="${esc(c.from)}" ${c.on ? "checked" : ""} aria-label="${esc(`${tr("dl_v.on")}: ${c.label}`)}"><span>${esc(tr("dl_v.on"))}</span></label>
      <b title="${esc(c.from)}">${esc(c.label)}</b>${c.new ? "" : dlDays(c)}<span class="dl-says">${dlLine(c)}</span>
      ${c.new ? "" : `<button type="button" data-dlmake="${esc(c.id)}" data-kind="make" ${busy || !c.there ? "disabled" : ""}>${ico("film", "sm")}${esc(tr("dl_v.make"))}</button>
      <button type="button" data-dlopen="${esc(c.id)}" data-kind="open" aria-expanded="${many(c)}" title="${esc(tr("dl_v.manywhy"))}" ${c.there ? "" : "disabled"}>${ico("cal", "sm")}${esc(tr("dl_v.many"))}</button>
      <button type="button" class="icon" data-dlset="${esc(c.id)}" data-kind="open" aria-expanded="${open(c)}" aria-label="${esc(tr("dl_v.set", { n: c.label }))}" title="${esc(tr("dl_v.set", { n: c.label }))}">${ico(open(c) ? "x" : "gear", "sm")}</button>`}
      ${open(c) ? dlSet(c) : many(c) ? dlMany(c) : ""}</li>`;
  return `<section class="panel dl" id="daily"><div class="row"><h3>${ico("sun", "sm")} ${esc(tr("dl_v.h"))} ${why("dl_v.why")}</h3><span class="grow"></span>
      <button type="button" data-dladd="1" data-kind="bring">${ico("plus", "sm")}${esc(tr("dl_v.add"))}</button></div>
    ${dailyv.err ? `<p class="meta bad">${ico("alert", "sm")} ${esc(dailyv.err)}</p>` : V && !V.cameras.length ? `<p class="meta">${esc(tr("dl_v.none"))}</p>` : V ? "" : `<p class="meta" role="status">${esc(tr("dl_v.load"))}</p>`}
    ${busy ? `<div class="jobline s-scheduled">${ico("clock", "sm")} <span id="dlNow">${esc(jobLabel(dailyv.job.label) || tr("dl_v.making"))}</span></div>` : ""}
    ${V?.cameras.length ? `<ul class="dl-rows">${V.cameras.map(row).join("")}</ul>` : ""}</section>`;
}
/** keep: the form stays as it is when the save fails, with what was typed. */
async function dlSave(what, said = "", keep = false) {
  try { const r = await post("/api/daily", what); if (said) toast(`${ico("check", "sm")} ${esc(said)}`, 5000); dailyv.v = null; if (dlHere()) renderHome(true); return r; }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 10000); if (!keep) { dailyv.v = null; if (dlHere()) renderHome(true); } return null; }
}
document.addEventListener("change", (e) => {
  const d = e.target.dataset; if (d?.dlon === undefined) return;
  dlSave(d.from.startsWith("keep:") ? { from: d.from, on: e.target.checked } : { id: d.dlon, on: e.target.checked });
});
document.addEventListener("input", (e) => {  // the days between the two dates, as they are chosen
  const form = e.target.closest?.("[data-dlmany]"); if (!form) return;
  dailyv.typed[form.dataset.dlmany] = Object.fromEntries(new FormData(form));  // the page is drawn again while a film is made: this stays
  if (!["from", "to"].includes(e.target.name)) return;
  const D = dailyv.days[form.dataset.dlmany], a = form.elements.from.value, b = form.elements.to.value; if (!D?.days || !a || !b) return;
  const now = dlCount(D, a, b), says = form.querySelector("[data-dlcount]");
  says.textContent = now.says; says.classList.toggle("bad", !!now.few);
  form.querySelector("[data-dlstrip]").innerHTML = dlStrip(D.days, a, b);
  form.querySelector("[type=submit]").disabled = !!now.few || !!(dailyv.job && isActive(dailyv.job));
});
document.addEventListener("submit", async (e) => {
  const film = e.target.closest?.("[data-dlmany]");
  if (film) {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(film));
    try {
      dailyv.job = await post("/api/daily/make", { id: film.dataset.dlmany, many: { from: b.from, to: b.to, seconds: Number(b.seconds), dates: b.dates === "on", ...(b.line.trim() ? { line: { ja: b.line } } : {}) } });
      dailyv.asked = true; dailyv.many = ""; delete dailyv.typed[film.dataset.dlmany]; toast(`${ico("film", "sm")} ${esc(tr("dl_v.started"))}`, 6000);
    } catch (err) { return toast(`${ico("alert", "sm")} ${esc(err.message)}`, 10000); }  // the form stays, with what was typed
    if (dlHere()) renderHome(true);
    return;
  }
  const form = e.target.closest?.("[data-dlform]"); if (!form) return;
  e.preventDefault();
  const b = Object.fromEntries(new FormData(form));
  const done = await dlSave({ id: form.dataset.dlform, ...(b.crop ? { crop: b.crop } : {}), trim: Object.fromEntries(["left", "top", "right", "bottom"].map((k) => [k, Number(b[`trim_${k}`])])), hour: Number(b.hour), seconds: Number(b.seconds), match: b.match, blur: b.blur === "on", line: { ja: b.ja, en: b.en } }, tr("dl_v.saved"), true);
  if (done) { dailyv.open = ""; if (dlHere()) renderHome(true); }
});
document.addEventListener("click", async (e) => {
  const at = (k) => e.target.closest?.(`[data-${k}]`);
  let b;
  if ((b = at("dladd"))) { foot.picker = { roots: null, list: null, report: null, job: null, mode: "gps", want: "daily" }; return pickerGo(null); }
  if ((b = at("dluse"))) { foot.picker = null; const r = await dlSave({ from: b.dataset.dluse }); if (r?.camera) { dailyv.open = r.camera.id; if (dlHere()) renderHome(true); } return; }
  if ((b = at("dlopen"))) { const id = b.dataset.dlopen; dailyv.open = ""; dailyv.many = dailyv.many === id ? "" : id; delete dailyv.days[id]; delete dailyv.typed[id]; return renderHome(true); }
  if ((b = at("dlset"))) { dailyv.many = ""; dailyv.open = dailyv.open === b.dataset.dlset ? "" : b.dataset.dlset; return renderHome(true); }
  if ((b = at("dldel"))) {
    try { await post("/api/daily/remove", { id: b.dataset.dldel }); toast(`${ico("check", "sm")} ${esc(tr("dl_v.removed"))}`, 5000); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
    dailyv.v = null; dailyv.open = ""; return renderHome(true);
  }
  if ((b = at("dlmake"))) {
    b.disabled = true;
    try { dailyv.job = await post("/api/daily/make", { id: b.dataset.dlmake, again: true }); dailyv.asked = true; toast(`${ico("film", "sm")} ${esc(tr("dl_v.started"))}`, 6000); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 10000); }
    if (dlHere()) renderHome(true);
  }
});
