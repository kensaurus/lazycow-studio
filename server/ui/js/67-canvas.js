/* ---------- The canvas: one prompt setup as a chat (29 Dec 2026, docs/one-prompt-setup.md) ----------
   The owner: "its a white canvas, user answer to build it up slowly by slowly". On one side a few short questions; on the
   other an empty page that fills with the real things as they are decided: the name as a sign, the clock of the place, the
   networks, the first videos as posters. Each piece is one row of the plan that waits (server/setup.mjs), so the person's own
   agent fills the same canvas through MCP. At the end every change is looked over as before and after, one press sets it, and
   the studio opens. Nothing here waits for show: a piece appears the moment it is known. */
var cv = { mode: "", busy: false, err: "", mine: "", look: false, picks: new Set(), hello: null, why: "", over: false, tick: 0 };
const cvBox = () => document.getElementById("cv");
const cvIsOpen = () => !!cvBox()?.open;
const cvStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off";
const cvPlan = () => sp.v?.waiting || null;
const cvOther = () => { const by = cvPlan()?.by; return by && by !== "chat" ? by : ""; };  // the name of the agent that fills it from outside

/** The clock of the place, by its hands and in figures. */
function cvClock(zone) {
  let h = 0, m = 0, say = "";
  try { say = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date()); [h, m] = say.split(":").map(Number); } catch { /* a zone this browser does not know: the hands stand at twelve */ }
  const hand = (deg, len, w) => `<line x1="50" y1="50" x2="50" y2="${50 - len}" stroke-width="${w}" transform="rotate(${deg} 50 50)"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/>${[0, 90, 180, 270].map((d) => `<line x1="50" y1="10" x2="50" y2="16" stroke-width="4" transform="rotate(${d} 50 50)"/>`).join("")}${hand(h * 30 + m / 2, 24, 7)}${hand(m * 6, 34, 4)}</svg><span><b>${esc(String(zone).split("/").pop().replace(/_/g, " "))}</b>${esc(say)}</span>`;
}
/** What one row of the plan looks like on the page: [class, inside]. */
function cvLook(r) {
  const v = r.to, poster = (hook, title) => ["poster", `<q>${esc(hook || title)}</q><span>${esc(title)}</span>`];
  if (r.set === "project.name") return ["name", `<b>${esc(v)}</b>`];
  if (r.set === "project.about") return ["about", `<p>${esc(v)}</p>`];
  if (r.set === "project.timezone") return ["clock", cvClock(v)];
  if (r.type === "networks") return ["nets", `<div>${v.map((n) => `<span title="${esc(NET_NAME[n] || n)}">${netLogo(chOf(n))}<small>${esc(NET_NAME[n] || n)}</small></span>`).join("")}</div>`];
  if (r.type === "preset") return poster(spSay(r.show?.hook), spSay(r.show?.title));
  if (r.type === "theme") return poster(v.hook, v.title);
  if (/^goals\.(film|make|post)$/.test(r.set) && v) return ["week", `<h3>${esc(spSay(r.what))}</h3><div aria-hidden="true">${Array.from({ length: Math.max(7, Math.min(v, 14)) }, (_, i) => `<i class="${i < v ? "on" : ""}"></i>`).join("")}</div><b>${esc(tr("cv.aweek", { n: v }))}</b>`];
  if (r.set === "project.noPrices" && v) return ["sticker", `<b>${esc(tr("cv.noprices"))}</b>`];
  if (r.set === "project.banned") return ["words", `<h3>${esc(spSay(r.what))}</h3><p>${v.map((w) => `<s>${esc(w)}</s>`).join(" ")}</p>`];
  if (r.set === "project.hashtags") return ["words", `<p>${v.map((w) => `<b>${esc(String(w).startsWith("#") ? w : `#${w}`)}</b>`).join(" ")}</p>`];
  return ["bit", `<h3>${esc(spSay(r.what))}</h3><p>${r.adds || r.was == null || r.was === "" || r.was?.length === 0 ? "" : `<s>${spVal(r, r.was)}</s> `}<b>${spVal(r, r.to)}</b></p>`];
}
/** Put the pieces in place. What is there already stays where it is and only what is new or different moves. */
function cvPieces(p) {
  const grid = cvBox().querySelector(".cv-grid"), rows = [...(p?.had || []), ...(p?.rows || [])], still = cvStill(), had = new Set(p?.had || []), id = (r) => (r.adds ? r.key : r.set), was = new Map([...grid.children].map((el) => [el.dataset.cvid, [el, el.getBoundingClientRect()]]));
  const fresh = [];
  rows.forEach((r, n) => {
    const [cls, inside] = cvLook(r), off = sp.off.has(r.key), html = had.has(r) ? inside : `${inside}<button type="button" data-cvoff="${esc(r.key)}" data-kind="quiet" aria-pressed="${off}" aria-label="${esc(tr(off ? "cv.back" : "cv.out", { w: spSay(r.what) }))}">${ico(off ? "undo" : "x", "sm")}</button>`;
    let el = was.get(id(r))?.[0];
    if (!el) { el = document.createElement("li"); el.dataset.cvid = id(r); fresh.push(el); }
    el.className = `cv-${cls} cv-g-${r.group}${off ? " off" : ""}${had.has(r) ? " had" : ""}`; el.title = had.has(r) ? tr("cv.had") : r.why || "";
    if (el.cvHtml !== html) { if (el.cvKey && el.cvKey !== r.key && !still) el.animate([{ transform: "scale(1.06)", filter: "brightness(1.25)" }, { transform: "none", filter: "none" }], { duration: 420, easing: "ease-out" }); el.innerHTML = html; el.cvHtml = html; el.cvKey = r.key; }
    if (grid.children[n] !== el) grid.insertBefore(el, grid.children[n] || null);
  });
  const ids = new Set(rows.map(id)); for (const [k, [el]] of was) if (!ids.has(k)) el.remove();
  grid.parentElement.classList.toggle("some", rows.length > 0);
  if (still) return;
  for (const [el, a] of was.values()) { if (!el.isConnected) continue; const b = el.getBoundingClientRect(), x = a.left - b.left, y = a.top - b.top; if (Math.abs(x) + Math.abs(y) > 2) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" }); }
  fresh.forEach((el, n) => el.animate([{ opacity: 0, transform: `translateY(-26px) scale(.7) rotate(${n % 2 ? 4 : -4}deg)` }, { opacity: 1, transform: "translateY(0) scale(1.05) rotate(0)", offset: 0.62 }, { opacity: 1, transform: "none" }], { duration: 460, delay: n * 80, fill: "backwards", easing: "cubic-bezier(.2,.9,.3,1)" }));
  if (fresh.length) fresh.at(-1).scrollIntoView({ block: "nearest", behavior: "smooth" });
}
/** Write `html` into `el` only when it is not there already, and keep the cursor where it was. */
function cvPut(el, html) { if (el.cvHtml === html) return; const held = focusHeld(); el.innerHTML = html; el.cvHtml = html; focusBack(held); }
function cvPaint() {
  const box = cvBox(); if (!box?.open || cv.over) return;
  const p = cvPlan(), c = sp.v?.chat || {}, busy = cv.busy || c.busy, other = cvOther(), n = p ? p.rows.filter((r) => !sp.off.has(r.key)).length : 0, q = p?.questions?.[0] || (p?.talk?.length ? null : cv.hello);
  const talk = [...(p?.talk?.length ? [] : [cv.hello && { who: "agent", say: cv.hello.ask }]), ...(p?.talk || []), cv.mine && p?.talk?.findLast((t) => t.who === "you")?.say !== cv.mine.replace(/\s+/g, " ") && { who: "you", say: cv.mine }].filter(Boolean);
  const look = cv.look && p?.rows.length, why = c.why || cv.err;
  box.classList.toggle("look", Boolean(look));
  cvPieces(p);
  cvPut(box.querySelector(".cv-n"), p?.rows.length ? `+${p.rows.length}<span class="sr"> ${esc(tr("cv.changes"))}</span>` : "");
  const log = box.querySelector(".cv-talk"), html = talk.map((t) => `<li class="${t.who === "you" ? "you" : "agent"}">${esc(t.say)}</li>`).join("") + (busy ? `<li class="agent dots" aria-label="${esc(tr("cv.thinks"))}"><i></i><i></i><i></i></li>` : "");
  const news = log.cvHtml !== html; cvPut(log, html);
  cvPut(box.querySelector(".cv-check"), look ? `<h3>${esc(tr("cv.lookt"))}</h3><div class="sp-rows">${spRows(p, true)}</div>${spLeft(p)}` : "");
  cvPut(box.querySelector(".cv-picks"), look || busy || other || !q ? "" : `${q.choices.map((x) => `<button type="button" data-cvpick="${esc(x)}" data-kind="quiet" class="${cv.picks.has(x) ? "on" : ""}" ${q.many ? `aria-pressed="${cv.picks.has(x)}"` : ""}>${esc(x)}</button>`).join("")}${q.many ? `<button type="button" class="primary" data-cvpicked data-kind="do" ${cv.picks.size ? "" : "disabled"}>${esc(tr("cv.these"))}</button>` : ""}`);
  const zone = look && p.rows.some((r) => r.set === "project.timezone" && !sp.off.has(r.key));
  cvPut(box.querySelector(".cv-end"), `${sp.err || (why && !busy) ? `<p class="cn-fix bad" role="alert">${ico("alert", "sm")}<span>${esc(sp.err || cv.err || tr("as_v.e." + asKey(why)))}</span></p>${c.why && !sp.err ? `<button type="button" data-cvretry data-kind="quiet">${ico("refresh", "sm")}${esc(tr("cv.retry"))}</button>` : ""}` : ""}
    ${other && !look ? `<p class="meta">${esc(tr("cv.other", { w: other }))}</p><button type="button" data-cvhere data-kind="quiet">${esc(tr("cv.here"))}</button>` : ""}
    ${look ? `<button type="button" class="primary big" data-spgo="${esc(p.id)}" data-kind="do" ${n && !sp.busy ? "" : "disabled"}>${sp.busy === "go" ? `<span class="spin"></span>` : ico("check", "sm")}${esc(tr(n === 1 ? "sp.go1" : "sp.gon", { n }))}</button><button type="button" data-cvlook="0" data-kind="quiet">${esc(tr("cv.more"))}</button><p class="as-safe">${ico("shield", "sm")} ${esc(tr(zone ? "sp.zone" : "sp.safe"))}</p>`
    : p?.rows.length && !busy ? `<button type="button" class="${p.ready ? "primary big" : ""}" data-cvlook="1" data-kind="open">${esc(tr("cv.look"))}</button>` : ""}`);
  box.querySelector(".cv-say").hidden = Boolean(look || other);
  box.querySelector(".cv-say button").disabled = Boolean(busy);
  const foot = cv.mode === "script" && !p?.rows.length ? `${esc(tr("cv.script"))} <a href="#/keys/connect" data-cvleave>${esc(tr("sp.connect"))} ›</a>` : "";
  cvPut(box.querySelector(".cv-foot"), foot);
  if (news) log.scrollTop = log.scrollHeight;  // last, when the choices under it have their height
}
function cvBuild() {
  document.body.insertAdjacentHTML("beforeend", `<dialog id="cv" class="cv" aria-labelledby="cvT"><section class="cv-chat">
    <div class="cv-head"><h2 id="cvT">${esc(tr("cv.t"))}</h2><button type="button" class="cv-skip" data-cvclose data-kind="quiet">${esc(tr("cv.skip"))}</button></div>
    <ol class="cv-talk" role="log" aria-live="polite" tabindex="0" aria-label="${esc(tr("cv.t"))}"></ol><div class="cv-check"></div><div class="cv-picks"></div>
    <form class="cv-say" data-cvform="1"><input id="cvSay" maxlength="600" autocomplete="off" aria-label="${esc(tr("cv.say"))}" placeholder="${esc(tr("cv.say"))}"><button type="submit" class="primary icon" data-kind="ai" aria-label="${esc(tr("cv.send"))}">${ico("chev-r", "sm")}</button></form>
    <div class="cv-end"></div><p class="cv-foot meta"></p></section>
    <section class="cv-page" aria-label="${esc(tr("cv.page"))}"><p class="cv-blank">${esc(tr("cv.blank"))}</p><span class="cv-n"></span><ul class="cv-grid"></ul><div class="cv-fin" role="status"></div></section></dialog>`);
  const box = cvBox();
  box.addEventListener("close", () => { clearInterval(cv.tick); box.remove(); spPaint(); });
}
/** Open it. `first`: what the person has written already, their first answer. */
async function cvOpen(first = "", ready = /** @type {any} */ (null)) {
  if (cvIsOpen()) return;
  Object.assign(cv, { busy: Boolean(first), err: "", mine: first, look: false, picks: new Set(), over: false }); sp.err = "";
  cvBuild(); cvBox().showModal(); cvPaint();
  if (matchMedia("(pointer: fine)").matches) document.getElementById("cvSay").focus();
  cv.tick = setInterval(() => cvPaint(), 30_000);  // the clock's hands
  try { const v = ready || await post("/api/setup", { action: "open", lang }); spKeep(v); cv.mode = v.chat.mode; cv.hello = v.chat.hello; }
  catch (e) { cv.err = e.message; }
  if (first && !cv.err) return cvTell(first);
  cv.busy = false; cvPaint();
}
/** One answer. The pieces arrive on their own while it is worked in (spLoad, from the "setup" event). */
async function cvTell(text) {
  const say = text.trim(); if (!say) return;
  Object.assign(cv, { busy: true, err: "", mine: say, look: false, picks: new Set() }); cvPaint();
  try { spKeep(await post("/api/setup", { action: "say", text: say, lang })); cv.mode = sp.v.chat.mode; sp.wish = ""; lsSet("lc.sp.wish", ""); }
  catch (e) { cv.err = e.message; const i = document.getElementById("cvSay"); if (i && !i.value) i.value = say; }
  Object.assign(cv, { busy: false, mine: "" }); cvPaint();
  if (matchMedia("(pointer: fine)").matches && !cv.look) document.getElementById("cvSay")?.focus();
}
/** It is set: the chat leaves, the pieces close up into the finished page, and the studio opens on Today. */
async function cvEnd() {
  const box = cvBox(); if (!box?.open) return;
  cv.over = true; clearInterval(cv.tick);
  const last = sp.v.last, bad = last.rows.some((r) => ["failed", "changed"].includes(r.state));
  try { sessionStorage.setItem("lc.cv.done", "1"); } catch { /* private window */ }
  location.hash = bad ? "#/setup" : "#/";  // what did not work is told there, row by row
  box.querySelector(".cv-fin").innerHTML = `<b>${esc(tr("cv.fin"))}</b><span>${esc(tr("cv.opens"))}</span>`; box.classList.add("over");
  await new Promise((r) => setTimeout(r, cvStill() ? 300 : 1500));
}
/** A project with nothing in it starts with the chat, once; it can be left at once and is always on Settings. It opens when
    the studio is ready to talk, and not at all where nothing may be changed. */
function cvFirst() {
  const key = `lc.cv.first.${wsView?.running || ""}`;
  if (cv.first || !wsView?.running || inSample() || lsGet(key, "")) return;
  cv.first = true;
  (async () => { await spLoad(); if (sp.v.gone || sp.v.last) return;
    const v = await post("/api/setup", { action: "open", lang }).catch(() => null);
    if (v && !document.querySelector("dialog[open]") && atHome()) { lsSet(key, "1"); cvOpen("", v); } })();
}
try { if (sessionStorage.getItem("lc.cv.done")) { sessionStorage.removeItem("lc.cv.done"); setTimeout(() => toast(`${ico("check", "sm")} ${esc(tr("cv.done"))} <a href="#/setup">${esc(tr("sp.undo"))} ›</a>`, 12000), 1200); } } catch { /* private window */ }
document.addEventListener("submit", (e) => {
  if (!e.target.matches?.("[data-cvform]")) return;
  e.preventDefault(); const i = document.getElementById("cvSay"), text = i.value.trim();
  if (!text || cv.busy) return i.focus();
  i.value = ""; cvTell(text);
});
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-cvopen], [data-cvclose], [data-cvleave], [data-cvpick], [data-cvpicked], [data-cvlook], [data-cvoff], [data-cvhere], [data-cvretry]"); if (!b) return;
  const d = b.dataset;
  if ("cvopen" in d) return void cvOpen();
  if ("cvclose" in d || "cvleave" in d) return cvBox().close();
  if ("cvpicked" in d) return void cvTell([...cv.picks].join(", "));
  if ("cvpick" in d) { if (!cvPlan()?.questions?.[0]?.many) return void cvTell(d.cvpick); cv.picks[cv.picks.has(d.cvpick) ? "delete" : "add"](d.cvpick); return cvPaint(); }
  if ("cvlook" in d) { cv.look = d.cvlook === "1"; return cvPaint(); }
  if ("cvoff" in d) { sp.off[sp.off.has(d.cvoff) ? "delete" : "add"](d.cvoff); return cvPaint(); }
  if ("cvhere" in d) return void cvTell(tr("cv.heresay"));
  cvTell(cvPlan()?.talk?.filter((t) => t.who === "you").at(-1)?.say || "");
});
Object.assign(I18N.en, {
  "cv.t": "Let us build your studio", "cv.skip": "Skip", "cv.say": "Your answer", "cv.send": "Send", "cv.page": "Your studio so far", "cv.blank": "A blank page. Answer, and it fills.", "cv.changes": "changes so far", "cv.thinks": "Working it in",
  "cv.these": "These", "cv.look": "Check it", "cv.lookt": "Before and after", "cv.more": "Change something", "cv.out": "Leave out: {w}", "cv.back": "Put back: {w}", "cv.aweek": "{n} a week", "cv.noprices": "No prices",
  "cv.retry": "Try again", "cv.other": "{w} is building this with you. Answer there.", "cv.here": "Go on here instead", "cv.heresay": "Let us go on here.", "cv.script": "These are set questions. For a real chat, use your AI agent.", "cv.had": "Set that way already", "cv.fin": "This is your studio.", "cv.opens": "Opening it", "cv.done": "Your studio is set up.",
});
Object.assign(I18N.ja, {
  "cv.t": "スタジオを一緒に作りましょう", "cv.skip": "あとで", "cv.say": "答えを書く", "cv.send": "送る", "cv.page": "今のスタジオ", "cv.blank": "まだ白紙です。答えるたびに、できていきます。", "cv.changes": "件の変更", "cv.thinks": "反映しています",
  "cv.these": "これで決まり", "cv.look": "確かめる", "cv.lookt": "変更の前と後", "cv.more": "直したい", "cv.out": "外す：{w}", "cv.back": "戻す：{w}", "cv.aweek": "週{n}本", "cv.noprices": "値段は出さない",
  "cv.retry": "もう一度", "cv.other": "{w}と話しながら作っています。答えはそちらへ。", "cv.here": "ここで続ける", "cv.heresay": "ここで続けましょう。", "cv.script": "決まった質問です。AIエージェントをつなぐと、自由に話せます。", "cv.had": "もうこの設定です", "cv.fin": "これがあなたのスタジオです。", "cv.opens": "開いています", "cv.done": "スタジオの設定ができました。",
});
