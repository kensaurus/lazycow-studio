/* Films carried by one picture idea (py/studio/trick.py, src/trick/): a wall of ideas made from this library, each playing as a
   rough, and the board where one of them is changed while it plays. The film's own drawing runs here (/api/tricks/drawing.js). */
const TK = { turn: 0, got: null, err: "", busy: false, code: "", at: null, players: [], play: null, props: null, asked: "", t: 0, paused: false, timer: 0, away: "" };
/** Load the drawing once, then paint the page again. */
function tkReady() {
  if (window.LazycowTrick) return true;
  if (!TK.code) {
    TK.code = "coming";
    const el = document.createElement("script"); el.src = "/api/tricks/drawing.js"; el.nonce = document.querySelector("script[nonce]")?.nonce || "";
    const show = (how) => { TK.code = how; tkArrived(); };
    el.onload = () => show("here"); el.onerror = () => show("failed");
    document.head.append(el);
  }
  return false;
}
/** Something the page waited for is here. Only the part that waited is drawn again: a whole redraw would take the field away from
    somebody who is typing (also a Japanese word that is not finished yet). */
function tkArrived() {
  if (page !== "explainer" || !atHome()) return;
  if (document.querySelector("#home .tk-top")) return renderHome(true);
  const box = document.querySelector("#home [data-tkbox]"); if (!box) return;
  if (TK.code === "failed") box.innerHTML = `<span class="tk-hold">${ico("alert")} ${esc(tr("tk.nodraw"))}</span>`;
  else if (!TK.away && TK.play) { TK.play.update(tkSmall(TK.props, 720)); tkPaint(); } else if (!TK.away) tkMount();
  tkSay();
}
/** Small copies of the stills instead of the files' own paths. */
const tkSmall = (props, w) => ({ ...props, parts: props.parts.map((p) => ({ ...p, src: p.src ? thumb(p.src, w) : "" })) });

/* ---------- the ideas ---------- */
function tkLoad(turn = TK.turn) {
  if (TK.busy) return;
  TK.busy = true; TK.err = ""; TK.lang = plLang();
  api(`/api/tricks?lang=${TK.lang}&turn=${turn}`).then((v) => { TK.got = v; TK.turn = turn; }).catch((e) => { TK.err = e.message; })
    .finally(() => { TK.busy = false; if (document.querySelector("#home .tk-top")) renderHome(true); });
}
/** The body of the tab "Start with a picture". */
function tkIdeasHtml() {
  if (!TK.err && !TK.busy && (!TK.got || TK.lang !== plLang())) tkLoad();
  const ideas = TK.got?.ideas || [], ready = tkReady();
  if (ideas.length) queueMicrotask(tkWall);
  const say = TK.err ? `<div class="empty"><b>${ico("alert", "sm")} ${esc(TK.err)}</b><button type="button" data-tkagain="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("sys.retry"))}</button></div>`
    : !TK.got ? `<ol class="tk-wall mk-wall" aria-hidden="true">${MK_TRICK.map((id, i) => `<li style="--i:${i}">${mkTrick(id)}</li>`).join("")}</ol>`
    : !ideas.length ? `<div class="empty"><b>${esc(tr("tk.none"))}</b><span class="meta">${esc(tr("tk.nonewhy"))}</span><a class="btn primary" href="#/footage" data-kind="bring">${ico("plus", "sm")}${esc(tr("tk.add"))}</a></div>` : "";
  return `<div class="tk-top">${!TK.got && !TK.err ? `<span class="mk-wait" role="status"><span class="spin sm"></span>${esc(tr("tk.looking"))} <small>${esc(tr("tk.wait"))}</small></span>` : `<p class="meta">${ideas.length ? esc(tr("tk.lead")) : ""}</p>`}${why("tk.why")}<span class="grow"></span>${ideas.length ? `<a class="btn" href="#/assistant" data-tkask="1" data-kind="open">${ico("robot", "sm")}${esc(tr("tk.ask"))}</a><button type="button" data-tkturn="1" ${TK.busy ? "disabled" : ""} data-kind="do">${TK.busy ? `<span class="spin sm"></span>` : ico("refresh", "sm")}${esc(tr("tk.other"))}</button>` : ""}</div>
    ${say || `<ol class="tk-wall${TK.busy ? " dim" : ""}">${ideas.map((g, i) => { const s = TK.got.sets[g.trick]; return `<li><button type="button" class="tk-card" data-tkuse="${i}" data-kind="make"><span class="tk-rough" data-tkcard="${i}">${ready ? "" : TK.code === "failed" ? ico("alert") : `<span class="spin"></span>`}</span>
      <b>${esc(plIn(s.name))}</b><span class="meta">${esc(plIn(s.what))}</span>${mkUsed(g)}<span class="tk-go">${ico("clapper", "sm")}${esc(tr("tk.use"))}</span></button></li>`; }).join("")}</ol>`}`;
}
/** Every card shows its film; the first plays, and the one under the pointer or the keyboard. */
function tkWall() {
  for (const p of TK.players) p.stop();
  TK.players = [];
  if (!window.LazycowTrick) return;
  const calm = moCalm();
  document.querySelectorAll("#home [data-tkcard]").forEach((box, i) => {
    const props = TK.got?.ideas[+box.dataset.tkcard]?.rough; if (!props) return;
    const p = window.LazycowTrick.play(box, tkSmall(props, 320), { playing: false }), rest = Math.min(props.seconds - 0.1, (props.parts[1]?.from || 0) + Math.min(2, (props.parts[1]?.sec || 2.4) - 0.35));
    p.seek(rest); p.run(i === 0 && !calm); TK.players.push(p);
    const card = box.closest(".tk-card"), go = (on) => () => { if (calm) return; TK.players.forEach((x) => x.run(x === p ? on : false)); if (on) p.seek(0); else p.seek(rest); };
    card.addEventListener("pointerenter", go(true)); card.addEventListener("focus", go(true)); card.addEventListener("pointerleave", go(false)); card.addEventListener("blur", go(false));
  });
}

/* ---------- the board of one film ---------- */
const TK_MARK = { capsule: [["#ffd23f", "#e4352b"], ["#a7dbe8", "#1c4fc4"], ["#f6b9c6", "#0f7a5a"]], museum: [["#1f4d3f", "#d8bf86"], ["#7c2524", "#e0b872"], ["#e9e4da", "#23211e"]],
  through: [["#f2c230", "#1d1710"], ["#28407e", "#ffffff"], ["#c4452c", "#fff8ef"]], board: [["#14171c", "#ffcf33"], ["#efe9dc", "#ff5b3a"], ["#8b3a22", "#ffd9a0"]], record: [["#ee4b34", "#ffd23f"], ["#2453d0", "#ff7a45"], ["#6f7a34", "#f4e3b0"]], collage: [["#d3222a", "#f1e4c9"], ["#f3b51d", "#17345f"], ["#0f7257", "#f5c9d0"]] };
/** The words and the times the rough was asked with; the same ones are not asked twice. */
const tkKey = (doc) => JSON.stringify([doc.trick, doc.way, doc.look, doc.lang, doc.mix, doc.scenes]);
function tkSoon(doc, now = false) {
  if (!doc?.trick || tkKey(doc) === TK.asked) return;
  clearTimeout(TK.timer);
  TK.timer = setTimeout(async () => {
    const key = tkKey(doc); TK.asked = key;
    try { const got = await post("/api/tricks/rough", { script: doc }); if (TK.asked !== key) return; TK.props = got; TK.away = ""; } catch (e) { if (TK.asked !== key) return; TK.away = e.message; }
    tkArrived();
  }, now ? 0 : 260);
}
const tkSay = () => { const el = document.querySelector("#home [data-tkaway]"); if (el) el.innerHTML = TK.away ? `${ico("alert", "sm")} ${esc(TK.away)}` : ""; };
/** The pictures of the rows, as the rough has them. */
function tkPaint() {
  const doc = exDoc(); let k = 0;
  (doc?.scenes || []).forEach((s, i) => { if (s.kind !== "part") return; const p = TK.props?.parts[k++], el = document.querySelector(`#home [data-tkpic="${i}"]`); if (el && p) el.style.background = p.src ? `center / cover no-repeat url("${thumb(p.src, 320)}")` : ""; });
  document.querySelectorAll("#home [data-tkmid]").forEach((el) => { el.innerHTML = tkWholeHtml(+el.dataset.tkn); });
  const line = document.querySelector("#home .tk-line"); if (line && TK.props) line.innerHTML = tkLineHtml(TK.props);
}
/** The whole still of a part, with a frame round the piece the film shows. */
function tkWholeHtml(k) {
  const at = TK.props?.parts[k], p = at?.whole || at; if (!p?.src || !p.box) return "";
  const [l, t, w, h] = p.box.map((x) => 100 * x);
  return `<img src="${thumb(p.src, 320)}" alt="" draggable="false"><i style="left:${l}%;top:${t}%;width:${w}%;height:${h}%"></i>`;
}
const tkLineHtml = (p) => [p.open && [0, p.open.sec, 0], ...p.parts.map((x, i) => [x.from, x.sec, i + 1]), p.close && [p.close.from, p.close.sec, 0]].filter(Boolean)
  .map(([from, sec, n]) => `<button type="button" data-tkgo="${from}" style="flex:${sec}" data-kind="quiet" aria-label="${esc(tr("tk.go", { t: exeClock(from) }))}">${n || ""}</button>`).join("") + `<i class="tk-at" aria-hidden="true"></i>`;
/** Put the player into the board just drawn; it keeps its second. */
function tkMount() {
  const box = document.querySelector("#home [data-tkbox]"); if (!box || !window.LazycowTrick || !TK.props) return;
  if (TK.play) { TK.t = TK.play.now(); TK.play.stop(); }
  TK.play = window.LazycowTrick.play(box, tkSmall(TK.props, 720), { playing: !TK.paused && !moCalm() });
  TK.play.seek(TK.t); tkPaint(); cancelAnimationFrame(TK.raf); TK.raf = requestAnimationFrame(tkTick);
}
function tkTick() {
  const at = document.querySelector("#home .tk-at"); if (!at || !TK.play || !TK.props) { TK.raf = 0; return; }
  at.style.left = `${(100 * TK.play.now()) / TK.props.seconds}%`; TK.raf = requestAnimationFrame(tkTick);
}
/** How many words are still the names of what is in the picture. */
function tkDraftsHtml(doc) {
  const n = (doc.scenes || []).filter((s) => s.draft).length;
  return n ? `${ico("type", "sm")}${esc(tr("tk.drafts", { n }))}` : "";
}
function tkBoardHtml(doc) {
  if (TK.film !== EX.sel) { TK.film = EX.sel; TK.play?.stop(); TK.play = null; TK.t = 0; TK.props = null; TK.asked = ""; TK.away = ""; }
  const ready = tkReady(), sc = doc.scenes || [], marks = TK_MARK[doc.trick] || [], look = Number.isInteger(doc.look) ? doc.look : TK.props?.look ?? 0, m = doc.music || "auto", tracks = EX.list?.music || [];
  tkSoon(doc, true); queueMicrotask(tkMount);
  const opt = (v, text, on) => `<option value="${esc(v)}" ${on ? "selected" : ""}>${esc(text)}</option>`, area = (k, label, rows, most) => `<label class="exfield" for="tk-${k}"><span>${esc(label)}</span><textarea id="tk-${k}" data-exf="${k}" rows="${rows}" maxlength="${most}">${esc(doc[k] || "")}</textarea></label>`;
  let n = 0;
  const row = (s, i) => {
    const part = s.kind === "part", num = part ? ++n : 0, pick = EXE.pick?.path === `scenes.${i}.src`, on = i === EXE.scene, c = Array.isArray(s.crop) ? s.crop : [0.5, 0.5, 1];
    return `<li class="${on ? "on" : ""}${s.draft ? " draft" : ""}" data-tkrow="${i}">${part ? `<button type="button" class="tk-pic" data-tkpic="${i}" data-expick="scenes.${i}.src" aria-expanded="${pick}" title="${esc(tr("tk.pic"))}" aria-label="${esc(tr("tk.picn", { n: num }))}" data-kind="quiet"><b>${num}</b></button>` : `<span class="tk-pic word">${ico("type")}</span>`}
      <div class="tk-words"><textarea data-exf="scenes.${i}.ja" rows="${Math.max(1, String(s.ja || "").split("\n").length)}" maxlength="60" aria-label="${esc(tr(part ? "tk.wn" : s.kind === "open" ? "tk.open" : "tk.close", { n: num }))}" placeholder="${esc(tr(part ? "tk.wph" : s.kind === "open" ? "tk.open" : "tk.close"))}">${esc(s.ja || "")}</textarea>
        <input data-exf="scenes.${i}.note" value="${esc(s.note || "")}" maxlength="24" aria-label="${esc(tr("tk.small"))}" placeholder="${esc(tr("tk.small"))}" autocomplete="off">
</div>
      <span class="exsec"><button type="button" class="icon sm" data-tksec="${i}" data-d="-0.2" aria-label="−0.2 s" data-kind="quiet">−</button><b>${esc(String(s.sec))}s</b><button type="button" class="icon sm" data-tksec="${i}" data-d="0.2" aria-label="+0.2 s" data-kind="quiet">+</button></span>
      <span class="tk-acts">${part ? `<button type="button" class="icon sm" data-tkup="${i}" ${num === 1 ? "disabled" : ""} title="${esc(tr("tk.up"))}" aria-label="${esc(tr("tk.up"))}" data-kind="quiet">${ico("chev-u", "sm")}</button>` : ""}<button type="button" class="icon sm" data-tkdrop="${i}" title="${esc(tr("tk.drop"))}" aria-label="${esc(tr("tk.drop"))}" data-kind="drop">${ico("x", "sm")}</button></span>
      ${part && !pick ? `<div class="tk-near"><button type="button" class="tk-whole" data-tkmid="${i}" data-tkn="${num - 1}" data-kind="quiet" aria-label="${esc(tr("tk.nearhow"))}">${tkWholeHtml(num - 1)}</button><label><span>${esc(tr("tk.near"))}</span><input type="range" min="0.3" max="1" step="0.02" value="${1.3 - c[2]}" data-tknear="${i}"><span class="meta">${esc(tr("tk.nearhow"))}</span></label></div>` : ""}
      ${pick ? `<div class="tk-pick">${exPickHtml()}</div>` : ""}</li>`;
  };
  const range = TK.got?.sets?.[doc.trick]?.parts, parts = sc.filter((s) => s.kind === "part").length;
  return `<div class="tk"><div class="tk-side"><div class="tk-box" data-tkbox="1" role="img" aria-label="${esc(tr("tk.rough"))}">${ready && TK.props ? "" : `<span class="tk-hold">${TK.code === "failed" ? `${ico("alert")} ${esc(tr("tk.nodraw"))}` : `<span class="spin"></span>`}</span>`}</div>
      <div class="tk-bar"><button type="button" class="icon" data-tkplay="1" aria-label="${esc(tr(TK.paused ? "tk.play" : "tk.pause"))}" title="${esc(tr(TK.paused ? "tk.play" : "tk.pause"))}" data-kind="open">${ico(TK.paused ? "play" : "pause", "sm")}</button><div class="tk-line">${TK.props ? tkLineHtml(TK.props) : ""}</div></div>
      <p class="warnline" data-tkaway role="status">${TK.away ? `${ico("alert", "sm")} ${esc(TK.away)}` : ""}</p>
      <div class="tk-looks" role="radiogroup" aria-label="${esc(tr("tk.colour"))}"><span class="meta">${esc(tr("tk.colour"))}</span>${marks.map(([a, b], i) => `<button type="button" role="radio" aria-checked="${i === look}" class="${i === look ? "on" : ""}" data-tklook="${i}" aria-label="${esc(tr("tk.colourn", { n: i + 1 }))}" data-kind="quiet"><i style="background:linear-gradient(135deg, ${a} 50%, ${b} 50%)"></i></button>`).join("")}
        ${doc.trick === "through" ? ["in", "out"].map((w) => `<button type="button" role="radio" aria-checked="${(doc.way || "in") === w}" class="tk-way${(doc.way || "in") === w ? " on" : ""}" data-tkway="${w}" data-kind="quiet">${esc(tr(`tk.way.${w}`))}</button>`).join("") : ""}</div>
      <p class="meta">${esc(tr(TK.got?.sets?.[doc.trick]?.outline ? "tk.roughcut" : "tk.roughnote"))}</p></div>
    <div class="tk-main">${hzHtml(doc)}${mxHtml(doc)}<div class="ff-h"><b>${esc(tr("tk.words"))}</b>${why("tk.wordswhy")}<span class="tk-draft" data-tkdrafts role="status">${tkDraftsHtml(doc)}</span></div>
      <ol class="tk-rows">${sc.map(row).join("")}</ol>
      ${!range || parts < range[1] ? `<button type="button" class="tk-add" data-tkadd="1" data-kind="do">${ico("plus", "sm")}${esc(tr("tk.addpic"))}</button>` : ""}
      <div class="tk-sound"><label><span class="meta">${esc(tr("pf_a.music"))}</span><select data-exsound="music">${opt("auto", tr("tk.auto"), m === "auto")}${opt("off", tr("pf_a.m.off"), m === "off")}${tracks.map((t) => opt(`lib:${t.id}`, t.title, m.id === t.id)).join("")}</select></label>
        <label><span class="meta">${esc(tr("tk.sounds"))}</span><select data-exsound="effects">${opt("full", tr("tk.on"), doc.effects !== "off")}${opt("off", tr("pf_a.fx.off"), doc.effects === "off")}</select></label></div>
      <div class="ff-caps"><label class="exfield" for="tk-title"><span>${esc(tr("ff.title"))}</span><input id="tk-title" data-exf="title" maxlength="100" value="${esc(doc.title || "")}" autocomplete="off"></label>
        ${area("yt", tr("ff.yt"), 2, 4000)}${area("ig", tr("ff.ig"), 2, 2000)}</div></div></div>`;
}
document.addEventListener("input", (e) => {
  if (page !== "explainer" || !exDoc()?.trick) return;
  const near = e.target.closest?.("[data-tknear]");
  if (near) { const d = exClone(exDoc()), s = d.scenes[+near.dataset.tknear], c = Array.isArray(s.crop) ? s.crop : [0.5, 0.5, 1]; s.crop = [c[0], c[1], Math.round((1.3 - near.value) * 100) / 100]; exCommit(d, false); }
  const words = /^scenes\.(\d+)\.(ja|note)$/.exec(e.target.dataset?.exf || "");
  if (words) { const d = exDoc(), s = d.scenes[+words[1]]; if (s.draft && words[2] === "ja") { const n = exClone(d); delete n.scenes[+words[1]].draft; exCommit(n, false); e.target.closest("li")?.classList.remove("draft"); const say = document.querySelector("#home [data-tkdrafts]"); if (say) say.innerHTML = tkDraftsHtml(n); } if (e.target.matches("textarea")) e.target.rows = Math.max(1, e.target.value.split("\n").length); }
  tkSoon(exDoc());
});
/* The row being worked on opens its picture frame. A press opens it when it ends: opened when it began, the rows below moved
   away from under the pointer and the press was lost. */
document.addEventListener("pointerdown", (e) => { TK.down = !!e.target.closest?.("[data-tkrow]"); });
document.addEventListener("focusin", (e) => { if (!TK.down) tkRow(e.target.closest?.("[data-tkrow]")); });
document.addEventListener("pointerup", (e) => { if (!TK.down) return; const li = e.target.closest?.("[data-tkrow]"); setTimeout(() => { TK.down = false; if (li?.isConnected && li.contains(document.activeElement)) tkRow(li); }); });
document.addEventListener("pointercancel", () => { TK.down = false; });
function tkRow(li) {
  if (!li || !exDoc()?.trick) return;
  const i = +li.dataset.tkrow, doc = exDoc(); if (EXE.scene === i) return;
  EXE.scene = i; document.querySelectorAll("#home [data-tkrow]").forEach((x) => x.classList.toggle("on", x === li));
  // the rough goes to the part whose words are being written
  const before = doc.scenes.slice(0, i).filter((s) => s.kind === "part").length, s = doc.scenes[i], p = TK.props, t = s.kind === "open" ? 0 : s.kind === "close" ? p?.close?.from : p?.parts[before]?.from;
  if (TK.play && t != null) TK.play.seek(t + 0.05);
}
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-tkagain],[data-tkask],[data-tkmid],[data-tkturn],[data-tkuse],[data-tkplay],[data-tkgo],[data-tklook],[data-tkway],[data-tksec],[data-tkup],[data-tkdrop],[data-tkadd]");
  if (!t || page !== "explainer") return;
  const d = t.dataset;
  if (d.tkask) { as.job = "pictures"; return; }  // the link opens the assistant with this job chosen
  if (d.tkagain) { TK.err = ""; tkLoad(); renderHome(true); return; }
  if (d.tkturn) { tkLoad(TK.turn + 1); renderHome(true); return; }
  if (d.tkuse != null) {
    const g = TK.got?.ideas[+d.tkuse]; if (!g) return;
    TK.players.forEach((p) => p.stop()); TK.players = [];
    EX.start = false; EX.res = null; EXE.tab = "board"; EXE.view = "live"; EXE.scene = 0; EXE.pick = null; TK.film = ""; TK.paused = false;
    exCommit({ ...exClone(g.script), slug: exFree(g.script.slug) }); return;
  }
  if (d.tkplay) { TK.paused = !TK.paused; TK.play?.run(!TK.paused); t.innerHTML = ico(TK.paused ? "play" : "pause", "sm"); t.title = tr(TK.paused ? "tk.play" : "tk.pause"); t.setAttribute("aria-label", t.title); return; }
  if (d.tkgo) { TK.play?.seek(+d.tkgo + 0.02); return; }
  const doc = exClone(exDoc() || {}), sc = doc.scenes; if (!doc.trick || !sc) return;
  if (d.tkmid) {
    const box = t.getBoundingClientRect(), s = sc[+d.tkmid], share = (a, b) => Math.round(Math.max(0, Math.min(1, a / b)) * 100) / 100;
    if (!box.width || !e.clientX) return;  // pressed with the keyboard: the slider does that work
    s.crop = [share(e.clientX - box.left, box.width), share(e.clientY - box.top, box.height), Array.isArray(s.crop) ? s.crop[2] : 0.7];
  } else if (d.tklook) doc.look = +d.tklook;
  else if (d.tkway) doc.way = d.tkway;
  else if (d.tksec) { const s = sc[+d.tksec]; s.sec = Math.round(Math.max(1.2, Math.min(8, (Number(s.sec) || 2.4) + Number(d.d))) * 10) / 10; }
  else if (d.tkup) { const i = +d.tkup; [sc[i - 1], sc[i]] = [sc[i], sc[i - 1]]; EXE.scene = i - 1; EXE.pick = null; }  // an open picture list names its row by number
  else if (d.tkdrop) {
    const i = +d.tkdrop, drop = () => { const n = exClone(exDoc()); n.scenes.splice(i, 1); EXE.scene = 0; EXE.pick = null; exCommit(n); };
    if (String(sc[i]?.ja || "").trim() && !sc[i].draft) askDrop(tr("tk.dropask"), tr("tk.drop")).then((ok) => { if (ok) drop(); }); else drop();
    return;
  }
  else if (d.tkadd) { const last = sc.map((s) => s.kind).lastIndexOf("part") + 1; sc.splice(last, 0, { kind: "part", sec: sc.find((s) => s.kind === "part")?.sec || 2.4, ja: "" }); EXE.scene = last; EXE.pick = { path: `scenes.${last}.src`, q: "", kind: "", items: null }; exCommit(doc); exPickSearch(); return; }
  exCommit(doc);
});

Object.assign(I18N.en, {
  "tk.lead": "Point at one to play it.", "tk.why": "People stay for a picture they have not seen before, more than for a headline. Each idea is a small stage: your pictures come out of it one by one, on the beat of the music. Ideas people have seen lately come last.",
  "tk.looking": "Looking through your pictures", "tk.wait": "Ten to twenty seconds the first time.", "tk.none": "No idea fits your pictures yet", "tk.nonewhy": "It takes three pictures or more: the same thing several times, odd small things, round things from above, or one clear thing in each picture.", "tk.add": "Add pictures", "tk.other": "Other pictures", "tk.ask": "Let the assistant write it", "tk.use": "Use this idea",
  "tk.rough": "The film as a rough", "tk.roughnote": "A rough with stills. The finished film has moving clips and sound.", "tk.roughcut": "A rough without sound. Clips give one still here.", "tk.nodraw": "The rough could not load. Reload the page.", "tk.play": "Play", "tk.pause": "Stop", "tk.go": "Go to {t}", "tk.colour": "Colours", "tk.colourn": "Colours {n}", "tk.way.in": "Go in", "tk.way.out": "Pull back",
  "tk.words": "Pictures and words", "tk.wordswhy": "The words that are here only name what is in the picture. Write your own: short, dry, and one thing nobody expects. That is where people smile.", "tk.pic": "Choose another picture", "tk.picn": "Picture {n}: choose another", "tk.wn": "Words of picture {n}", "tk.wph": "A few words", "tk.open": "First words", "tk.close": "Last words", "tk.small": "Small line",
  "tk.drafts": "{n} still to write in your own words", "tk.up": "Move up", "tk.drop": "Take out", "tk.dropask": "Take this one out? Your words for it go too.", "tk.near": "Closer", "tk.nearhow": "Press the picture to choose the middle", "tk.addpic": "Add a picture", "tk.auto": "One that fits the beat", "tk.sounds": "Sounds", "tk.on": "On",
});
Object.assign(I18N.ja, {
  "tk.lead": "カーソルを合わせると再生します。", "tk.why": "人は、見出しよりも見たことのない絵で手を止めます。どのアイデアも小さな舞台です。写真が音楽に合わせて1つずつ出てきます。最近使ったアイデアは後ろに並びます。",
  "tk.looking": "写真を見ています", "tk.wait": "初回は10秒から20秒ほどかかります。", "tk.none": "今の写真に合うアイデアがまだありません", "tk.nonewhy": "3枚以上必要です。同じものを何枚か、変わった小さなもの、上から見た丸いもの、1枚に1つはっきり写ったものがあると作れます。", "tk.add": "写真を追加", "tk.other": "別の写真で", "tk.ask": "アシスタントに任せる", "tk.use": "このアイデアを使う",
  "tk.rough": "動画の下書き", "tk.roughnote": "静止画の下書きです。完成した動画では映像が動き、音楽と効果音が入ります。", "tk.roughcut": "音なしの下書きです。動画の素材は1枚の静止画になります。", "tk.nodraw": "下書きを読み込めませんでした。ページを開き直してください。", "tk.play": "再生", "tk.pause": "止める", "tk.go": "{t}へ", "tk.colour": "色", "tk.colourn": "色 {n}", "tk.way.in": "中へ入る", "tk.way.out": "外へ引く",
  "tk.words": "写真と言葉", "tk.wordswhy": "今の言葉は、写っているものの名前だけです。自分の言葉に変えてください。短く、まじめな顔で、1つだけ意外なことを。そこで人は笑います。", "tk.pic": "別の写真を選ぶ", "tk.picn": "{n}枚目：別の写真を選ぶ", "tk.wn": "{n}枚目の言葉", "tk.wph": "短い言葉", "tk.open": "最初の言葉", "tk.close": "最後の言葉", "tk.small": "小さい文字",
  "tk.drafts": "自分の言葉に変えるところ：あと{n}か所", "tk.up": "上へ", "tk.drop": "外す", "tk.dropask": "ここを外しますか？書いた言葉も消えます。", "tk.near": "近づける", "tk.nearhow": "写真を押すと中心を選べます", "tk.addpic": "写真を足す", "tk.auto": "テンポに合う曲", "tk.sounds": "効果音", "tk.on": "入れる",
});
