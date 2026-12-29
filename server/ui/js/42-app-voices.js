/* ---------- Compare the voices, and press the one you like (22 Dec 2026) ----------
   One window for every voice there is: the free ones on this computer, the ones that can be fetched, the computer's own and
   those of an AI service. Each reads a line of this very video, so the choice is made by ear, not by name. Nothing about
   the voices is written here: the list comes with the app (kit.filmChoices). While the window is open the free voices
   are read one after another in the background, so most of them play at once. A voice that costs is never read by itself. */
Object.assign(I18N.en, {
  "pv_v.title": "Compare voices", "pv_v.open": "Compare voices", "pv_v.close": "Close", "pv_v.line": "Line {n} of {m}", "pv_v.prev": "The line before", "pv_v.next": "The next line",
  "pv_v.f": "Woman {n}", "pv_v.m": "Man {n}", "pv_v.play": "Hear {n}", "pv_v.use": "Use {n}", "pv_v.free": "Free", "pv_v.here": "This computer", "pv_v.old": "All languages", "pv_v.cost": "about ${p} for this video", "pv_v.get": "Get ({s})", "pv_v.getting": "{p}%",
  "pv_v.pay": "Hear them (up to ${p} a line)", "pv_v.key": "Add the {n} key", "pv_v.all": "{n} more", "pv_v.like": "Start every new video with this voice", "pv_v.liked": "New videos start with this voice.", "pv_v.unliked": "New videos start with the first voice again.", "pv_v.terms": "Own licence", "pv_v.done": "Done", "pv_v.mushi": "Compare in Mushi", "pv_v.mushiGo": "Sending the voices…", "pv_v.mushiOk": "{n} voices are in Mushi. The one picked there reads the next video.", "pv_v.mushiPick": "Picked in Mushi: {n}", "pv_v.wake": "The first one can take up to a minute.",
  "pv_v.payWhy": "Read by {n} through {t}, with your own key. The words of the video are sent there. Each new line is paid once, inside your spending limits.",
});
Object.assign(I18N.ja, {
  "pv_v.title": "声を聞きくらべる", "pv_v.open": "声を聞きくらべる", "pv_v.close": "閉じる", "pv_v.line": "{m}行中{n}行目", "pv_v.prev": "前の行", "pv_v.next": "次の行",
  "pv_v.f": "女性{n}", "pv_v.m": "男性{n}", "pv_v.play": "{n}を聞く", "pv_v.use": "{n}を使う", "pv_v.free": "無料", "pv_v.here": "このパソコンの声", "pv_v.old": "多言語", "pv_v.cost": "この動画で約${p}", "pv_v.get": "追加（{s}）", "pv_v.getting": "{p}%",
  "pv_v.pay": "聞いてみる（1行 最大${p}）", "pv_v.key": "{n}のキーを追加", "pv_v.all": "あと{n}人", "pv_v.like": "新しい動画はいつもこの声で始める", "pv_v.liked": "新しい動画はこの声で始まります。", "pv_v.unliked": "新しい動画は最初の声に戻ります。", "pv_v.terms": "独自ライセンス", "pv_v.mushi": "Mushiで聞きくらべる", "pv_v.mushiGo": "声を送信中…", "pv_v.mushiOk": "{n}人の声をMushiに送りました。Mushiで選んだ声が、次の動画を読みます。", "pv_v.mushiPick": "Mushiで選ばれた声：{n}", "pv_v.done": "完了", "pv_v.wake": "最初の声だけ1分ほどかかることがあります。",
  "pv_v.payWhy": "{t}を通して{n}が読みます。自分のキーを使い、動画の言葉はそこへ送られます。料金は新しい行ごとに一度だけで、設定した上限の中に収まります。",
});
const VC = { at: 0, of: "", sounds: new Map(), bars: new Map(), making: new Set(), wait: new Map(), bad: new Set(), paid: new Set(), all: new Set(), run: 0, now: "" };
const vcBox = () => document.getElementById("vcBox");
const vcLang = () => (PV.kit?.filmChoices?.lang === "ja" ? "ja" : "en");
const vcLines = () => (PV.plan?.voiceLines || []).map((x) => x.line);
const vcLine = () => vcLines()[VC.at] || "";
/** One sound: who, which line, and how it is said now (a corrected name or another speed is another sound). */
const vcKey = (id, line = vcLine()) => { const v = pfNow().voice; return `${PV.kit?.name}|${id}|${line}|${v.speed || 1}|${JSON.stringify(v.say || {})}`; };
const vcAll = () => PV.kit?.filmChoices?.voices || [];
/** The voice that will read this video: the one chosen for it, else the project's own, else the first free one. A project's
    own that costs starts only a video whose voice is being switched on now (studio.product does the same). */
const vcWho = () => {
  const c = PV.kit?.filmChoices || {}, id = pfNow().voice.id, own = vcAll().find((v) => v.id === c.liked), fresh = !id && PV.kit?.filmSettings?.sound?.voice?.kind !== "computer";
  return vcAll().find((v) => v.id === id) || (own && (!own.paid || fresh) ? own : null) || vcAll().find((v) => !v.paid);
};
/** A voice's name as a person reads it: its own, or what it is and its number. */
const vcName = (v) => (v.engine === "aivis" || v.paid || !v.natural ? v.name.replace(/^Microsoft | Desktop$/g, "") : tr(`pv_v.${v.gender === "Male" ? "m" : "f"}`, { n: v.engine ? v.n : v.natural.slice(1) }));
/** The same where voices of several makers stand in one list: "Woman 1" was there twice. */
const vcFull = (v) => (v.engine === "aivis" || v.paid || !v.natural ? vcName(v) : `${vcName(v)} · ${v.engine ? v.engine[0].toUpperCase() + v.engine.slice(1) : "Supertonic"}`);
const vcSize = (mb) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${mb} MB`);
const vcMoney = (n) => (n < 0.01 ? "0.01" : n.toFixed(2));
/** [{id, name, voices, engine?, paid?}]: what is here first, then what can be fetched, then what costs. */
function vcGroups() {
  const c = PV.kit?.filmChoices || {}, all = vcAll(), of = (id) => all.filter((v) => v.engine === id);
  const mine = (c.engines || []).filter((e) => e.lang === c.lang).map((e) => ({ id: e.id, name: e.name, engine: e, voices: of(e.id) }));
  const nat = c.natural ? [{ id: "", name: c.natural.name || "Supertonic 3", sub: tr("pv_v.old"), engine: c.natural, voices: all.filter((v) => v.natural && !v.engine) }] : [];
  const own = all.filter((v) => !v.natural);
  const free = [...mine, ...nat, ...(own.length ? [{ id: "computer", name: tr("pv_v.here"), voices: own }] : [])];
  return [...free.filter((g) => g.voices.length), ...free.filter((g) => !g.voices.length), ...(c.paid || []).map((s) => ({ id: s.id, name: s.name, paid: s, voices: of(s.id) }))];
}
function vcCard(v, on) {
  const id = vcKey(v.id), busy = VC.making.has(id) && VC.now === id, n = vcName(v), playing = VC.now === id && PV.hear && !PV.hear.paused;
  return `<div class="vc-card ${on ? "on" : ""} ${VC.sounds.has(id) ? "ready" : ""} ${VC.bad.has(id) ? "bad" : ""}"><button type="button" class="vc-play" data-vchear="${esc(v.id)}" aria-label="${esc(tr("pv_v.play", { n }))}">${busy ? '<span class="spin"></span>' : ico(VC.bad.has(id) ? "alert" : playing ? "pause" : "play", "sm")}</button>
    <label class="vc-pick"><input type="radio" name="vcPick" value="${esc(v.id)}" ${on ? "checked" : ""} aria-label="${esc(tr("pv_v.use", { n }))}"><b>${esc(n)}</b>${v.terms ? `<small>${esc(tr("pv_v.terms"))}</small>` : `<i class="vc-wave" aria-hidden="true">${(VC.bars.get(id) || Array(22).fill(0)).map((h) => `<u style="height:${8 + Math.round(h * 92)}%"></u>`).join("")}</i>`}<i class="vc-dot" aria-hidden="true">${ico("check", "sm")}</i></label></div>`;
}
function vcPaint() {
  const box = vcBox();
  if (!box?.open || !PV.kit) return;
  const lines = vcLines(), who = vcWho(), c = PV.kit.filmChoices || {}, letters = lines.join("").length, had = document.activeElement, back = had?.closest?.("#vcBox") && (had.dataset.vchear ? `[data-vchear="${CSS.escape(had.dataset.vchear)}"]` : had.name === "vcPick" ? `[name=vcPick][value="${CSS.escape(had.value)}"]` : had.id ? `#${had.id}` : "");
  const head = (g) => {
    const p = g.paid, e = g.engine;
    const tag = p ? `<span class="vc-tag pay">${esc(tr("pv_v.cost", { p: vcMoney((letters / 1000) * p.usd) }))}</span>${why("pv_v.payWhy", { n: p.name, t: p.through })}` : `<span class="vc-tag">${esc(g.sub || tr("pv_v.free"))}</span>${e ? pfWhy(e) : why("pf_a.v.robot")}`;
    const act = p && !p.key ? `<a class="btn small" data-kind="open" href="#/keys/keys" data-vcclose="1" data-aipkey="${esc(p.id.split(":")[1])}">${ico("gear", "sm")}<span>${esc(tr("pv_v.key", { n: p.through }))}</span></a>` : p && !VC.paid.has(g.id) ? `<button type="button" class="small" data-kind="ai" data-vcpay="${esc(g.id)}">${ico("volume", "sm")}<span>${esc(tr("pv_v.pay", { p: vcMoney((Math.max(0, ...lines.map((x) => x.length)) / 1000) * p.usd + 0.004) }))}</span></button>`
      : e && !e.installed ? `<button type="button" class="small" data-kind="bring" data-vcget="${esc(g.id)}" ${PV.getting != null ? "disabled" : ""}>${ico("download", "sm")}<span ${PV.gettingOf === g.id ? 'id="vcGot"' : ""}>${esc(PV.gettingOf === g.id && PV.getting != null ? tr("pv_v.getting", { p: PV.getting }) : tr("pv_v.get", { s: vcSize(e.megabytes) }))}</span></button>` : "";
    return `<div class="vc-head"><b>${esc(g.name)}</b>${tag}${act}</div>`;
  };
  const cards = (g) => {
    if (!g.voices.length || (g.paid && !VC.paid.has(g.id) && who?.engine !== g.id)) return "";
    const few = g.voices.length > 12 && !VC.all.has(g.id) ? g.voices.filter((v, i) => i < 6 || v === who) : g.voices;
    return `<div class="vc-cards">${few.map((v) => vcCard(v, v === who)).join("")}${few.length < g.voices.length ? `<button type="button" class="vc-more" data-kind="open" data-vcall="${esc(g.id)}">${ico("plus", "sm")}<span>${esc(tr("pv_v.all", { n: g.voices.length - few.length }))}</span></button>` : ""}</div>`;
  };
  const top = box.querySelector(".vc-list")?.scrollTop || 0;
  box.innerHTML = `<h3 id="vcTitle">${ico("mic")}<span>${esc(tr("pv_v.title"))}</span><button type="button" class="icon" data-kind="quiet" data-vcclose="1" aria-label="${esc(tr("pv_v.close"))}">${ico("x", "sm")}</button></h3>
    ${lines.length ? `<div class="vc-line"><button type="button" class="icon" data-kind="quiet" id="vcPrev" ${VC.at ? "" : "disabled"} aria-label="${esc(tr("pv_v.prev"))}">${ico("left", "sm")}</button><p lang="${vcLang()}">${esc(vcLine())}</p><button type="button" class="icon" data-kind="quiet" id="vcNext" ${VC.at < lines.length - 1 ? "" : "disabled"} aria-label="${esc(tr("pv_v.next"))}">${ico("right", "sm")}</button><small>${esc(tr("pv_v.line", { n: VC.at + 1, m: lines.length }))}</small></div>` : ""}
    <div class="vc-list">${vcGroups().map((g) => `<section>${head(g)}${cards(g)}</section>`).join("")}</div>
    <div class="vc-foot">${PV.kit.mushi && lines.length ? `<button type="button" class="small" data-kind="send" id="vcMushi" ${VC.sending ? "disabled" : ""}>${VC.sending ? '<span class="spin"></span>' : ico("send", "sm")}<span>${esc(tr(VC.sending ? "pv_v.mushiGo" : "pv_v.mushi"))}</span></button>` : ""}<label><input type="checkbox" id="vcLike" ${who && c.liked === who.id ? "checked" : ""} ${who ? "" : "disabled"}> ${esc(tr("pv_v.like"))}</label><button type="button" class="primary" data-kind="do" data-vcclose="1">${ico("check", "sm")}<span>${esc(tr("pv_v.done"))}</span></button></div>`;
  box.querySelector(".vc-list").scrollTop = top;
  if (back) box.querySelector(back)?.focus();
}
/** One line in one voice as a sound to play; made once, then kept while the page is open. */
function vcSound(v, line) {
  const key = vcKey(v.id, line);
  if (VC.sounds.has(key)) return Promise.resolve(VC.sounds.get(key));
  if (!VC.wait.has(key)) VC.wait.set(key, vcMake(v, line, key).finally(() => VC.wait.delete(key)));  // pressed twice: read once
  return VC.wait.get(key);
}
async function vcMake(v, line, key) {
  const { say, speed } = pfNow().voice;
  VC.making.add(key);
  try {
    const r = await fetch("/api/voice/sample", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: v.id, lang: vcLang(), line, app: PV.kit.name, say: say || {}, speed: speed || 1, paid: !!v.paid }) });
    if (!r.ok) { const said = (await r.json().catch(() => ({}))).error; throw new Error(said ? plainError(said, r.status) : tr("pf_a.nat.mute")); }
    const wav = await r.blob();
    VC.sounds.set(key, URL.createObjectURL(wav));
    VC.bars.set(key, vcBars(await wav.arrayBuffer()));
    VC.bad.delete(key);
    return VC.sounds.get(key);
  } catch (e) { VC.bad.add(key); throw e; } finally { VC.making.delete(key); }
}
/** The shape of what was said, in 22 bars: 16-bit mono after a 44-byte or longer head (the studio makes them so). */
function vcBars(buf) {
  const s = new Int16Array(buf.slice(Math.min(buf.byteLength & ~1, 78))), n = 22, step = Math.floor(s.length / n) || 1, out = [];
  for (let i = 0; i < n; i++) { let sum = 0, c = 0; for (let k = i * step; k < Math.min(s.length, (i + 1) * step); k += 16) { sum += s[k] * s[k]; c++; } out.push(Math.sqrt(sum / (c || 1))); }
  const top = Math.max(...out, 1);
  return out.map((x) => x / top);
}
/** Play a voice; pressing the one that plays stops it. Only the last one pressed is heard, however long another takes. */
async function vcHear(id) {
  const v = vcAll().find((x) => x.id === id), line = vcLine(), key = vcKey(id, line);
  if (!v) return;
  const stop = VC.now === key && PV.hear && !PV.hear.paused;
  PV.hear?.pause();
  VC.now = stop ? "" : key;
  if (stop) return vcShow();
  if (v.engine === "aivis" && !VC.woke && !VC.sounds.has(key)) toast(esc(tr("pv_v.wake")), 5000);
  const said = vcSound(v, line);
  vcShow();
  try {
    const url = await said;
    if (v.engine === "aivis") VC.woke = true;
    if (VC.now !== key) return;
    PV.hear = new Audio(url);
    PV.hear.addEventListener("ended", vcShow, { once: true });
    await PV.hear.play();
  } catch (e) { if (e.name !== "AbortError") toast(`${ico("alert", "sm")} ${esc(e.message || tr("pf_a.nat.mute"))}`, 8000); }
  vcShow();
}
const vcShow = () => { vcPaint(); pfPaint(); };
/** The free voices that are here, one after another, while the window is open and no video is being made. */
async function vcAhead() {
  const run = ++VC.run, line = vcLine();
  for (const v of [vcWho(), ...vcGroups().filter((g) => !g.paid).flatMap((g) => g.voices)].filter((x) => x && !x.paid)) {
    if (run !== VC.run || !vcBox()?.open || Object.values(PV.jobs || {}).some((j) => ["queued", "running"].includes(j?.status))) return;
    if (VC.sounds.has(vcKey(v.id, line)) || VC.making.has(vcKey(v.id, line))) continue;
    try { await vcSound(v, line); if (v.engine === "aivis") VC.woke = true; } catch { /* the card shows it */ }
    if (run === VC.run) vcPaint();
  }
}
function vcOpen() {
  let box = vcBox();
  if (!box) {
    box = Object.assign(document.createElement("dialog"), { id: "vcBox", className: "vc" });
    box.setAttribute("aria-labelledby", "vcTitle");
    document.body.append(box);
    box.addEventListener("close", () => { VC.run++; PV.hear?.pause(); VC.now = ""; pfPaint(); });
    box.addEventListener("click", vcClick);
    box.addEventListener("change", vcChange);
  }
  const lines = vcLines(), of = `${PV.kit.name}|${lines.join("|")}`;
  if (VC.of !== of) Object.assign(VC, { of, at: Math.max(0, lines.findIndex((x) => x === [...lines].sort((a, b) => b.length - a.length)[0])) });  // a long line tells more about a voice than a short one
  box.showModal(); vcPaint(); vcAhead();
}
function vcClick(e) {
  const hit = (k) => e.target.closest?.(`[data-${k}]`)?.dataset[k];
  if (e.target === vcBox() || hit("vcclose")) return vcBox().close();
  if (hit("vchear")) return vcHear(hit("vchear"));
  if (hit("vcget") != null) return pfGetVoices(hit("vcget"));
  if (hit("vcpay")) { VC.paid.add(hit("vcpay")); return vcPaint(); }
  if (e.target.closest?.("#vcMushi")) return vcMushi();
  if (hit("vcall")) { VC.all.add(hit("vcall")); return vcPaint(); }
  const step = e.target.closest?.("#vcPrev") ? -1 : e.target.closest?.("#vcNext") ? 1 : 0;
  if (step) { PV.hear?.pause(); VC.now = ""; VC.at += step; vcPaint(); vcAhead(); }
}
async function vcChange(e) {
  if (e.target.name === "vcPick") { pfSet({ voice: { id: e.target.value } }); vcPaint(); return; }
  if (e.target.id !== "vcLike") return;
  try {
    const { liked } = await post("/api/voice/like", { lang: vcLang(), id: e.target.checked ? vcWho()?.id || "" : "" });
    PV.kit.filmChoices.liked = liked[vcLang()] || "";
    toast(`${ico("check", "sm")} ${esc(tr(PV.kit.filmChoices.liked ? "pv_v.liked" : "pv_v.unliked"))}`, 4000);
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  vcPaint();
}
/** What a voice that costs asks for this video, beside its name. */
const vcPrice = (v) => { const p = v.paid && (PV.kit?.filmChoices?.paid || []).find((s) => s.id === v.engine); return p ? `<span class="vc-tag pay">${esc(tr("pv_v.cost", { p: vcMoney((vcLines().join("").length / 1000) * p.usd) }))}</span>` : ""; };
/** The row beside the video: the voice that reads it, to hear, and the door to all the others. */
function vcRow() {
  const v = vcWho();
  const key = v && vcKey(v.id), busy = key && VC.making.has(key) && VC.now === key;
  return `<div class="pf-more line vc-now">${v ? `<button type="button" class="icon" data-pfhear="${esc(v.id)}" title="${esc(tr("pf_a.nat.hear"))}" aria-label="${esc(tr("pv_v.play", { n: vcName(v) }))}">${busy ? '<span class="spin"></span>' : ico(VC.now === key && PV.hear && !PV.hear.paused ? "pause" : "play", "sm")}</button><b>${esc(vcName(v))}</b>${vcPrice(v)}` : `<p class="warnline">${ico("alert", "sm")} ${esc(tr("pf_a.v.missing"))}</p>`}<button type="button" class="small" id="vcOpen" data-kind="open">${ico("mic", "sm")}<span>${esc(tr("pv_v.open"))}</span></button></div>`;
}
/** This video's voices go to the app's Mushi project, for the team to hear and pick one. */
async function vcMushi() {
  if (VC.sending) return;
  const kit = PV.kit;
  VC.sending = true; VC.run++; vcPaint();
  try {
    const r = await post("/api/product/mushi", { name: kit.name, do: "voices", preset: pvKey() });
    if (PV.kit?.name === kit.name) PV.kit.mushi = { ...PV.kit.mushi, voices: { ...(PV.kit.mushi?.voices || {}), [r.ref]: [] } };
    toast(`${ico("check", "sm")} ${esc(tr("pv_v.mushiOk", { n: r.voices }))}`, 7000);
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  VC.sending = false; vcPaint();
}
/** The voice someone picked in Mushi, when this page is opened or looked at again. Mushi being away says nothing. */
async function vcPicked() {
  const name = PV.kit?.name;
  if (page !== "product" || document.hidden || !PV.kit?.mushi?.voices || VC.asking) return;
  VC.asking = true;
  try {
    const { picked } = await post("/api/product/mushi", { name, do: "picks" });
    if (picked && PV.kit?.name === name) {
      const kit = await api(`/api/product/kit?name=${encodeURIComponent(name)}`);
      if (PV.kit?.name === name) { PV.kit = { ...PV.kit, ...kit }; vcShow(); }
      const v = vcAll().find((x) => x.id === picked.id);
      toast(`${ico("check", "sm")} ${esc(tr("pv_v.mushiPick", { n: v ? vcName(v) : picked.name }))}`, 7000);
    }
  } catch { /* asked again the next time */ }
  VC.asking = false;
}
document.addEventListener("visibilitychange", vcPicked);
document.addEventListener("click", (e) => { if (page === "product" && PV.kit && e.target.closest?.("#vcOpen")) vcOpen(); });
