/* ---------- An app film's sound, length, takes and earlier videos (22 Dec 2026) ----------
   Every app gets its own look, music and effects by itself (py/studio/film.py), so nothing here has to be touched. What a
   person may want to change sits beside the picture in four rows: voice, music, effects, length. A change waits in
   PV.film until the video is made; "Try another style" asks for a new idea in one press, and the video before it stays
   under the picture to compare. The App Store formats keep their plain screens, so they show none of this. */
Object.assign(I18N.en, {
  "pf_a.voice": "Voice", "pf_a.v.off": "None", "pf_a.v.computer": "Computer", "pf_a.v.own": "Me", "pf_a.who": "Which voice", "pf_a.nat.f": "Natural, woman {n}", "pf_a.nat.m": "Natural, man {n}", "pf_a.nat.get": "Get natural voices ({mb} MB)", "pf_a.nat.getting": "Downloading… {p}%", "pf_a.nat.ready": "The natural voices are ready.", "pf_a.nat.failed": "The voices could not be downloaded. Try again.",
  "pf_a.nat.why": "Free. They run on this computer, and nothing you type is sent. From Hugging Face (Supertonic 3, OpenRAIL-M licence). Their licence asks you to say the voice is made by a computer.", "pf_a.nat.hear": "Listen", "pf_a.nat.mute": "This voice could not be played. Try another one.", "pf_a.nat.say": "When you post it, say the voice is made by a computer.",
  "pf_a.v.robot": "Free, made on this computer. Your own voice sounds more natural.", "pf_a.v.missing": "This computer has no voice for this language. Use your own voice, or add one in the computer's speech settings.",
  "pf_a.music": "Music", "pf_a.m.auto": "Auto", "pf_a.m.off": "None", "pf_a.m.lib": "My music",
  "pf_a.s.sunday": "Warm", "pf_a.s.parade": "Playful", "pf_a.s.neon": "Night", "pf_a.s.sprint": "Fast", "pf_a.s.glass": "Calm", "pf_a.s.desk": "Focused",
  "pf_a.fx": "Effects", "pf_a.fx.full": "On", "pf_a.fx.soft": "Soft", "pf_a.fx.off": "Off", "pf_a.len": "Length", "pf_a.len.short": "15 s", "pf_a.len.full": "30 s",
  "pf_a.next": "New style", "pf_a.nexttip": "A new look, new cuts and new music. This video stays below, to compare.", "pf_a.changed": "You changed the settings. Make the video again to use them.",
  "pf_a.lines": "Read each line out loud", "pf_a.linesub": "{n} of {m} recorded. Shots without a recording have no voice.", "pf_a.rec": "Record", "pf_a.stop": "Stop ({s} s)", "pf_a.again": "Record again", "pf_a.play": "Play", "pf_a.saving": "Saving…",
  "pf_a.mic.no": "The browser did not allow the microphone. Allow it beside the address, then press Record again.", "pf_a.mic.none": "No microphone was found. Plug one in, then press Record again.", "pf_a.mic.old": "This browser cannot record. Open the studio in Chrome or Edge.",
  "pf_a.board": "What it will show", "pf_a.boardsub": "The finished film moves, cuts on the beat and has sound.", "pf_a.before": "Earlier videos", "pf_a.beforeat": "Earlier video, {d}", "pf_a.newest": "Back to the newest", "pf_a.save": "Download", "pf_a.del": "Delete this one", "pf_a.gone": "Deleted.",
  "pf_a.read": "The words were read from your pictures. Change a line, or leave it empty to keep it.", "pf_a.sec": "{n} s",
});
Object.assign(I18N.ja, {
  "pf_a.voice": "ナレーション", "pf_a.v.off": "なし", "pf_a.v.computer": "パソコン", "pf_a.v.own": "自分", "pf_a.who": "声の種類", "pf_a.nat.f": "自然な声・女性{n}", "pf_a.nat.m": "自然な声・男性{n}", "pf_a.nat.get": "自然な声を追加（{mb}MB）", "pf_a.nat.getting": "ダウンロード中… {p}%", "pf_a.nat.ready": "自然な声が使えるようになりました。", "pf_a.nat.failed": "声をダウンロードできませんでした。もう一度お試しください。",
  "pf_a.nat.why": "無料です。このパソコンの中で動き、入力した言葉は外に送りません。入手元はHugging Face（Supertonic 3、OpenRAIL-Mライセンス）。このライセンスでは、AIの声だと伝えることが条件です。", "pf_a.nat.hear": "聞いてみる", "pf_a.nat.mute": "この声は再生できませんでした。ほかの声をお試しください。", "pf_a.nat.say": "投稿するときは、AIの声だと伝えてください。",
  "pf_a.v.robot": "無料で、このパソコンの中で作ります。自分の声のほうが自然です。", "pf_a.v.missing": "このパソコンには、この言語の声がありません。自分の声で録音するか、パソコンの音声設定で追加してください。",
  "pf_a.music": "音楽", "pf_a.m.auto": "おまかせ", "pf_a.m.off": "なし", "pf_a.m.lib": "自分の音楽",
  "pf_a.s.sunday": "あたたか", "pf_a.s.parade": "にぎやか", "pf_a.s.neon": "夜", "pf_a.s.sprint": "速い", "pf_a.s.glass": "静か", "pf_a.s.desk": "集中",
  "pf_a.fx": "効果音", "pf_a.fx.full": "あり", "pf_a.fx.soft": "控えめ", "pf_a.fx.off": "なし", "pf_a.len": "長さ", "pf_a.len.short": "15秒", "pf_a.len.full": "30秒",
  "pf_a.next": "別のスタイル", "pf_a.nexttip": "見た目もつなぎ方も音楽も新しくします。今の動画は下に残るので、見比べられます。", "pf_a.changed": "設定を変えました。もう一度作ると反映されます。",
  "pf_a.lines": "一行ずつ声に出して読む", "pf_a.linesub": "{m}行のうち{n}行を録音済み。録音のない場面は、声なしになります。", "pf_a.rec": "録音", "pf_a.stop": "停止（{s}秒）", "pf_a.again": "録り直す", "pf_a.play": "聞く", "pf_a.saving": "保存中…",
  "pf_a.mic.no": "ブラウザーでマイクが許可されていません。アドレス欄の横で許可してから、もう一度「録音」を押してください。", "pf_a.mic.none": "マイクが見つかりません。つないでから、もう一度「録音」を押してください。", "pf_a.mic.old": "このブラウザーでは録音できません。ChromeかEdgeでスタジオを開いてください。",
  "pf_a.board": "動画の流れ", "pf_a.boardsub": "完成した動画は、音楽に合わせて動きます。", "pf_a.before": "前に作った動画", "pf_a.beforeat": "前の動画（{d}）", "pf_a.newest": "最新の動画に戻る", "pf_a.save": "ダウンロード", "pf_a.del": "これを削除", "pf_a.gone": "削除しました。",
  "pf_a.read": "言葉は画像から読み取りました。変えたい行だけ書き直してください。空のままなら、そのまま使います。", "pf_a.sec": "{n}秒",
});
Object.assign(PV, { film: {}, filmOf: "", rec: null, old: null });
const pfHas = () => !!PV.kit && !!PV.preset && PV.view?.presets?.[PV.preset]?.frame !== "none";
const pfChanged = () => Object.keys(PV.film).length > 0;
/** The settings as they will be when the video is made: the app's own, with the changes on the page. */
function pfNow() {
  const s = PV.kit?.filmSettings || { length: "short", look: {}, sound: { music: "auto", effects: "full", voice: { kind: "off" } } }, f = PV.film;
  return { length: f.length || s.length, music: f.music || s.sound.music, song: f.look ? (f.look.song === "auto" ? "" : f.look.song) : s.look?.song || "", effects: f.effects || s.sound.effects, voice: { ...s.sound.voice, ...(f.voice || {}) } };
}
function pfSet(patch) {
  PV.film = { ...PV.film, ...patch, ...(patch.voice ? { voice: { ...(PV.film.voice || {}), ...patch.voice } } : {}) };
  pfPaint(); pvPaintAct();
  if (patch.length) pvPlan();
}
/** The render has them now: the page's copy of the app follows without a reload. */
function pfTaken() {
  const n = pfNow(), s = PV.kit.filmSettings;
  if (s) PV.kit.filmSettings = { ...s, length: n.length, look: { ...s.look, song: n.song || undefined }, sound: { ...s.sound, music: n.music, effects: n.effects, voice: n.voice } };
  PV.film = {}; PV.old = null;
}
/** One setting: its icon, and its choices as pictures with one word. pic: HTML before the word. */
const pfSeg = (name, icon, label, opts, cur, end = "") => `<div class="pf-row"><span title="${esc(label)}">${ico(icon)}</span><div class="pf-seg" role="radiogroup" aria-label="${esc(label)}">${opts.map(([v, t, pic]) =>
  `<label><input type="radio" id="pf-${name}-${esc(v)}" name="pf-${name}" value="${esc(v)}" data-pfseg="${name}" ${v === cur ? "checked" : ""}><span>${pic || ""}${esc(t)}</span></label>`).join("")}${end}</div></div>`;
/** A mood as a small sound picture. It comes from the song's own name, so a new song needs no drawing. */
const pfWave = (id) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; const hue = h % 360; return `<i class="pf-wave" aria-hidden="true" style="color:hsl(${hue} 62% 48%)">${[0, 1, 2, 3, 4].map((i) => `<u style="height:${28 + ((h >> (i * 4)) % 15) * 5}%"></u>`).join("")}</i>`; };
/** A voice's name as a person reads it: the natural ones by what they are, the computer's own by the name it has there. */
const pfVoice = (v) => (v.natural ? tr(`pf_a.nat.${v.gender === "Male" ? "m" : "f"}`, { n: v.natural.slice(1) }) : v.name);
/** The button that fetches the natural voices, while they are not here. nat: filmChoices.natural. */
const pfGet = (nat) => (nat && !nat.installed ? `<button type="button" id="pfGet" data-pfget="1" data-kind="bring" ${PV.getting != null ? "disabled" : ""}>${ico("download", "sm")}<span>${esc(PV.getting != null ? tr("pf_a.nat.getting", { p: PV.getting }) : tr("pf_a.nat.get", { mb: nat.megabytes }))}</span></button>${why("pf_a.nat.why")}` : "");
/** One line in the chosen voice. The first time it is made, which takes a moment: the button says so. */
async function pfHear(b) {
  PV.hear?.pause();
  b.disabled = true; b.innerHTML = '<span class="spin"></span>';
  try {  // fetched whole: the page's own video players can hold every connection a player would wait for
    const r = await fetch(`/api/voice/sample?${new URLSearchParams({ id: b.dataset.pfhear, lang: PV.kit.filmChoices?.lang === "ja" ? "ja" : "en" })}`, { priority: "high" });
    if (!r.ok) throw new Error(String(r.status));
    const url = URL.createObjectURL(await r.blob());
    PV.hear = new Audio(url);
    PV.hear.addEventListener("ended", () => URL.revokeObjectURL(url), { once: true });
    await PV.hear.play();
  } catch (e) { if (e.name !== "AbortError") toast(`${ico("alert", "sm")} ${esc(tr("pf_a.nat.mute"))}`, 6000); }
  b.disabled = false; b.innerHTML = ico("volume", "sm");
}
async function pfGetVoices() {
  if (PV.getting != null) return;
  PV.getting = 0; pfPaint();
  try {
    const j = await post("/api/voice/install", {});
    const end = ["queued", "running"].includes(j.status) ? await new Promise((res) => jobWaiters.set("voice-install", res)) : j;
    if (end.status !== "done") throw new Error([tr("pf_a.nat.failed"), ...(document.documentElement.lang === "ja" ? [] : (end.lines || []).slice(-1))].join(" "));
    toast(`${ico("check", "sm")} ${esc(tr("pf_a.nat.ready"))}`, 5000);
    const film = PV.film, kit = await api(`/api/product/kit?name=${encodeURIComponent(PV.kit.name)}`);
    PV.kit.filmChoices = kit.filmChoices; PV.film = film;
  } catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 9000); }
  PV.getting = null; pfPaint();
}
/** The download's progress (00-core.js hands over the job's events). */
function pfVoiceJob(j) {
  if (!j.of || PV.getting == null) return;
  PV.getting = Math.min(99, Math.round((100 * j.done) / j.of));
  const t = document.querySelector("#pfGet span");
  if (t) t.textContent = tr("pf_a.nat.getting", { p: PV.getting });
}
function pfPaint() {
  const box = document.getElementById("pvFilm");
  if (!box) return;
  if (!pfHas()) { box.innerHTML = ""; return; }
  if (PV.filmOf !== PV.kit.name) Object.assign(PV, { film: {}, filmOf: PV.kit.name, old: null });
  if (!PV.asked && PV.kit.filmChoices?.natural?.installed === false) {  // the page was opened again during the download: go on showing it
    PV.asked = true;
    api("/api/job?slug=voice-install").then((j) => { if (["queued", "running"].includes(j?.status)) pfGetVoices(); }).catch(() => {});
  }
  const n = pfNow(), c = PV.kit.filmChoices || {}, voices = c.voices || [], lib = pvEncInfo().music || [], at = document.activeElement?.id;
  const opt = (v, t, on) => `<option value="${esc(v)}" ${on ? "selected" : ""}>${esc(t)}</option>`;
  const own = n.music === "auto";
  const music = pfSeg("music", "music", tr("pf_a.music"), [["auto", tr("pf_a.m.auto"), ico("sparkle", "sm")], ...(c.song || []).filter((s) => I18N.en[`pf_a.s.${s}`]).map((s) => [`song:${s}`, tr(`pf_a.s.${s}`), pfWave(s)]), ["off", tr("pf_a.m.off"), ico("mute", "sm")]],
    n.music === "off" ? "off" : !own ? "" : n.song ? `song:${n.song}` : "auto", lib.length ? `<select id="pfMusic" aria-label="${esc(tr("pf_a.m.lib"))}">${opt("", tr("pf_a.m.lib"), own || n.music === "off")}${lib.map((m) => opt(`lib:${m.id}`, m.title, n.music === m.id)).join("")}</select>` : "");
  const kind = n.voice.kind, who = voices.find((v) => v.id === n.voice.id) || voices[0];
  const more = kind === "computer" ? (voices.length ? `<div class="pf-more line">${voices.length > 1 ? `<select id="pfWho" aria-label="${esc(tr("pf_a.who"))}">${voices.map((v) => opt(v.id, pfVoice(v), v === who)).join("")}</select>` : ""}<button type="button" class="icon" data-pfhear="${esc(who.id)}" title="${esc(tr("pf_a.nat.hear"))}" aria-label="${esc(tr("pf_a.nat.hear"))}">${ico("volume", "sm")}</button>${who.natural ? why("pf_a.nat.why") : why("pf_a.v.robot")}${pfGet(c.natural)}</div>`
    : `<div class="pf-more line">${c.natural && !c.natural.installed ? pfGet(c.natural) : `<p class="warnline">${ico("alert", "sm")} ${esc(tr("pf_a.v.missing"))}</p>`}</div>`) : kind === "own" ? pfLinesHtml() : "";
  box.innerHTML = `${pfSeg("voice", "mic", tr("pf_a.voice"), [["off", "mute"], ["computer", "robot"], ["own", "user"]].map(([v, i]) => [v, tr(`pf_a.v.${v}`), ico(i, "sm")]), kind)}${more}
    ${music}${pfSeg("effects", "volume", tr("pf_a.fx"), [["full", "volume"], ["soft", "low"], ["off", "mute"]].map(([v, i]) => [v, tr(`pf_a.fx.${v}`), ico(i, "sm")]), n.effects)}
    ${pfSeg("length", "clock", tr("pf_a.len"), [["short", 50], ["full", 100]].map(([v, w]) => [v, tr(`pf_a.len.${v}`), `<i class="pf-long" aria-hidden="true"><u style="width:${w}%"></u></i>`]), n.length)}`;
  if (at && box.querySelector(`#${CSS.escape(at)}`)) document.getElementById(at).focus();
}

/* ---------- the person's own voice, one line at a time ---------- */
function pfLinesHtml() {
  const lines = PV.plan?.voiceLines || [], got = lines.filter((x) => x.recorded).length, r = PV.rec;
  if (!lines.length) return `<div class="skel pf-more" role="status" aria-label="${esc(tr("pv.loading"))}"></div>`;
  return `<div class="pf-more pf-lines"><p><b>${esc(tr("pf_a.lines"))}</b> <span class="meta">${esc(tr("pf_a.linesub", { n: got, m: lines.length }))}</span></p>
    ${r?.err ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(r.err)}</p>` : ""}<ol>${lines.map((x) => {
    const on = r && r.line === x.line && !r.err;
    return `<li class="${x.recorded ? "ok" : ""}${on ? " on" : ""}"><span>${esc(x.line)}</span><span class="pf-recs">${x.recorded && !on ? `<button type="button" class="icon" data-pfplay="${esc(x.id)}" aria-label="${esc(tr("pf_a.play"))}" title="${esc(tr("pf_a.play"))}">${ico("play")}</button>` : ""}
      <button type="button" data-pfrec="${esc(x.line)}" ${(r && !on && !r.err) || r?.saving ? "disabled" : ""} data-kind="${on ? "drop" : "bring"}">${ico(on ? "pause" : x.recorded ? "refresh" : "plus", "sm")}<span ${on ? 'id="pfClock"' : ""}>${esc(on ? (r.saving ? tr("pf_a.saving") : tr("pf_a.stop", { s: 0 })) : tr(x.recorded ? "pf_a.again" : "pf_a.rec"))}</span></button></span></li>`;
  }).join("")}</ol></div>`;
}
async function pfRecord(line) {
  if (PV.rec?.line === line && PV.rec.media) { PV.rec.media.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { PV.rec = { err: tr("pf_a.mic.old") }; pfPaint(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch (err) { PV.rec = { err: tr(err.name === "NotFoundError" ? "pf_a.mic.none" : "pf_a.mic.no") }; pfPaint(); return; }
  const media = new MediaRecorder(stream), parts = [], r = PV.rec = { line, media }, kit = PV.kit.name, t0 = performance.now();
  const clock = setInterval(() => {
    const s = Math.floor((performance.now() - t0) / 1000), el = document.getElementById("pfClock");
    if (el && !r.saving) el.textContent = tr("pf_a.stop", { s });
    if (s >= 20 && media.state === "recording") media.stop();  // one line is a few seconds
  }, 250);
  media.ondataavailable = (e) => parts.push(e.data);
  media.onstop = async () => {
    clearInterval(clock); stream.getTracks().forEach((t) => t.stop());
    r.saving = true; pfPaint();
    try {
      const res = await fetch(`/api/product/voice?${new URLSearchParams({ name: kit, line })}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: new Blob(parts) });
      const v = await res.json();
      if (!res.ok) throw new Error(v.error || `HTTP ${res.status}`);
      const x = PV.plan?.voiceLines?.find((l) => l.line === line);
      if (x) Object.assign(x, { recorded: true, v: Date.now() });
      PV.film = { ...PV.film, voice: { ...(PV.film.voice || {}), kind: "own" } };  // a new recording is a change too
      PV.rec = null;
    } catch (err) { PV.rec = { err: err.message }; }
    pfPaint(); pvPaintAct();
  };
  media.start();
  pfPaint();
}

/* ---------- before it is made: one small frame per shot ---------- */
function pfBoardHtml(pl) {
  const f = pl.film, W = pl.preset.width, H = pl.preset.height, ja = f.lang === "ja", fps = pl.preset.fps, thumb = (src) => { const n = String(src || "").split("/").pop(); return n.replace(/\.(png|mp4)$/, ".thumb.jpg"); };
  // Only the part of the picture the shot shows; a run of quick cuts is one frame.
  const part = (x) => { const c = x.crop || { x: 0, y: 0, w: 1, h: 1 }; return `<i style="aspect-ratio:${(c.w * x.w) / (c.h * x.h)}"><img src="${pvFile(PV.kit.name, thumb(x.src))}" alt="" style="width:${100 / c.w}%;left:${(-100 * c.x) / c.w}%;top:${(-100 * c.y) / c.h}%"></i>`; };
  const shots = [];
  for (const s of f.shots) {
    const last = shots.at(-1), quick = s.dur < 0.8 * fps && !(s.lines || []).length;
    if (quick && last?.quick) { last.pics.push(...(s.pics || [])); last.dur += s.dur; } else shots.push({ ...s, quick, pics: [...(s.pics || [])] });
  }
  return `<div class="pv-prevhead"><b>${esc(tr("pf_a.board"))}</b>${why("pf_a.boardsub")}</div>
    <ol class="pf-board ${esc(pl.preset.orientation)}">${shots.map((s) => {
    const words = (s.lines || []).join(ja ? "" : " "), end = s.stage === "end", pics = end ? [] : (s.pics || []).slice(0, s.quick ? 3 : s.stage === "wall" || s.stage === "pile" ? 4 : 1);
    return `<li><div class="pf-frame${pics.length === 1 ? " n1" : pics.length > 2 ? " many" : ""}" style="aspect-ratio:${W} / ${H};background:${pvHex(s.paint?.bg)};color:${pvHex(s.paint?.ink)}">${end && pl.logo ? `<img class="pf-logo" src="${pvFile(PV.kit.name, "logo.png")}" alt="">` : ""}${words ? `<b>${esc(words)}</b>` : ""}${
      end ? `<small>${esc(pl.app.cta)}</small>` : pics.length ? `<div class="pf-pics">${pics.map(part).join("")}</div>` : ""}</div>
      <span class="meta">${esc(tr("pf_a.sec", { n: Math.round((s.dur / fps) * 10) / 10 }))}</span></li>`;
  }).join("")}</ol>${(pl.warnings || []).length ? `<p class="meta">${ico("info", "sm")} ${esc(pl.warnings.join(" "))}</p>` : ""}`;
}

/* ---------- the videos before this one ---------- */
const pfOldUrl = (v, dl) => `/api/product/file?name=${encodeURIComponent(PV.kit.name)}&kind=version&version=${encodeURIComponent(v.id)}${dl ? "&download=1" : ""}`;
const pfWhen = (made) => { const d = new Date(made); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
const pfOlds = () => (PV.kit?.versions || []).filter((v) => v.preset === PV.preset);
function pfOldHtml() {
  const all = pfOlds();
  if (!all.length) return "";
  return `<div class="pf-old"><b>${esc(tr("pf_a.before"))}</b><div class="pf-olds">${all.map((v) => `<button type="button" data-kind="open" data-pfold="${esc(v.id)}" ${PV.old === v.id ? 'aria-current="true"' : ""} aria-label="${esc(tr("pf_a.beforeat", { d: pfWhen(v.made) }))}">
    <video src="${pfOldUrl(v)}#t=1.2" muted preload="metadata" playsinline tabindex="-1" style="aspect-ratio:${v.width || 9} / ${v.height || 16}"></video><span class="meta">${esc(pfWhen(v.made))}</span></button>`).join("")}</div></div>`;
}
/** An earlier video in the player: true when it is on show. */
function pfOldShow(box, p) {
  const v = PV.old && pfOlds().find((x) => x.id === PV.old);
  if (!v) { PV.old = null; return false; }
  const src = pfOldUrl(v);
  if (box.querySelector("video.pv-vid")?.getAttribute("src") === src) return true;
  box.innerHTML = `<div class="pv-prevhead"><b>${esc(tr("pf_a.beforeat", { d: pfWhen(v.made) }))}</b><button type="button" class="linkbtn" data-pfnew="1">${esc(tr("pf_a.newest"))}</button></div>
    <video class="pv-vid" controls autoplay playsinline style="aspect-ratio:${p.width} / ${p.height};--ar:${(p.width / p.height).toFixed(4)}" src="${src}"></video>
    <div class="pv-less"><a class="linkbtn" href="${pfOldUrl(v, true)}" download>${esc(tr("pf_a.save"))}</a><button type="button" class="linkbtn" data-pfdel="${esc(v.id)}">${esc(tr("pf_a.del"))}</button></div>${pfOldHtml()}`;
  return true;
}
const pfRepaint = () => { const b = document.getElementById("pvPreview"); if (b) b.innerHTML = ""; pvPaintPreview(); };
document.addEventListener("change", (e) => {
  if (page !== "product") return;
  const seg = e.target.closest?.("[data-pfseg]");
  const music = (v) => pfSet(v.startsWith("song:") ? { music: "auto", look: { song: v.slice(5) } } : { music: v.replace(/^lib:/, "") || "auto", look: { song: "auto" } });
  if (seg?.dataset.pfseg === "music") return music(seg.value);
  if (seg) return pfSet(seg.dataset.pfseg === "voice" ? { voice: { kind: seg.value } } : { [seg.dataset.pfseg]: seg.value });
  if (e.target.id === "pfWho") return pfSet({ voice: { id: e.target.value } });
  if (e.target.id === "pfMusic") music(e.target.value);
});
document.addEventListener("click", async (e) => {
  if (page !== "product" || !PV.kit) return;
  const hit = (k) => e.target.closest?.(`[data-${k}]`);
  if (hit("pfnext")) return pvRender({ take: "next" });
  if (hit("pfrec")) return pfRecord(hit("pfrec").dataset.pfrec);
  if (hit("pfget")) return pfGetVoices();
  if (hit("pfhear")) return pfHear(hit("pfhear"));
  if (hit("pfplay")) { new Audio(`/api/product/file?name=${encodeURIComponent(PV.kit.name)}&kind=voice&file=${hit("pfplay").dataset.pfplay}&v=${Date.now()}`).play().catch(() => {}); return; }
  if (hit("pfold")) { PV.old = hit("pfold").dataset.pfold; pfRepaint(); return; }
  if (hit("pfnew")) { PV.old = null; pfRepaint(); return; }
  if (hit("pfdel")) {
    try { PV.kit = { ...PV.kit, ...(await post("/api/product/version/delete", { name: PV.kit.name, version: hit("pfdel").dataset.pfdel })) }; PV.old = null; toast(esc(tr("pf_a.gone")), 3000); pfRepaint(); }
    catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  }
});
