/* ---------- Settings as pictures (docs/room.md, "A colour means one thing") ----------
   The owner, 1 Jan 2027: "more visual and color coded and visual representation... there are many points to improve on".
   Every Settings page was a small white box of text rows in an empty window. Here each setting is shown as what it is: a
   balance is a gauge, a limit is a tank with its cap drawn, a helper is a small before and after, a backup is a day, the
   project is its post. What is not known yet is a quiet "–", never a nought and never a warning. Green with a tick is good,
   yellow with a sign is waiting, red with a sign is a problem; blue runs in the cloud, green on this computer.
   Looks css/53-dials.css (classes st-*), words sd.*. */
Object.assign(I18N.en, {
 "sd.out": "Out of credit", "sd.low": "Nearly empty", "sd.ok": "Working", "sd.wait": "Checking", "sd.saved": "Key saved", "sd.noread": "Balance not shared", "sd.noreadw": "This service does not tell the studio what is left. Its billing page does.",
  "sd.left": "left", "sd.leftof": "of {n}", "sd.calls": "{n} calls", "sd.spenthere": "{n} spent here", "sd.back": "New credits {d}", "sd.research": "Reading web pages", "sd.nojob": "No job uses it yet",
  "sd.tot": "All videos together", "sd.day": "Each day", "sd.reel": "One video", "sd.spent": "spent", "sd.today": "spent today", "sd.cap": "Limit", "sd.dear": "{n} at most so far", "sd.nospend": "No video has used paid AI yet", "sd.full": "Limit reached: nothing paid runs", "sd.near": "Close to the limit", "sd.under": "Under the limit",
  "sd.went": "What the money went on", "sd.byvid": "Videos", "sd.bysvc": "Services", "sd.byjob": "This month", "sd.counted": "counted by the limit", "sd.uncounted": "tagging footage, word ideas", "sd.othern": "{n} more videos",
  "sd.one": "One 15 s video with every helper that is on", "sd.cloud": "Cloud", "sd.here": "This computer",
  "sd.chain": "Who steps in, in order", "sd.nobody": "nobody can step in", "sd.nokeyn": "{n} more with a key", "sd.pickorder": "Change the order", "sd.autooff": "waits for you",
  "sd.llmnow": "Who writes now", "sd.llmnone": "Nobody yet", "sd.llmpick": "Pick your server", "sd.llmlines": "Lines for Words", "sd.llmideas": "Angles for posts", "sd.llmpics": "Names for long videos", "sd.llmform": "Its address and model",
  "sd.files": "files", "sd.lang": "Language", "sd.tz": "Time zone", "sd.at": "every day at", "sd.byhand": "by hand", "sd.bkdays": "The last 7 days", "sd.bksame": "On the same disk as your originals", "sd.bksafe": "On another disk", "sd.bkone": "Backed up {d}. Press to put it back.", "sd.bkno": "No backup {d}", "sd.bkolder": "Older", "sd.bkafter": "{d}: made after the damage. Choose an earlier day.", "sd.bkpress": "Press a day to put it back",
  "sd.bkput": "Put back", "sd.bkask": "Put back the copy of {d}? Bookings, results, reel plans, words and settings become as they were then. Posts that went out since stay counted. What is there now is kept, so you can undo this. The studio restarts, which takes about a minute.",
  "sd.bkputting": "Putting the copy back. This page opens again by itself.", "sd.bkslow": "It is taking longer than usual. Reload this page in a minute.", "sd.bkwas": "Put back {t}", "sd.bkfail": "Not put back: {e}", "sd.bkundo": "Undo", "sd.bkundoask": "Go back to how it was before you put the copy back? The studio restarts.",
  "sd.ckh": "This computer already has a key for {n}", "sd.ckw": "Another program uses it. The studio leaves it alone until you say yes: its account pays, and small pictures from your clips go to that service.", "sd.ckuse": "Use it here too", "sd.ckon": "in use",
  "sd.switches": "How the studio runs", "sd.startup": "Starts with the computer", "sd.nets": "Networks", "sd.keys": "AI keys",
  "sd.post": "How a post looks", "sd.yourvideo": "Your next video", "sd.never": "Words it never says", "sd.noprice": "No prices", "sd.homeh": "Where footage counts as yours", "sd.km": "{n} km around", "sd.anyplace": "Any place counts",
  "sd.studio": "Studio", "sd.chrome": "Your Chrome", "sd.sites": "Sites it opens for you", "sd.in": "signed in", "sd.notin": "not signed in", "sd.cant": "cannot tell", "sd.key": "The key", "sd.keyon": "Saved. It links by itself.", "sd.lately": "What it did lately",
  "sd.gapp": "Google app", "sd.gacc": "Google account", "sd.gchan": "Channel", "sd.numbers": "Watch time can be read", "sd.nonumbers": "Watch time is not allowed yet", "sd.shared": "Shared with your other projects", "sd.more": "More channels", "sd.own": "Your own Google app, in 5 steps", "sd.switchacc": "Use another account",
  "sd.opened": "What you use most", "sd.nokeys": "none needed", "sd.waitnet": "once a network is connected", "sd.netsnone": "{n} picked, none connected yet", "sd.usedof": "spent. It stops at {n}", "sd.move": "Movement", "sd.colour": "Colours", "sd.who": "Who calls",
});
Object.assign(I18N.ja, {
 "sd.out": "残高切れ", "sd.low": "残りわずか", "sd.ok": "使えます", "sd.wait": "確認中", "sd.saved": "キー保存済み", "sd.noread": "残高は非公開", "sd.noreadw": "このサービスは残高をスタジオに知らせません。請求ページで見られます。",
  "sd.left": "残り", "sd.leftof": "／{n}", "sd.calls": "{n}回", "sd.spenthere": "ここで{n}使用", "sd.back": "{d}に補充", "sd.research": "ウェブページを読む", "sd.nojob": "まだ使う作業はありません",
  "sd.tot": "動画すべての合計", "sd.day": "1日あたり", "sd.reel": "動画1本あたり", "sd.spent": "使用", "sd.today": "今日の使用", "sd.cap": "上限", "sd.dear": "これまで最高{n}", "sd.nospend": "有料AIを使った動画はまだありません", "sd.full": "上限に達したので、有料の処理は動きません", "sd.near": "上限に近づいています", "sd.under": "上限内",
  "sd.went": "お金の使いみち", "sd.byvid": "動画", "sd.bysvc": "サービス", "sd.byjob": "今月", "sd.counted": "上限が数える分", "sd.uncounted": "素材のタグ付けと言葉の案", "sd.othern": "ほか{n}本",
  "sd.one": "オンの手伝いをすべて使った15秒の動画1本", "sd.cloud": "クラウド", "sd.here": "このパソコン",
  "sd.chain": "代わりに動く順番", "sd.nobody": "代わりはいません", "sd.nokeyn": "キーを入れるとあと{n}件", "sd.pickorder": "順番を変える", "sd.autooff": "切り替えずに待ちます",
  "sd.llmnow": "いま文章を書くAI", "sd.llmnone": "まだありません", "sd.llmpick": "サーバーを選ぶ", "sd.llmlines": "「言葉」の一文", "sd.llmideas": "投稿の切り口", "sd.llmpics": "長い動画の題名", "sd.llmform": "アドレスとモデル",
  "sd.files": "ファイル", "sd.lang": "言語", "sd.tz": "タイムゾーン", "sd.at": "毎日", "sd.byhand": "手動", "sd.bkdays": "この7日間", "sd.bksame": "元の素材と同じディスクにあります", "sd.bksafe": "別のディスクにあります", "sd.bkone": "{d} バックアップ済み。押すと戻せます。", "sd.bkno": "{d} バックアップなし", "sd.bkolder": "それより前", "sd.bkafter": "{d}：壊れた後のコピーです。それより前の日を選んでください。", "sd.bkpress": "日を押すと、その日に戻せます",
  "sd.bkput": "戻す", "sd.bkask": "{d}のコピーに戻しますか？予約、結果、リールの構成、言葉、設定がその時の状態に戻ります。その後に公開された投稿は、公開済みのままです。今の状態も残すので、元に戻せます。スタジオが再起動し、1分ほどかかります。",
  "sd.bkputting": "コピーに戻しています。このページは自動で開き直します。", "sd.bkslow": "いつもより時間がかかっています。1分ほどしてから、ページを読み込み直してください。", "sd.bkwas": "{t}にコピーへ戻しました", "sd.bkfail": "戻せませんでした：{e}", "sd.bkundo": "元に戻す", "sd.bkundoask": "コピーに戻す前の状態にしますか？スタジオが再起動します。",
  "sd.ckh": "このパソコンには、{n}のキーがすでにあります", "sd.ckw": "ほかのソフトが使っているキーです。許可するまで、スタジオは使いません。使うと料金はそのアカウントにかかり、素材の小さな画像がそのサービスに送られます。", "sd.ckuse": "スタジオでも使う", "sd.ckon": "使用中",
  "sd.switches": "スタジオの動かし方", "sd.startup": "パソコンと一緒に起動", "sd.nets": "SNS", "sd.keys": "AIのキー",
  "sd.post": "投稿の見え方", "sd.yourvideo": "次の動画", "sd.never": "使わない言葉", "sd.noprice": "価格は出さない", "sd.homeh": "自分の素材とみなす場所", "sd.km": "半径{n} km", "sd.anyplace": "どこで撮った素材も使う",
  "sd.studio": "スタジオ", "sd.chrome": "あなたのChrome", "sd.sites": "代わりに開くサイト", "sd.in": "サインイン済み", "sd.notin": "未サインイン", "sd.cant": "確認できません", "sd.key": "連携キー", "sd.keyon": "保存済み。自動でつながります。", "sd.lately": "最近の動き",
  "sd.gapp": "Googleアプリ", "sd.gacc": "Googleアカウント", "sd.gchan": "チャンネル", "sd.numbers": "視聴時間を読めます", "sd.nonumbers": "視聴時間はまだ許可されていません", "sd.shared": "ほかのプロジェクトと共有中", "sd.more": "ほかのチャンネル", "sd.own": "自分のGoogleアプリを作る5つの手順", "sd.switchacc": "別のアカウントを使う",
  "sd.opened": "よく使うページ", "sd.nokeys": "なくても使えます", "sd.waitnet": "SNSをつなぐと始まります", "sd.netsnone": "{n}つを選択中。まだつながっていません", "sd.usedof": "使用。{n}で止まります", "sd.move": "動き", "sd.colour": "色", "sd.who": "呼び出し元",
});

/* ---------- the parts ---------- */
const sdCard = (cls, icon, title, more, body, attrs = "") => `<section class="sheet st-card ${cls}" ${attrs}><h2>${ico(icon, "sm")}<span>${esc(title)}</span>${more}</h2>${body}</section>`;
/** A sign for a state: a colour never stands alone. tone: good, wait, bad, none */
const sdSign = (tone, words) => `<span class="st-sign t-${tone}">${ico({ good: "check", wait: "alert", bad: "alert" }[tone] || "clock", "sm")}${esc(words)}</span>`;
/** A service without a mark of its own in the studio: two letters, the second a capital where there is one (OpenAI OA, OpenRouter OR). */
const sdTile = (name, cls = "") => { const w = [...String(name || "?").split(/\s/)[0]]; return `<span class="st-tile ${cls}" aria-hidden="true">${esc(w[0] + (w.slice(1).find((c) => /[A-Z]/.test(c)) || w[1] || ""))}</span>`; };
/** Half a dial. part: 0 to 1, or null when there is no limit to measure against: a broken arc then, in the tone when something is left. */
function sdGauge(part, tone, label, some = false) {
  const arc = "M14 96a82 82 0 0 1 164 0";
  return `<svg class="st-gauge t-${tone}" viewBox="0 0 192 104" role="img" aria-label="${esc(label)}"><path class="bg${part == null ? ` un${some ? " some" : ""}` : ""}" d="${arc}" pathLength="100"/>${part > 0 ? `<path class="fg" d="${arc}" pathLength="100" stroke-dasharray="${Math.max(1, 100 * Math.min(1, part)).toFixed(1)} 101"/>` : ""}</svg>`;
}
/** A bar that starts at nought. */
const sdBar = (part, tone = "ink", cap = null) => `<i class="st-bar t-${tone}" aria-hidden="true"><u style="width:${(100 * Math.max(0, Math.min(1, part || 0))).toFixed(1)}%"></u>${cap != null ? `<b style="left:${(100 * Math.min(1, cap)).toFixed(1)}%"></b>` : ""}</i>`;
/** How much of a limit is used: green, from four fifths yellow, at the limit red. */
const sdTone = (used, cap) => (!(cap > 0) || used >= cap ? "bad" : used >= cap * 0.8 ? "wait" : "good");
const sdWhere = (local) => `<span class="st-where ${local ? "local" : "cloud"}">${ico(local ? "home" : "globe", "sm")}${esc(tr(local ? "sd.here" : "sd.cloud"))}</span>`;
const sdDay = (d) => d.toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "short" });

/* ---------- General: one card a setting ---------- */
/** The newest pictures of the library, asked for once. */
const SD = { pics: null, asked: false };
function sdPics() {
  if (!SD.asked) {
    SD.asked = true;
    post("/api/library", { query: "", filters: {}, limit: 9 }).then((r) => { SD.pics = (r.items || []).map((i) => i.thumbs?.[0]).filter(Boolean); if (["keys"].includes(page) && atHome()) renderHome(true); }).catch(() => { SD.pics = []; });
  }
  return SD.pics;
}
/** A clock that shows the hour where the posts go out. */
function sdClock(tz) {
  let p = [0, 0], day = "";
  try { const d = new Date(); p = new Intl.DateTimeFormat("en-GB", { timeZone: tz || undefined, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d).split(":").map(Number); day = d.toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { timeZone: tz || undefined, weekday: "long" }); } catch { return ""; }
  const night = p[0] < 6 || p[0] >= 18, ticks = Array.from({ length: 12 }, (_, i) => `<path d="M50 7v${i % 3 ? 4 : 8}" transform="rotate(${i * 30} 50 50)"/>`).join("");
  return `<div class="st-clock${night ? " night" : ""}" id="stClock" data-tz="${esc(tz || "")}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/>${ticks}<path class="h" d="M50 50V27" transform="rotate(${(p[0] % 12) * 30 + p[1] / 2} 50 50)"/><path class="m" d="M50 50V15" transform="rotate(${p[1] * 6} 50 50)"/></svg><p><b>${String(p[0]).padStart(2, "0")}:${String(p[1]).padStart(2, "0")}</b><span>${ico(night ? "moon" : "sun", "sm")}${esc(day)}</span></p></div>`;
}
setInterval(() => { const c = document.getElementById("stClock"); if (c) c.outerHTML = sdClock(c.dataset.tz); }, 20e3);
/** Any setting that is on or off: an icon, its name, the switch. */
const sdSwitch = (icon, name, more, ctl, on) => `<li class="${on ? "on" : ""}"><span class="st-ic" aria-hidden="true">${ico(icon, "sm")}</span><b>${esc(name)}${more}</b>${ctl}</li>`;
function everydayCard(x) {
  if (autoView === null && !autoLoading) loadAuto();
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone, tzNow = AUD_TZ || "";
  const tzOpts = [...new Set([tzNow, here, ...TZ_CHOICES.map(([z]) => z)].filter(Boolean))].map((z) => `<option value="${esc(z)}" ${z === (tzNow || here) ? "selected" : ""}>${esc((TZ_CHOICES.find(([c]) => c === z)?.[1] || z.replace(/_/g, " ")) + (z === here ? ` · ${tr("uix.tzhere")}` : ""))}</option>`).join("");
  const plan = autoView?.settings?.plan, st = autoView?.startup, lib = overview.library || {}, pics = sdPics(), nets = netsInUse(), hour = `${String(plan?.hour ?? 9).padStart(2, "0")}:00`;
  const go = (href, words, more = "") => `<a class="btn st-go" href="${href}" ${more} data-kind="open">${esc(words)}</a>`;
  const language = sdCard("st-lang", "globe", tr("sd.lang"), "", `<div class="st-langs">${[["en", "A", "English"], ["ja", "あ", "日本語"]].map(([k, a, n]) => `<button type="button" lang="${k}" data-uilang="${k}" aria-pressed="${lang === k}" class="${lang === k ? "on" : ""}"><i aria-hidden="true">${a}</i><b>${n}</b>${lang === k ? ico("check", "sm") : ""}</button>`).join("")}</div>`);
  const zone = sdCard("st-zone", "clock", tr("sd.tz"), "", `${sdClock(tzNow || here)}<div class="st-in"><select data-uitz="1" aria-label="${esc(tr("uix.tz"))}">${tzOpts}</select><button type="button" data-uitzsave="1" data-kind="do">${ico("check", "sm")}${esc(tr("uix.tzsave"))}</button></div>${tzNow ? "" : sdSign("wait", tr("uix.tznone"))}`);
  const clips = sdCard("st-foot", "layers", tr("uix.footage"), "", `<a class="st-mos" href="#/footage/library" aria-label="${esc(tr("uix.footage"))}">${pics === null ? `<span class="skel"></span>` : pics.length ? pics.slice(0, 6).map((p) => pcImg(p, 240)).join("") : `<span class="st-nopic">${ico("film")}</span>`}</a>
    <p class="st-num"><b>${overviewLoaded ? vzN(lib.total || lib.ranch || 0) : "–"}</b><span>${esc(tr("sd.files"))}</span></p>${go("#/footage/sources", tr("uix.footadd"))}`);
  const posting = sdCard("st-auto", "cal", tr("uix.post"), plan ? sdSign(plan.on && sdLinked() ? "good" : "none", tr(!plan.on ? "uix.off" : sdLinked() ? "uix.on" : "sd.waitnet")) : "", `<div class="st-day" role="img" aria-label="${esc(!plan ? "–" : plan.on ? tr("uix.posthour", { h: hour }) : tr("uix.postoff"))}"><p><span>${esc(!plan ? "" : tr(plan.on ? "sd.at" : "sd.byhand"))}</span><b>${!plan ? "–" : plan.on ? hour : "–:–"}</b></p><ol aria-hidden="true">${Array.from({ length: 24 }, (_, h) => `<li class="${h < 6 || h >= 18 ? "n" : ""}${plan?.on && h === (plan.hour ?? 9) ? " at" : ""}">${h % 6 ? "" : `<small>${h}</small>`}</li>`).join("")}</ol></div>
    <div class="st-foot2"><span class="st-logos">${nets.length ? nets.map((n) => netLogo(chOf(n), "sm")).join("") : sdSign("wait", tr("d_wf.nonets"))}</span>${go("#/posting", tr("uix.change"), `data-wnjump="auto"`)}</div>`);
  const sw = (attr, on, words) => `<label class="switch"><input type="checkbox" ${attr} ${on ? "checked" : ""}><span>${esc(words)}</span></label>`;
  const runs = sdCard("st-runs", "gear", tr("sd.switches"), "", `<ul class="st-sws">
      ${sdSwitch("grid", tr("uix.showall"), whyText(tr(uiLevel === "full" ? "uix.fullnote" : "uix.simplenote")), sw(`data-uilevel="1" aria-label="${esc(tr("uix.showall"))}"`, uiLevel === "full", tr(uiLevel === "full" ? "uix.on" : "uix.off")), uiLevel === "full")}
      ${sdSwitch("refresh", tr("sd.startup"), st?.other || (st && !st.supported) ? whyText(st.other ? tr("ab.startupother") : st.store ? tr("ab.startupstore") : st.why || "") : "", st?.supported && !st.other ? sw(`data-startup aria-label="${esc(tr("uix.startup"))}"`, st.on, tr(st.on ? "uix.on" : "uix.off")) : `<span class="st-unk">–</span>`, st?.on)}
      ${GM.v ? sdSwitch("sun", tr("nav.pasture"), whyText(tr("gm.set")), sw(`data-gmon="1" aria-label="${esc(tr("nav.pasture"))}"`, GM.v.on, tr(GM.v.on ? "uix.on" : "uix.off")), GM.v.on) : ""}
      ${engineRow()}</ul>`);
  const capsOk = aiView && !aiView.unavailable, cap = x.caps.total ?? 20, used = x.spent.total ?? 0, tone = capsOk ? sdTone(used, cap) : "none";
  const keys = sdCard("st-keys2", "shield", tr("sd.keys"), x.keysKnown ? sdSign(x.ready ? "good" : "none", x.ready ? `${x.ready}/${x.keyCount}` : tr("sd.nokeys")) : "", `<span class="st-tiles">${x.keysKnown ? x.all.map(([k, , t]) => sdTile(sdName(k, t), keySet(k) ? (keyRejected(k) ? "bad" : "on") : "off")).join("") : `<span class="skel"></span>`}</span>${go("#/keys/keys", tr("uix.change"))}`);
  const limit = sdCard("st-lim", "wave", tr("uix.cap"), capsOk && tone !== "good" ? sdSign(tone, tr(tone === "bad" ? "sd.full" : "sd.near")) : "", `<p class="st-num"><b>${capsOk ? usd(used) : "–"}</b><span>${capsOk ? esc(tr("sd.usedof", { n: usd(cap) })) : ""}</span></p>${sdBar(capsOk ? used / cap : 0, tone)}${go("#/keys/caps", tr("uix.change"))}`);
  const accs = sdCard("st-accs", "user", tr("sd.nets"), "", `<span class="st-logos">${nets.map((n) => netLogo(chOf(n), "sm")).join("")}</span><p class="st-say2">${esc(tr(sdLinked() ? "uix.netsn" : "sd.netsnone", { n: nets.length }))}</p>${go("#/accounts", tr("uix.change"))}`);
  return `<div class="st-gen" data-anchor="general">${language}${zone}${clips}${posting}${alertsCard()}${backupCard()}${runs}${keys}${limit}${accs}</div>`;
}
/** The render engine: one row of "How the studio runs", its folder and install under it. */
function engineRow() {
  if (engineView === null) { engineView = false; loadEngine(); }
  const v = engineView || {}, hf = v.hyperframes || {};
  if (hf.offered === false) return "";  // the Microsoft Store version: Remotion only
  if (!v.engine) return sdSwitch("film", tr("uix.engine"), v.error ? whyText(v.error) : "", `<span class="st-unk">–</span>`, false);
  const opts = ["remotion", "hyperframes", "both"].map((k) => `<option value="${k}" ${k === v.engine ? "selected" : ""} ${k !== "remotion" && !hf.installed ? "disabled" : ""}>${esc(tr(`uix.eng_${k}`))}</option>`).join("");
  const design = hf.starter ? tr("uix.eng_starterd") : hf.template;
  const note = !hf.installed ? tr("uix.eng_notyet") : v.engine === "remotion" ? tr("uix.eng_remn") : tr(v.engine === "both" ? "uix.eng_bothn" : "uix.eng_hfn", { f: design });
  const ctl = `<span class="st-eng"><select data-engine="1" aria-label="${esc(tr("uix.engine"))}">${opts}</select>${hf.installed ? "" : `<button type="button" data-engineinstall="1" ${engineBusy ? "disabled" : ""} data-kind="bring">${ico("download", "sm")}${engineBusy ? `<span class="spin"></span> ${esc(tr("uix.eng_installing"))}` : esc(tr("uix.eng_install"))}</button>`}
    ${hf.installed && v.engine !== "remotion" ? `<span class="st-in"><input type="text" data-enginetpl="1" value="${esc(v.template || "")}" placeholder="${esc(tr("uix.eng_starterph"))}" aria-label="${esc(tr("uix.eng_folder"))}"><button type="button" data-enginetplsave="1" data-kind="do">${ico("check", "sm")}${esc(tr("uix.tzsave"))}</button>${whyText(tr("uix.eng_folderhint"))}</span>${hf.problem ? sdSign("bad", hf.problem) : ""}` : ""}</span>`;
  return sdSwitch("film", tr("uix.engine"), whyText(note), ctl, true);
}
/** Is any network signed in? "On" and "in use" said yes in a studio where nothing was connected (2 Jan 2027). Not known yet: yes. */
const sdLinked = () => { const all = Object.values(connections || {}); return !all.length || !!yt.connected || all.some((c) => c?.connected); };
/** Backups: a day is a square, and whether one disk holds both. */
function backupCard() {
  loadBackup();
  const v = backupView, wait = !v || v.error;
  const on = !wait && v.settings.on !== false, bad = on && v.last && v.last.ok === false && !(v.restored?.ok && Date.parse(v.restored.at) > Date.parse(v.last.at)), had = {};
  for (const b of (!wait && v.backups) || []) { const d = dayOf(b.at); if (!had[d] || (had[d].good === false && b.good !== false)) had[d] = b; }  // newest first: a day's last copy, before one made when the catalog was lost or a file damaged
  const days = Array.from({ length: 7 }, (_, i) => wallOf(Date.now() - (6 - i) * 864e5).slice(0, 10));
  const since = Object.keys(had).sort()[0];  // a day before the first backup is no day that missed one
  const row = `<ol class="st-days" aria-label="${esc(tr("sd.bkdays"))}">${days.map((d, i) => { const b = had[d], dt = new Date(d + "T12:00Z"), today = i === 6; const miss = !b && !today && since && d > since, said = tr(b?.good === false ? "sd.bkafter" : b ? "sd.bkone" : "sd.bkno", { d: sdDay(dt) }); return `<li class="${b?.good === false ? "has late" : b ? "has" : miss ? "no" : ""}${today ? " now" : ""}" ${wait ? "" : `title="${esc(said)}" aria-label="${esc(said)}"`}><small>${esc(dt.toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { weekday: "short", timeZone: "UTC" }))}</small>${b ? `<button type="button" data-bkback="${esc(b.name)}" data-bkday="${esc(sdDay(dt))}" data-kind="do" aria-label="${esc(said)}"><i>${ico(b.good === false ? "alert" : "check", "sm")}</i></button>` : `<i>${miss ? ico("x", "sm") : ""}</i>`}<span>${b ? `${Math.max(1, Math.round(b.bytes / 1e6))} MB` : "–"}</span></li>`; }).join("")}</ol>`;
  const older = Object.keys(had).filter((d) => d < days[0]).sort().reverse(), day = (d) => sdDay(new Date(d + "T12:00Z")), r = wait ? null : v.restored, undo = r?.ok && v.before?.find((b) => r.before?.endsWith(b.name));
  const press = Object.keys(had).length ? `<span class="st-press">${ico("refresh", "sm")}${esc(tr("sd.bkpress"))}</span>` : "";
  const more = older.length ? `<p class="st-older"><span>${esc(tr("sd.bkolder"))}</span>${older.slice(0, 7).map((d) => `<button type="button" data-bkback="${esc(had[d].name)}" data-bkday="${esc(day(d))}" data-kind="do">${esc(day(d))}</button>`).join("")}</p>` : "";
  const went = r && Date.now() - Date.parse(r.at) < 7 * 864e5 ? `<p class="st-older">${sdSign(r.ok ? "good" : "bad", r.ok ? tr("sd.bkwas", { t: whenText(r.at) }) : tr("sd.bkfail", { e: r.error || "" }))}${undo ? `<button type="button" data-bkback="${esc(undo.name)}" data-bkundo="1" data-kind="do">${ico("refresh", "sm")}${esc(tr("sd.bkundo"))}</button>` : ""}</p>` : "";
  const where = wait ? "" : `<div class="st-disk ${v.sameDisk ? "one" : "two"}"><svg viewBox="0 0 92 40" aria-hidden="true">${v.sameDisk ? `<rect x="2" y="6" width="58" height="28" rx="3"/><path d="M10 14h16v12H10zM34 14h16v12H34z" class="f"/>` : `<rect x="2" y="6" width="36" height="28" rx="3"/><path d="M10 14h16v12H10z" class="f"/><rect x="54" y="6" width="36" height="28" rx="3"/><path d="M62 14h16v12H62zM40 20h12" class="f"/>`}</svg>${sdSign(v.sameDisk ? "wait" : "good", tr(v.sameDisk ? "sd.bksame" : "sd.bksafe"))}${v.sameDisk ? whyText(tr("bk.same")) : ""}${press}</div>`;
  return sdCard("st-back", "download", tr("bk.h"), `${whyText(tr("bk.what"))}${wait ? "" : bad ? sdSign("bad", tr("bk.failed", { e: v.last.error || "" })) : !on ? sdSign("none", tr("uix.off")) : ""}<label class="switch"><input type="checkbox" data-bkon="1" ${on ? "checked" : ""} ${wait ? "disabled" : ""}><span>${esc(tr("bk.daily"))}</span></label>`,
    v?.error ? sdSign("bad", v.error) : `${row}${more}${went}${where}<div class="st-in"><input type="text" id="bkFolder" value="${esc(backupDraft ?? v?.settings?.folder ?? "")}" placeholder="${esc(v?.folder || tr("bk.folderph"))}" title="${esc(v?.folder || "")}" aria-label="${esc(tr("bk.folder"))}"><button type="button" data-bksave="1" data-kind="do">${ico("check", "sm")}${esc(tr("bk.save"))}</button>
      <button type="button" class="primary" data-bknow="1" ${backupBusy || wait ? "disabled" : ""} data-kind="do">${backupBusy ? `<span class="spin"></span> ${esc(tr("bk.busy"))}` : `${ico("download", "sm")}${esc(tr("bk.now"))}`}</button></div>`);
}
/** Alerts: the phone they arrive on. Set up opens the address and the switches over the whole width. */
function alertsCard() {
  loadAlerts();
  const v = AL.v, wait = !v || v.error, bad = !wait && v.last && !v.last.ok, err = bad ? (lang === "ja" && v.last.ja?.error) || v.last.error || "" : "";
  const sign = wait ? "" : bad ? sdSign("bad", tr("al.failed", { e: err })) : v.on ? sdSign("good", tr("uix.on")) : sdSign("none", tr("al.off"));
  const phone = `<svg class="st-phone${!wait && v.on ? " on" : ""}" viewBox="0 0 120 92" aria-hidden="true"><rect x="36" y="4" width="48" height="84" rx="6"/><path d="M54 80h12"/><g class="b"><rect x="18" y="20" width="84" height="18" rx="3"/><path d="M26 29h4M36 26h42M36 32h28"/></g><g class="b"><rect x="18" y="44" width="84" height="18" rx="3"/><path d="M26 53h4M36 50h34M36 56h46"/></g></svg>`;
  const acts = wait ? "" : `${v.address.set ? `<label class="switch"><input type="checkbox" data-alon="1" ${v.on ? "checked" : ""}><span>${esc(tr("al.turn"))}</span></label><button type="button" data-altest="1" ${AL.busy ? "disabled" : ""} data-kind="send">${AL.busy ? `<span class="spin"></span> ${esc(tr("al.sending"))}` : `${ico("send", "sm")}${esc(tr("al.test"))}`}</button>` : ""}<button type="button" data-alopen="1" data-kind="${AL.open ? "quiet" : "open"}" aria-expanded="${AL.open}">${ico("gear", "sm")}${esc(tr(AL.open ? "al.close" : "al.setup"))}</button>`;
  return sdCard(`st-alert${AL.open ? " open" : ""}`, "bell", tr("al.h"), `${why("al.what")}${sign}`, v?.error ? sdSign("bad", v.error) : `<div class="st-alin">${phone}<div>${!wait && v.on ? `<p class="st-say2">${esc(tr("al.on", { h: v.address.host }))}${v.last && !bad ? `<br>${esc(tr("al.last", { t: whenText(v.last.at) }))}` : ""}</p>` : ""}<p class="st-acts">${acts}</p></div></div>${AL.open && !wait ? alertsSetup(v) : ""}`);
}
const AL_ICON = ["alert", "clock", "link", "film", "camera", "drone"];  // in the order of the events
function alertsSetup(v) {
  const kind = AL.kind || v.kind, phone = kind === "ntfy", same = kind === v.kind, set = same && v.address.set;
  const sub = (label, note, ctl) => `<div class="st-fld"><b>${esc(label)}</b><span class="st-in">${ctl}</span>${note ? `<small>${note}</small>` : ""}</div>`;
  const day = (d) => new Date(Date.UTC(2026, 10, 15 + d)).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { weekday: "long", timeZone: "UTC" });  // 15 Nov 2026 is a Sunday
  const tick = (e) => `<label class="switch"><input type="checkbox" data-alevent="${e}" ${v.events[e] ? "checked" : ""}>${ico(AL_ICON[Object.keys(v.events).indexOf(e)] || "bell", "sm")}<span>${esc(tr(`al.e.${e}`))}</span></label>`;
  return `<div class="st-alset">${sub(tr("al.to"), `${esc(tr(phone ? "al.ntfyhow" : "al.hookhow"))}${why(phone ? "al.ntfywhy" : "al.hookwhy")}`,
    `<select data-alkind="1" aria-label="${esc(tr("al.to"))}">${["ntfy", "webhook"].map((k) => `<option value="${k}" ${k === kind ? "selected" : ""}>${esc(tr(`al.${k}`))}</option>`).join("")}</select>`)}
    ${sub(tr("al.address"), esc(set ? tr("al.saved", { h: v.address.host }) : ""), `<input type="text" id="alAddress" value="${esc(AL.address)}" placeholder="${esc(tr(phone ? "al.topicph" : "al.hookph"))}" aria-label="${esc(tr("al.address"))}" autocomplete="off" spellcheck="false">${phone ? `<button type="button" data-alrandom="1" data-kind="do">${ico("sparkle", "sm")}${esc(tr("al.random"))}</button>` : ""}`)}
    ${sub(tr("al.key"), esc(set && v.key.set ? tr("al.keyset") : ""), `<input type="password" id="alKey" value="${esc(AL.key)}" placeholder="${esc(tr(phone ? "al.token" : "al.secret"))}" aria-label="${esc(tr(phone ? "al.token" : "al.secret"))}" autocomplete="new-password"><button type="button" class="primary" data-alsave="1" data-kind="do">${ico("check", "sm")}${esc(tr("al.save"))}</button>${set ? `<button type="button" data-alremove="1" data-kind="drop">${esc(tr("al.remove"))}</button>` : ""}`)}
    <div class="st-fld wide"><b>${esc(tr("al.about"))}</b><span class="st-ticks">${Object.keys(v.events).slice(0, -1).map(tick).join("")}<span class="st-in">${tick("film.next")}<select data-alday="1" aria-label="${esc(tr("al.day"))}">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<option value="${d}" ${d === v.filmDay ? "selected" : ""}>${esc(day(d))}</option>`).join("")}</select></span></span></div></div>`;
}

/* ---------- Keys: one dial a service ---------- */
/** "fal.ai (video, music, voice)" is the service's name and what it does: the name alone. */
const sdName = (k, title) => String(/^key\./.test(title) ? tr(title) : title).replace(/\s*[（(].*$/, "");
function keyCard([k, , title, hint, link], x) {
  const pid = k.replace(/_key$/, ""), on = keySet(k), open = keyOpen[k] || !on || (keyMsg[k] && !keyMsg[k].ok), name = sdName(k, title);
  const c = aiCredits?.providers?.[pid], h = fbView?.providers?.find?.((p) => p.id === pid), credit = c?.unit === "credits";
  const amount = (n) => (credit ? Number(n).toLocaleString(vzL(), { maximumFractionDigits: 2 }) : usd(n));
  const marked = h && h.state !== "ok", left = c?.left != null ? Math.max(0, c.left) : null, part = left != null && c.limit > 0 ? Math.min(1, left / c.limit) : null;
  const refused = on && keyRejected(k), out = h?.state === "out_of_credit" || (left === 0 && !marked);
  const tone = !on ? "none" : refused || marked || out ? "bad" : part != null && part < 0.1 ? "wait" : left != null ? "good" : "none";
  const word = !on ? tr("key.missing") : refused ? tr("key.rejected") : out ? tr("sd.out") : marked ? tr("fb_a.h." + h.state) : tone === "wait" ? tr("sd.low") : !c ? tr("sd.wait") : left == null ? tr("sd.saved") : tr("sd.ok");  // "Working" only when the service answered
  const jobs = pid === "firecrawl" ? [["search", tr("sd.research")]] : WF_CAPS.filter((cap) => wfView?.capabilities?.[cap]?.on && wfView.capabilities[cap].provider === pid).map((cap) => [WF_ICON[cap], capName(cap)]);
  const sp = c?.spent || {}, renew = c?.renews ? tr("sd.back", { d: sdDay(new Date(c.renews)) }) : "";
  const num = !on ? "" : left != null ? `<b>${amount(left)}</b><span>${credit ? `${esc(tr("key.credits"))} ` : ""}${esc(tr("sd.left"))}${c.limit ? ` ${esc(tr("sd.leftof", { n: amount(c.limit) }))}` : ""}</span>` : `<b>–</b><span>${esc(c ? tr("sd.noread") : "")}${c ? whyText(tr("sd.noreadw")) : ""}</span>`;
  const gauge = on ? sdGauge(out ? 0 : part, tone, `${name}: ${left != null ? `${amount(left)} ${tr("sd.left")}` : tr("sd.noread")}`, left != null) : "";
  const more = [credit ? "" : sp.calls ? tr("sd.spenthere", { n: usd(sp.total || 0) }) : "", sp.calls ? tr("sd.calls", { n: vzN(sp.calls) }) : "", renew].filter(Boolean);
  return `<li class="kl ${on ? "on" : "off"} st-key t-${tone}${open ? " open" : ""}">
    <div class="st-khead">${sdTile(name)}<b>${esc(name)}${whyText(tr(hint))}</b>${sdSign(on && !c && !refused ? "none" : tone === "none" ? (on ? "good" : "none") : tone, word)}</div>
    ${on ? `<div class="st-dial">${gauge}<p class="st-num">${num}</p></div><p class="st-facts">${more.map((m) => `<span>${esc(m)}</span>`).join("") || "&nbsp;"}</p>` : ""}
    <div class="st-uses">${jobs.length ? jobs.map(([i, n]) => `<span>${ico(i, "sm")}${esc(n)}</span>`).join("") : x.known ? `<span class="no">${esc(tr("sd.nojob"))}</span>` : `<span class="no">–</span>`}</div>
    ${open ? `<form class="st-kform" data-keyform="${k}">
        <label><span class="meta">${tr(on ? "key.replace" : "key.paste")}</span><input name="v" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(tr("key.ph"))}"></label>
        <span class="st-acts"><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${tr("key.save")}</button><a class="btn" href="${escUrl(link)}" target="_blank" rel="noopener" data-kind="open">${tr("key.get")} ↗</a>
        ${on ? `<button type="button" class="linkish" data-keyoff="${k}" data-kind="drop">${ico("x", "sm")}${tr("key.remove")}</button>` : ""}</span>
        ${keyMsg[k] ? `<p class="${keyMsg[k].ok ? "okline" : "bad"}">${ico(keyMsg[k].ok ? "check" : "alert", "sm")} ${esc(keyMsg[k].text)}</p>` : ""}</form>` : ""}
    ${on ? `<p class="st-acts"><button type="button" data-keyedit="${k}" aria-expanded="${open ? "true" : "false"}" data-kind="${open ? "quiet" : "open"}">${tr(open ? "key.close" : "key.change")}</button>${c?.dashboard ? `<a class="btn" href="${escUrl(c.dashboard)}" target="_blank" rel="noopener" data-kind="open">${tr("key.billing")} ↗</a>` : ""}${marked && pid !== "firecrawl" ? `<button type="button" data-fbtry="${esc(pid)}" data-kind="bring">${ico("refresh", "sm")}${esc(tr("fb_a.try"))}</button>` : left == null && c && pid !== "firecrawl" ? `<button type="button" class="aip-link" data-aipout="${esc(pid)}">${esc(tr("aip_s.markout"))}</button>` : ""}</p>` : ""}</li>`;
}
/** A key another program set on this computer: said, and used only after a yes (py/studio/config.py computer_keys_ok). */
function foundKeys() {
  const c = aiView?.computerKeys; if (!c?.found?.length) return "";
  const names = c.found.map((id) => { const f = KEY_FIELDS.find(([k]) => k === id + "_key"); return f ? sdName(f[0], f[2]) : aipProv?.find?.((p) => p.id === id)?.name || id; });
  return `<div class="sheet st-found">${names.map((n) => sdTile(n)).join("")}<b>${esc(tr("sd.ckh", { n: names.join(", ") }))}${whyText(tr("sd.ckw"))}</b><label class="switch"><input type="checkbox" data-ckuse="1" ${c.used ? "checked" : ""}><span>${esc(tr(c.used ? "sd.ckon" : "sd.ckuse"))}</span></label></div>`;
}
function keysCards(x) {
  return `<section class="st-keys"><div class="sheet st-top"><h2>${ico("shield", "sm")}<span>${tr("key.h")}</span>${why("key.intro")}</h2>
      <span class="st-tiles">${x.known ? x.all.map(([k]) => `<i class="${keySet(k) ? "on" : ""}"></i>`).join("") : ""}</span><b class="count">${x.known ? `${x.ready}/${x.all.length}` : "–"}</b>${x.refused ? sdSign("bad", tr("ly_ks.st.refused", { n: x.refused })) : ""}
      <p class="credhead"><span class="meta">${creditsAt() ? tr("key.checked", { t: ago(new Date(creditsAt()).toISOString()) }) : aiCredits?.providers ? "" : aiCredits?.error ? esc(aiCredits.error) : tr("key.checking")}</span>
        <button data-credits="1" ${creditsBusy ? "disabled" : ""} data-kind="bring">${ico("refresh", "sm")}${tr(creditsBusy ? "key.checking" : "key.recheck")}</button></p>${aipMore(x.all)}</div>
    ${foundKeys()}<ul class="st-kgrid">${x.all.map((f) => keyCard(f, x)).join("")}</ul></section>`;
}

/* ---------- Spending limits: what is spent, what is left and where it stops ---------- */
function capsCards(caps, spent) {
  if (!aiView || aiView.unavailable) return `<section class="sheet st-card"><h2>${ico("shield", "sm")}<span>${tr("key.caps")}</span></h2>${sdSign("bad", tr("ly_ks.capsoff"))}</section>`;
  const box = (name, label, v, max, step) => `<label class="st-cap"><span>${ico("shield", "sm")}${esc(tr("sd.cap"))}</span><i>$</i><input name="${name}" type="number" min="0" max="${max}" required step="${step}" inputmode="decimal" value="${esc(v)}" aria-label="${esc(label)}"></label>`;
  const dial = (icon, title, used, cap, name, label, max, words) => { const tone = sdTone(used, cap);
    return `<div class="sheet st-card st-lid t-${tone}"><h2>${ico(icon, "sm")}<span>${esc(title)}</span>${sdSign(tone, tone === "bad" ? tr("sd.full") : tone === "wait" ? tr("sd.near") : tr("sd.under"))}</h2>
      <div class="st-tank" role="meter" aria-valuemin="0" aria-valuemax="${cap}" aria-valuenow="${used}" aria-label="${esc(title)}"><i style="height:${(100 * Math.min(1, cap > 0 ? used / cap : 1)).toFixed(1)}%"></i><p class="l"><b>${usd(Math.max(0, cap - used))}</b><span>${esc(tr("sd.left"))}</span></p><p class="u"><b>${usd(used)}</b><span>${esc(words)}</span></p></div>${box(name, label, cap, max, 1)}</div>`; };
  const per = [...(spent.perReel || [])].filter((r) => r.usd > 0).sort((a, b) => b.usd - a.usd), capR = caps.reel ?? 2, top = Math.max(capR, per[0]?.usd || 0, 0.01), dear = per[0];
  const rTone = sdTone(dear?.usd || 0, capR);
  const pic = (slug) => { const src = shCover(slug, 120); return src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : `<span class="vz-nopic">${ico("film")}</span>`; };
  const reel = `<div class="sheet st-card st-lid t-${rTone}"><h2>${ico("film", "sm")}<span>${esc(tr("sd.reel"))}</span>${dear ? sdSign(rTone === "bad" ? "wait" : "good", tr("sd.dear", { n: usd(dear.usd) })) : ""}</h2>
      <div class="st-cols" role="img" aria-label="${esc(dear ? tr("sd.dear", { n: usd(dear.usd) }) : tr("sd.nospend"))}"><u class="line" style="bottom:${(100 * capR / (top * 1.12)).toFixed(1)}%"><em>${usd(capR)}</em></u>${per.slice(0, 14).map((r) => `<i style="height:${(100 * r.usd / (top * 1.12)).toFixed(1)}%" class="${r.usd > capR ? "over" : ""}"></i>`).join("") || `<p>${esc(tr("sd.nospend"))}</p>`}</div>${box("ai_reel_cap_usd", tr("key.perreel"), capR, 100, 0.5)}</div>`;
  const show = per.slice(0, 7), rest = per.slice(7), restSum = rest.reduce((a, r) => a + r.usd, 0), big = Math.max(show[0]?.usd || 0, 0.01);
  const vids = show.map((r) => { const o = overview.reels.find((y) => y.slug === r.slug); return `<li><a href="${vzHref(r.slug)}"><span class="st-vp" aria-hidden="true">${pic(r.slug)}</span><b>${esc(o ? vxTitle(o) : r.slug)}</b></a>${sdBar(r.usd / big)}<em>${usd(r.usd)}</em></li>`; }).join("") + (rest.length ? `<li class="rest"><b>${esc(tr("sd.othern", { n: rest.length }))}</b><em>${usd(restSum)}</em></li>` : "");
  const svc = Object.entries(aiCredits?.providers || {}).map(([id, c]) => [id, c.spent?.total || 0]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]), sTop = svc[0]?.[1] || 1;
  const svcName = (id) => { const f = keyCount().all.find(([k]) => k === id + "_key"); return f ? sdName(f[0], f[2]) : id; };
  const ever = aiMonth?.ever, outside = aiMonth?.outsideLimit || 0, jobs = (aiMonth?.byCapability || []).filter((c) => c.usd > 0), jTop = jobs[0]?.usd || 1;
  const month = aiMonth?.month ? new Date(aiMonth.month + "-15").toLocaleDateString(vzL(), { month: "long" }) : tr("sd.byjob");
  const line = (icon, name, n, t) => `<li>${icon}<b>${esc(name)}</b>${sdBar(n / t)}<em>${usd(n)}</em></li>`;
  return `<form class="st-caps" data-capform="1" data-anchor="caps">
      <div class="st-lids">${dial("layers", tr("sd.tot"), spent.total ?? 0, caps.total ?? 20, "ai_total_cap_usd", tr("key.total"), 1000, tr("sd.spent"))}${dial("sun", tr("sd.day"), spent.today ?? 0, caps.daily ?? 2, "daily_usd_budget", tr("key.daily"), 500, tr("sd.today"))}${reel}</div>
      <p class="st-save"><span>${esc(tr("key.capshint"))}</span><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${tr("key.savecaps")}</button></p></form>
    <section class="sheet st-card st-went"><h2>${ico("wave", "sm")}<span>${esc(tr("sd.went"))}</span>${ever != null ? `<strong>${usd(ever)}</strong>` : ""}<a href="#/log/overview">${tr("key.seespend")} ›</a></h2>
      ${ever > 0 ? `<div class="st-split" role="img" aria-label="${esc(`${usd(ever - outside)} ${tr("sd.counted")}, ${usd(outside)} ${tr("sd.uncounted")}`)}"><i class="a" style="flex:${Math.max(1, Math.round(1e4 * (ever - outside)))}"></i>${outside > 0 ? `<i class="b" style="flex:${Math.round(1e4 * outside)}"></i>` : ""}</div><p class="st-key3"><span><i class="a"></i>${esc(tr("sd.counted"))} <b>${usd(ever - outside)}</b></span>${outside > 0 ? `<span><i class="b"></i>${esc(tr("sd.uncounted"))} <b>${usd(outside)}</b></span>` : ""}</p>` : ""}
      <div class="st-two"><div><h3>${ico("film", "sm")}${esc(tr("sd.byvid"))}</h3><ul class="st-rows v">${vids || `<li class="none">${esc(tr("sd.nospend"))}</li>`}</ul></div>
        <div><h3>${ico("shield", "sm")}${esc(tr("sd.bysvc"))}</h3><ul class="st-rows">${svc.length ? svc.map(([id, n]) => line(sdTile(svcName(id), "xs"), svcName(id), n, sTop)).join("") : `<li class="none">–</li>`}</ul>
          <h3>${ico("cal", "sm")}${esc(month)}</h3><ul class="st-rows">${jobs.length ? jobs.slice(0, 6).map((c) => line(`<span class="st-ic">${ico(WF_ICON[c.capability] || "sparkle", "sm")}</span>`, c.capability === "other" ? tr("d_cm.other") : capName(c.capability), c.usd, jTop)).join("") : `<li class="none">${aiMonth?.byCapability ? esc(tr("d_cm.none")) : "–"}</li>`}</ul></div></div></section>`;
}

/* ---------- AI helpers: what each does, seen ---------- */
/** A small before and after for each helper, drawn: nothing to load, nothing to translate. */
const SD_SCENE = {
  voice: [`<path d="M14 30h52M14 42h40M14 54h46"/>`, `<path class="f" d="M128 30h14l16-12v48l-16-12h-14z"/><path d="M168 32q8 10 0 20M178 24q16 18 0 36"/>`],
  music: [`<path d="M12 42h58"/>`, `<path d="M138 58V24l34-7v34"/><ellipse class="f" cx="131" cy="59" rx="8" ry="6"/><ellipse class="f" cx="165" cy="52" rx="8" ry="6"/>`],
  sfx: [`<path d="M12 42h58"/>`, `<path d="M120 42h6M132 30v24M140 20v44M148 34v16M156 14v56M164 26v32M172 36v12M180 42h6"/>`],
  upscale: [`<g opacity=".38" stroke-width="7"><path d="M12 62 32 30l14 20 10-12 14 24z"/></g>`, `<path class="f" d="M120 64 144 24l15 24 10-13 17 29z"/><path class="w" d="m138 34 6-10 7 11-7 4z"/>`],
  slowmo: [`<circle class="f" cx="18" cy="56" r="7"/><circle class="f" cx="64" cy="26" r="7"/>`, `<g class="f"><circle cx="122" cy="58" r="7" opacity=".25"/><circle cx="134" cy="48" r="7" opacity=".4"/><circle cx="146" cy="40" r="7" opacity=".55"/><circle cx="158" cy="33" r="7" opacity=".75"/><circle cx="172" cy="27" r="7"/></g>`],
  img2video: [`<rect x="14" y="20" width="52" height="44" rx="2"/><path d="m18 58 14-17 10 11 8-8 12 14"/>`, `<rect x="122" y="20" width="52" height="44" rx="2"/><path d="m126 58 14-17 10 11 8-8 12 14"/><path class="f" d="M176 8 192 17l-16 9z"/><path d="M128 11h40"/>`],
  "bg-cut": [`<path opacity=".45" d="M10 24 24 10M10 42 42 10M10 60 60 10M16 72 70 18M34 72l36-36M52 72l18-18"/><circle class="f" cx="40" cy="32" r="9"/><path class="f" d="M24 70q0-24 16-24t16 24z"/>`, `<circle class="f" cx="152" cy="32" r="9"/><path class="f" d="M136 70q0-24 16-24t16 24z"/><path stroke-dasharray="4 5" d="M122 14h60v58h-60z"/>`],
  llm: [`<path d="M14 62 46 26l10 9-32 36-12 3z"/>`, `<path stroke-width="7" d="M122 26h58"/><path d="M122 42h48M122 54h54M122 66h34"/>`],
  vision: [`<rect x="26" y="12" width="32" height="58" rx="3"/><path class="f" d="m37 32 12 9-12 9z"/>`, `<rect x="122" y="12" width="32" height="58" rx="3"/><path d="m164 24 5 5 9-10M164 44l5 5 9-10M166 60l12 12M178 60l-12 12"/>`],
};
/** What one video costs, a part a helper, the dearest first. */
function sdReelCost(v) {
  const paid = WF_CAPS.filter((c) => v.capabilities[c].on && v.capabilities[c].perReel?.usd > 0).sort((a, b) => v.capabilities[b].perReel.usd - v.capabilities[a].perReel.usd), price = (c) => v.capabilities[c].perReel.usd, sum = paid.reduce((a, c) => a + price(c), 0);
  return `<div class="st-sum"><strong>${sum > 0 ? usd(sum) : esc(tr("d_wf.free"))}</strong><span>${esc(tr("sd.one"))}</span><div class="st-stack" role="img" aria-label="${esc(paid.map((c) => `${capName(c)} ${usd(price(c))}`).join(", "))}">${paid.map((c) => `<i class="${v.capabilities[c].local ? "local" : "cloud"}" style="flex:${Math.round(1e5 * price(c))}" title="${esc(`${capName(c)} ${usd(price(c))}`)}">${price(c) / sum > 0.07 ? `${ico(WF_ICON[c], "sm")}<b>${usd(price(c))}</b>` : ""}</i>`).join("")}</div></div>`;
}
const sdScene = (cap) => `<svg class="st-scene" viewBox="0 0 198 84" aria-hidden="true">${SD_SCENE[cap][0]}<path class="go" d="M86 42h18m-7-7 7 7-7 7"/>${SD_SCENE[cap][1]}</svg>`;
function aiBlocksCard() {
  if (!wfView || Date.now() - (wfView.at || 0) > 120e3) loadWf();
  const v = wfView;
  if (!v) return "";
  if (v.error) return `<section class="sheet st-card" data-anchor="blocks"><h2>${ico("layers", "sm")}<span>${esc(tr("d_ab.h"))}</span></h2>${sdSign("bad", v.error)}</section>`;
  const on = WF_CAPS.filter((c) => v.capabilities[c].on), price = (cap) => v.capabilities[cap].perReel?.usd, top = Math.max(...WF_CAPS.map((c) => price(c) || 0), 0.0001);
  const card = (cap) => {
    const c = v.capabilities[cap], open = wfAbOpen === cap, pick = (c.choices || []).find((y) => y.provider === c.provider && y.model === c.model), model = c.modelLabel || pick?.label || "";
    const unit = c.perReel?.unitPrice != null && c.perReel?.unit ? `${usd(c.perReel.unitPrice)} / ${c.perReel.unit}` : "";
    return `<li class="ab st-help ${c.on ? (c.local ? "k-local" : "k-cloud") : "k-off"}${open ? " open" : ""}">
      <div class="st-sc">${sdScene(cap)}${c.on && c.provider ? sdWhere(c.local) : c.on ? "" : sdSign("none", tr("d_wf.skipped"))}</div>
      <div class="st-hb"><h3>${esc(capName(cap))}${whyText(`${tr("d_wf.w." + cap)}${model ? ` ${model}.` : ""}${unit ? ` ${unit}.` : ""}`)}<button type="button" class="ab-sw${c.on ? " on" : ""}" role="switch" aria-checked="${c.on}" data-wfon="${cap}" ${wfBusy ? "disabled" : ""} aria-label="${esc(capName(cap))}"><i aria-hidden="true"></i><span>${esc(tr(c.on ? "d_wf.on" : "d_wf.off"))}</span></button></h3>
      <p class="st-cost">${sdBar(c.on ? (price(cap) || 0) / top : 0)}<b>${c.on ? esc(wfCost(price(cap), false)) : "–"}</b></p>
      <p class="st-svc">${c.provider ? `${sdTile(c.provider === "own" ? "me" : c.providerName, "xs")}<b>${esc(c.provider === "own" ? tr("d_wf.ownname") : c.providerName)}</b>` : `<b>${esc(tr("d_wf.noservice"))}</b>`}
        ${c.provider && c.provider !== "own" ? (c.hasKey ? "" : `<a class="st-sign t-wait" href="#/keys/keys" data-aipkey="${esc(c.provider)}">${ico("alert", "sm")}${esc(tr("aip_s.addkey"))} ›</a>`) + (aipState(c.provider) !== "ok" ? sdSign("bad", tr("fb_a.h." + aipState(c.provider))) : "") : ""}
        <button type="button" data-abopen="${cap}" aria-expanded="${open}" data-kind="open">${esc(tr(open ? "d_wf.hide" : "d_wf.change"))}</button></p></div></li>${open ? `<li class="sheet st-choices"><h3>${ico(WF_ICON[cap], "sm")}${esc(tr("d_wf.choose", { c: capName(cap) }))}</h3>${wfChoices(cap)}</li>` : ""}`;
  };
  return `<section class="st-blocks" data-anchor="blocks"><div class="sheet st-top"><h2>${ico("layers", "sm")}<span>${esc(tr("d_ab.h"))}</span>${why("d_ab.lead")}</h2><b class="count">${on.length}/${WF_CAPS.length}</b>
      ${sdReelCost(v)}
      <p class="st-acts">${ftShown("workflow") ? `<a class="btn" href="#/workflow" data-kind="open">${ico("flow", "sm")}${esc(tr("d_ab.open"))}</a>` : ""}<a class="btn" href="#/keys/fallback" data-kind="open">${ico("refresh", "sm")}${esc(tr("ly_ks.t.fallback"))}</a></p></div>
    ${aipOutBanner()}<ul class="st-hgrid">${WF_CAPS.map(card).join("")}</ul>${wfRejected()}</section>`;
}

/* ---------- When one is down: the services' health, and who steps in ---------- */
function fbCard() {
  if (!fbView || Date.now() - fbAt > 60e3) loadFb();
  if (!fbView) return "";
  if (fbView.error) return `<section class="sheet st-card" data-anchor="fallback"><h2>${ico("refresh", "sm")}<span>${esc(tr("fb_a.card"))}</span></h2>${sdSign("bad", fbView.error)}</section>`;
  const s = fbView.settings || {}, provs = fbView.providers || [], rises = [1.25, 1.5, 2, 3, 5];
  if (!rises.includes(s.maxRise)) rises.push(s.maxRise), rises.sort((a, b) => a - b);
  const nokeyOf = (p) => p?.hasKey === false;  // a service nobody has added is not "OK"
  const prov = (p) => {
    const bad = p.state !== "ok", when = !bad ? "" : p.state === "auth" ? tr("fb_a.keyfix") : p.until ? tr("fb_a.until", { t: fbWhen(p.until) }) : "";
    return `<li class="sheet st-prov t-${bad ? "bad" : nokeyOf(p) ? "none" : "good"}"><div class="st-khead">${sdTile(p.name)}<b>${esc(p.name)}</b></div>${!bad && nokeyOf(p) ? sdSign("none", tr("key.missing")) : sdSign(bad ? "bad" : "good", `${tr("fb_a.h." + p.state)}${when ? ` · ${when}` : ""}`)}
      <span class="st-uses">${p.caps.map((c) => `<span title="${esc(capName(c))}">${ico(WF_ICON[c], "sm")}<em class="sr">${esc(capName(c))}</em></span>`).join("")}</span>
      <p class="st-acts">${bad && p.message ? `<details class="fb-why"><summary>${esc(tr("fb_a.why"))}</summary><span class="meta">${esc(p.message)}</span></details>` : ""}${bad ? `<button type="button" data-fbtry="${esc(p.id)}" ${fbBusy ? "disabled" : ""} data-kind="bring">${ico("refresh", "sm")}${esc(tr("fb_a.try"))}</button>` : ""}${bad && p.billing ? `<a class="btn" href="${escUrl(p.billing)}" target="_blank" rel="noopener" data-kind="open">${esc(p.state === "out_of_credit" ? tr("fb_a.topup") : tr("d_wf.keys"))} ↗</a>` : ""}${!bad && p.hasKey && p.caps.length ? `<button type="button" class="aip-link" data-aipout="${esc(p.id)}" ${fbBusy ? "disabled" : ""}>${esc(tr("aip_s.markout"))}</button>` : ""}</p></li>`;
  };
  const step = (name, n, cls, label = "") => `<span class="st-step ${cls}">${label ? `<small>${esc(label)}</small>` : ""}${sdTile(name, "xs")}<b>${esc(name)}</b><em>${n == null ? "–" : usd(n)}</em></span>`;
  const chain = (cap) => {
    const f = fbView.capabilities?.[cap], c = wfView?.capabilities?.[cap]; if (!f) return "";
    const ready = (f.chain || []).filter((x) => x.hasKey && !x.skip), seen = new Set(), able = ready.filter((x) => !seen.has(x.provider) && seen.add(x.provider)).slice(0, 3), nokey = new Set((f.chain || []).filter((x) => !x.hasKey).map((x) => x.provider)).size;
    const first = c?.provider === "own" ? tr("d_wf.ownname") : c?.providerName || f.providerName || (f.provider ? fbName(f.provider) : ""), down = c?.provider && aipState(c.provider) !== "ok";
    return `<li class="${f.auto && s.on ? "" : "stop"}"><span class="st-ic" aria-hidden="true">${ico(WF_ICON[cap], "sm")}</span><b>${esc(capName(cap))}</b><div class="st-chain">${first ? step(first, c?.perReel?.usd, down ? "down" : nokeyOf(provs.find((p) => p.id === c?.provider)) ? "nokey" : "one") : `<span class="st-unk">–</span>`}
      ${able.length ? able.map((x) => `<i class="st-arrow" aria-hidden="true"></i>${step(x.providerName, x.perReel, f.using?.provider === x.provider ? "one" : "")}`).join("") : `<i class="st-arrow no" aria-hidden="true"></i>${sdSign("wait", tr("sd.nobody"))}`}</div>
      <span class="st-tail">${nokey ? `<small>${esc(tr("sd.nokeyn", { n: nokey }))}</small>` : ""}${f.auto || !s.on ? "" : sdSign("none", tr("sd.autooff"))}${ftShown("workflow") ? `<button type="button" class="icon" data-stcap="${cap}" aria-label="${esc(`${tr("sd.pickorder")}: ${capName(cap)}`)}" title="${esc(tr("sd.pickorder"))}" data-kind="open">${ico("flow", "sm")}</button>` : ""}</span></li>`;
  };
  return `<section class="st-fall" data-anchor="fallback"><div class="sheet st-top"><h2>${ico("refresh", "sm")}<span>${esc(tr("fb_a.card"))}</span></h2>
      <button type="button" class="ab-sw${s.on ? " on" : ""}" role="switch" aria-checked="${!!s.on}" aria-label="${esc(tr("fb_a.master"))}" data-fbmaster="1" ${fbBusy ? "disabled" : ""}><i aria-hidden="true"></i><span>${esc(tr(s.on ? "d_wf.on" : "d_wf.off"))}</span></button><span class="st-lbl">${esc(tr("fb_a.master"))}${why("fb_a.masterd")}</span>
      <label class="st-rise" for="fbRise">${esc(tr("fb_a.rise"))} <select id="fbRise" data-fbrise="1" ${fbBusy || !s.on ? "disabled" : ""}>${rises.map((r) => `<option value="${r}"${r === s.maxRise ? " selected" : ""}>${esc(tr("fb_a.risex", { n: r }))}</option>`).join("")}</select></label>${why("fb_a.riseh")}</div>
    ${provs.length ? `<ul class="st-provs" aria-label="${esc(tr("fb_a.health"))}">${provs.map(prov).join("")}</ul>` : `<div class="sheet st-card">${sdSign("wait", tr("fb_a.nohealth"))}</div>`}
    <section class="sheet st-card st-chains"><h2>${ico("flow", "sm")}<span>${esc(tr("sd.chain"))}</span></h2><ul>${WF_CAPS.map(chain).join("")}</ul></section></section>`;
}
document.addEventListener("click", (e) => {  // the order of one helper's backups is changed on its block on the map
  const b = e.target.closest?.("[data-stcap]"); if (!b) return;
  wfOpen = b.dataset.stcap; location.hash = "#/workflow";
});

/* ---------- Your own model: who writes now, and the servers it may be ---------- */
const sdLocalUrl = (u) => /^https?:\/\/(127\.|localhost|192\.168\.|10\.|\[::1\])/i.test(u || "");
function ownLlmCard() {
  if (llmPresets === null) { llmPresets = undefined; api("/api/ai/llm").then((v) => { llmPresets = v || { presets: [] }; if (page === "keys") renderHome(true); }).catch(() => { llmPresets = { presets: [] }; }); }
  const cur = aiView?.ownLlm || llmPresets?.ownLlm || null, ps = llmPresets?.presets || [], c = wfView?.capabilities?.llm;
  if (!wfView) loadWf();
  const local = cur ? sdLocalUrl(cur.url) : !!c?.local, who = cur ? cur.model : c?.providerName || "", known = cur || wfView;
  const scene = `<svg class="st-llm" viewBox="0 0 420 190" aria-hidden="true"><g class="pc"><rect x="14" y="36" width="132" height="92" rx="4"/><path d="M58 152h44M80 128v24M34 62h62M34 80h86M34 98h44"/></g><path class="way" d="M164 82h92"/>${local ? `<g class="srv"><rect x="276" y="34" width="120" height="44" rx="4"/><rect x="276" y="88" width="120" height="44" rx="4"/><path d="M292 56h40M292 110h40"/><circle class="f" cx="378" cy="56" r="5"/><circle class="f" cx="378" cy="110" r="5"/></g>` : `<path class="cl" d="M304 130a32 32 0 0 1-4-64 44 44 0 0 1 84-8 36 36 0 0 1-6 72z"/>`}</svg>`;
  return `<section class="st-own ${!known ? "" : !who ? "no" : local ? "local" : "cloud"}" data-anchor="llm"><div class="st-stage"><h2>${esc(tr("sd.llmnow"))}${whyText(`${tr("llm.lead")} ${tr("llm.what")}`)}</h2><p class="st-who"><b>${esc(!known ? "–" : who || tr("sd.llmnone"))}</b>${known && who ? sdWhere(local) : ""}</p>${cur ? `<p class="st-url">${esc(cur.url)}${cur.visionModel ? `<br>${esc(tr("llm.vision", { m: cur.visionModel }))}` : ""}</p>` : ""}${scene}
      <ul class="st-jobs">${[["type", "sd.llmlines"], ["bulb", "sd.llmideas"], ["film", "sd.llmpics"]].map(([i, k]) => `<li>${ico(i, "sm")}${esc(tr(k))}</li>`).join("")}</ul></div>
    <div class="sheet st-card"><h2>${ico("plus", "sm")}<span>${esc(tr("sd.llmpick"))}</span></h2><div class="st-pres" role="group" aria-label="${esc(tr("llm.preset"))}">${ps.length ? ps.map((p, i) => `<button type="button" data-llmpreset="${i}" data-kind="do" class="${sdLocalUrl(p.base_url) ? "local" : "cloud"}${cur?.url === p.base_url ? " on" : ""}">${sdTile(p.name)}<b>${esc(p.name.replace(/\s*\(.*$/, ""))}</b>${sdWhere(sdLocalUrl(p.base_url))}</button>`).join("") : `<span class="skel"></span>`}</div>
      <h3>${esc(tr("sd.llmform"))}</h3>
      <form class="st-form" data-llmform="1">
      <label class="wide"><span>${tr("llm.url")}</span><input name="base_url" type="url" spellcheck="false" autocomplete="off" placeholder="http://127.0.0.1:11434/v1" value="${esc(cur?.url || "")}"></label>
      <label><span>${tr("llm.model")}</span><input name="model" spellcheck="false" autocomplete="off" placeholder="qwen3:8b" value="${esc(cur?.model || "")}"></label>
      <label><span>${tr("llm.vmodel")}</span><input name="vision_model" spellcheck="false" autocomplete="off" placeholder="qwen3-vl:8b" value="${esc(cur?.visionModel || "")}"></label>
      <label class="wide"><span>${tr(cur?.hasKey ? "llm.keykeep" : "llm.key")}</span><input name="api_key" type="password" autocomplete="off" spellcheck="false"></label>
      <p class="st-acts wide"><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${tr("llm.save")}</button>${cur ? `<button type="button" class="linkish" data-llmoff="1" data-kind="drop">${ico("x", "sm")}${tr("llm.off")}</button>` : ""}<a class="st-doc" href="https://github.com/kensaurus/lazycow-studio/blob/main/docs/architecture.md" target="_blank" rel="noopener">${tr("llm.docs")} ↗</a></p></form>
    ${llmMsg ? `<p class="${llmMsg.ok ? "okline" : "bad"}">${ico(llmMsg.ok ? "check" : "alert", "sm")} ${esc(llmMsg.text)}</p>` : ""}</div></section>`;
}
document.addEventListener("click", (e) => {
  const s = e.target.closest?.("[data-llmpreset]"); if (!s) return;
  const p = llmPresets?.presets?.[+s.dataset.llmpreset], f = document.querySelector("[data-llmform]"); if (!p || !f) return;
  f.base_url.value = p.base_url; f.model.value = p.model || ""; f.vision_model.value = p.vision_model || "";
  (p.model ? f.base_url : f.model).focus();
});

/* ---------- This project: its post, its place, its words ---------- */
/** The home place on the map the studio already keeps (the same tiles as Footage › Where). */
function sdMap(place) {
  const W = 960, H = 900;  // wider than the card ever is: the middle of it shows
  let z = 15; const rr = (k) => (place.radiusKm * 1000 * 2 ** k) / (156543.034 * Math.cos((place.lat * Math.PI) / 180));
  while (z > GEO_ZMIN && rr(z) > 190) z--;
  const [cx, cy] = geoPx(place.lat, place.lon, z), ox = cx - W / 2, oy = cy - H / 2, n = 2 ** z; let tiles = "";
  for (let ty = Math.floor(oy / GEO_T); ty <= Math.floor((oy + H) / GEO_T); ty++) for (let tx = Math.floor(ox / GEO_T); tx <= Math.floor((ox + W) / GEO_T); tx++) if (ty >= 0 && ty < n) tiles += `<img src="/api/tiles/${z}/${((tx % n) + n) % n}/${ty}.png" alt="" draggable="false" decoding="async" data-hidemissing="1" style="left:${Math.round(tx * GEO_T - ox)}px;top:${Math.round(ty * GEO_T - oy)}px">`;
  return `<div class="st-map" role="img" aria-label="${esc(tr("sd.km", { n: place.radiusKm }))}"><div style="width:${W}px;height:${H}px">${tiles}<svg viewBox="0 0 ${W} ${H}"><circle cx="${W / 2}" cy="${H / 2}" r="${rr(z).toFixed(1)}"/><circle class="f" cx="${W / 2}" cy="${H / 2}" r="6"/></svg></div><small>© OpenStreetMap</small></div>`;
}
function sdPost(b) {
  const r = overview.reels.filter((x) => !x.house && x.rendered && x.hook && x.status === "approved").sort((a, c) => (c.updated || 0) - (a.updated || 0))[0] || overview.reels.find((x) => !x.house && x.hook);
  const pic = r ? `<img src="${esc(shCover(r.slug, 480))}" alt="" decoding="async">` : `<span class="vz-nopic">${ico("film")}</span>`, name = b.name || WORKSPACE || "";
  return `<div class="st-mock"><div class="st-who2"><i aria-hidden="true">${esc([...name][0] || "?")}</i><p><b data-stp="name">${esc(name)}</b><span data-stp="handle">${esc(b.handle || "–")}</span></p></div>
    <div class="st-vid">${pic}<span aria-hidden="true">${ico("play")}</span></div>
    <p class="st-cap2"><b>${esc(r ? vxTitle(r) : tr("sd.yourvideo"))}</b><span class="lk" data-stp="link">${esc(b.link || "–")}</span><span class="tg" data-stp="tags">${esc((b.tags || []).join(" ") || "–")}</span></p></div>`;
}
document.addEventListener("input", (e) => {  // the post changes as it is typed
  const f = e.target.closest?.("[data-brandform]"); if (!f) return;
  const t = document.querySelector(`.st-mock [data-stp="${CSS.escape(e.target.name || "-")}"]`); if (t) t.textContent = e.target.value.trim() || "–";
});
function brandCard() {
  if (!brandView) { api("/api/brand").then((b) => { brandView = b; if (page === "keys") renderHome(true); }).catch(() => {}); return ""; }
  const b = brandView, place = b.place, banned = b.rules?.banned || [];
  const look = sdCard("st-post", "send", tr("sd.post"), b.editable ? why("br.lead") : why("br.fixed", { n: b.name }), sdPost(b));
  const map = sdCard("st-place", "pin", tr("sd.homeh"), place ? `<a href="https://www.google.com/maps?q=${encodeURIComponent(`${place.lat},${place.lon}`)}" target="_blank" rel="noopener" title="${esc(`${place.lat}, ${place.lon}`)}">${tr("br.map")} ↗</a>` : "", place ? `${sdMap(place)}<p class="st-num s"><b>${esc(place.radiusKm)} km</b><span>${esc(tr("br.km").replace(/\s*[（(].*$/, ""))}</span></p>` : `<p class="st-say2">${ico("globe", "sm")} ${esc(tr("sd.anyplace"))}</p>`);
  const words = banned.length || b.rules?.noPrices ? sdCard("st-never", "mute", tr("sd.never"), "", `<ul class="st-ban">${b.rules?.noPrices ? `<li class="p">${ico("x", "sm")}${esc(tr("sd.noprice"))}</li>` : ""}${banned.slice(0, 40).map((w) => `<li><s>${esc(w)}</s></li>`).join("")}</ul>`) : "";
  if (!b.editable) return `<div class="st-brand" data-anchor="brand"><div class="st-side">${look}${words}</div><div class="st-side">${map}${shSetHtml()}</div></div>`;
  const form = sdCard("st-edit", "user", tr("br.h"), "", `<form class="st-form" data-brandform="1">
      <label><span>${tr("br.name")}</span><input name="name" maxlength="60" value="${esc(b.name || "")}"></label>
      <label><span>${tr("br.nameen")}</span><input name="nameEn" maxlength="60" value="${esc(b.nameEn || "")}"></label>
      <label class="wide"><span>${tr("br.about")}</span><input name="about" maxlength="160" value="${esc(b.about || "")}"></label>
      <label><span>${tr("br.handle")}</span><input name="handle" maxlength="41" placeholder="@yourname" value="${esc(b.handle || "")}"></label>
      <label><span>${tr("br.link")}</span><input name="link" type="url" placeholder="https://" value="${esc(b.link || "")}"></label>
      <label class="wide"><span>${tr("br.tags")}</span><input name="tags" placeholder="#yourbrand" value="${esc((b.tags || []).join(" "))}"></label>
      <fieldset class="wide"><legend>${tr("br.place")}</legend>
        <label class="chk wide"><input type="checkbox" name="anywhere" ${place ? "" : "checked"}> ${tr("br.anywhere")}</label>
        <label><span>${tr("br.lat")}</span><input name="lat" inputmode="decimal" value="${esc(place?.lat ?? "")}"></label>
        <label><span>${tr("br.lon")}</span><input name="lon" inputmode="decimal" value="${esc(place?.lon ?? "")}"></label>
        <label><span>${tr("br.km")}</span><input name="radiusKm" type="number" min="0.1" step="0.1" value="${esc(place?.radiusKm ?? 2)}"></label></fieldset>
      <label class="wide"><span>${tr("br.banned")}</span><textarea name="banned" rows="3" placeholder="${esc(tr("br.bannedph"))}">${esc(banned.join("\n"))}</textarea></label>
      <label class="chk wide"><input type="checkbox" name="noPrices" ${b.rules?.noPrices ? "checked" : ""}> ${tr("br.noprices")}</label>
      <p class="st-acts wide"><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${tr("br.save")}</button>${brandMsg ? `<span class="${brandMsg.ok ? "okline" : "bad"}">${ico(brandMsg.ok ? "check" : "alert", "sm")} ${esc(brandMsg.key ? tr(brandMsg.key) : brandMsg.text)}</span>` : ""}</p></form>`);
  return `<div class="st-brand edit" data-anchor="brand">${look}<div class="st-side">${form}${place ? map : ""}${shSetHtml()}</div></div>`;
}

/* ---------- Chrome link and the Google account: what is joined to what ---------- */
/** A box on the line. tone good, wait, bad or none; the stroke after a box that is not good is broken. */
const sdNode = (pic, name, tone, word, sub = "") => `<li class="st-node t-${tone}"><span class="st-npic" aria-hidden="true">${pic}</span><b>${esc(name)}</b>${sdSign(tone, word)}${sub ? `<small>${sub}</small>` : ""}</li>`;
function chromeLinkCard() {
  if (!helperView) { api("/api/helper").then((h) => { helperView = h; if (page === "keys") renderHome(true); }).catch(() => {}); return ""; }
  const b = helperView.browser || {};
  if (b.mode !== "extension") return "";
  const tone = b.connected ? "good" : b.pending ? "none" : "wait", ins = helperView.signins || {};
  const nets = netsInUse().filter((n) => n in ins || helperMay(n)), site = (n) => { const s = ins[n]; return `<li class="t-${s === true ? "good" : s === false ? "wait" : "none"}">${netLogo(chOf(n))}<b>${esc(NET_NAME[n] || n)}</b>${sdSign(s === true ? "good" : s === false ? "wait" : "none", tr(s === true ? "sd.in" : s === false ? "sd.notin" : "sd.cant"))}</li>`; };
  return `<div class="st-link chromelink"><section class="st-stage ${tone}"><h2>${esc(tr(b.connected ? "cl.on" : b.pending ? "cl.wait" : "cl.off"))}${whyText(b.autoConnect ? tr("cl.auto") : tr("cl.manual"))}</h2>
      <ol class="st-line">${sdNode(`<img src="/favicon.svg" alt="">`, tr("sd.studio"), "good", tr("sd.ok"))}${sdNode(ico("globe"), tr("sd.chrome"), tone, tr(b.connected ? "ly_ks.st.linked" : b.pending ? "cl.wait" : "cl.off"))}</ol>
      ${b.connected ? "" : `<p class="st-acts">${b.autoConnect ? "" : `<button type="button" class="primary big" data-clclip="1" data-kind="do">${ico("check", "sm")}${tr("cl.clip")}</button>${why("cl.cliphint")}`}<button type="button" data-chromeconnect="1" data-kind="bring">${ico("link", "sm")}${tr("acc.chrome.go")}</button></p>`}${b.error && !b.connected ? `<p>${sdSign("bad", b.error)}</p>` : ""}</section>
    ${sdCard("st-sites", "send", tr("sd.sites"), why("p30_cl.may"), nets.length ? `<ul>${nets.map(site).join("")}</ul>` : `<p class="st-say2">–</p>`)}
    ${sdCard("st-clkey", "shield", tr("sd.key"), b.autoConnect ? sdSign("good", tr("sd.keyon")) : sdSign("wait", tr("key.missing")), `<form class="st-form" data-clform="1"><label class="wide"><span>${tr(b.autoConnect ? "cl.replace" : "cl.paste")}</span><input name="token" type="password" autocomplete="off" spellcheck="false" placeholder="${esc(tr("cl.ph"))}"></label>
      <p class="st-acts wide"><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${tr("key.save")}</button>${b.autoConnect ? `<button type="button" class="linkish" data-cloff="1" data-kind="drop">${ico("x", "sm")}${tr("key.remove")}</button>` : ""}${b.connected || b.autoConnect ? `<button type="button" data-clunlink="1" data-kind="drop">${ico("x", "sm")}${esc(tr("p30_cl.unlink"))}</button>${why("p30_cl.unlinkhint")}` : ""}</p></form>`)}
    ${sdCard("st-late", "clock", tr("sd.lately"), "", clRecentHtml())}</div>`;
}
function ytGoogleCard() {
  const known = yt.appInfo !== undefined, a = yt.appInfo || {}, hint = lsGet("lc.yt.hint", ""), brand = /@pages\.plusgoogle\.com$/.test(yt.account || "");
  if (!known) return "";  // the studio has not said yet: nothing is called missing
  const share = a.set ? (a.source === "studio" ? sdSign("good", tr("ytg.fromstudio")) : `${a.shared ? sdSign("good", tr("sd.shared")) : ""}<button type="button" data-ytshare="${a.shared ? "0" : "1"}" data-kind="do">${ico("link", "sm")}${tr(a.shared ? "ytg.unshare" : "ytg.share")}</button>${why(a.shared ? "ytg.sharedon" : "ytg.sharewhy")}`) : "";
  const who = brand ? tr("ytg.brand") : yt.account || tr("ytg.unknown");
  const own = `${hxGoogleWay()}
      <p class="st-acts"><label class="st-file">${ico("folder", "sm")}<span>${tr("ytg.pick")}</span><input type="file" accept=".json,application/json" data-ytapp="1"></label>${a.set && a.source === "file" ? `<button type="button" class="linkish" data-ytforget="1" data-kind="drop">${ico("x", "sm")}${tr("ytg.forget")}</button>` : ""}</p>`;
  return `<div class="st-link ytg" data-anchor="google"><section class="st-stage ${yt.connected ? "good" : "wait"}"><h2>${yt.connected ? tr("ytg.where", { c: esc(yt.channel?.title || "?"), h: esc(yt.channel?.handle || "") }) : tr(a.set ? "ytg.notyet" : "ytg.noappyet")}</h2>
      <ol class="st-line">${sdNode(ico("layers"), tr("sd.gapp"), a.set ? "good" : "wait", a.set ? a.project || "?" : tr("key.missing"), a.set ? esc([a.type === "desktop" ? tr("ytg.desktop") : a.type || "", a.projectNumber].filter(Boolean).join(" · ")) : "")}
        ${sdNode(ico("user"), tr("sd.gacc"), yt.connected ? "good" : "wait", yt.connected ? who : tr("acc.not"))}
        ${sdNode(netLogo("youtube"), tr("sd.gchan"), yt.connected ? "good" : "wait", yt.connected ? yt.channel?.title || "–" : tr("acc.not"), yt.connected ? esc(yt.channel?.handle || "") : "")}</ol>
      <p class="st-acts">${yt.connected ? sdSign(yt.analytics ? "good" : "wait", tr(yt.analytics ? "sd.numbers" : "sd.nonumbers")) + (yt.analytics ? "" : whyText(tr("ytg.off"))) : ""}${share}</p></section>
    ${sdCard("st-gacc", "user", yt.connected ? tr("sd.switchacc") : tr("yt.connect"), why("ytg.chooser"), `<form class="st-form" data-ytconnect="1"><label class="wide"><span>${tr("ytg.which")}</span><input name="hint" type="email" placeholder="name@gmail.com" value="${esc(hint)}" autocomplete="email"></label>
      <p class="st-acts wide"><button class="primary" type="submit" ${a.set ? "" : "disabled"} data-kind="bring">${ico("link", "sm")}${tr(yt.connected ? "ytg.switch" : "yt.connect")}</button>${yt.connected ? `<button type="button" data-ytoff="1" data-kind="drop">${ico("x", "sm")}${tr("acc.disconnect")}</button>` : ""}</p></form>`)}
    ${ytOthersHtml()}
    ${sdCard("st-gown ytown", "layers", tr("sd.own"), a.set ? sdSign("good", a.project || tr("sd.ok")) : sdSign("wait", tr("key.missing")), own)}</div>`;
}
/* More YouTube accounts beside the main one (Long videos can upload to any of them). */
function ytOthersHtml() {
  if (ytAccounts == null) loadYtAccounts();
  const others = (ytAccounts || []).filter((x) => x.id !== "main");
  return sdCard("st-gmore", "users", tr("sd.more"), why("ytg.noothers"), `${others.length ? `<ul class="st-chans">${others.map((x) => `<li>${netLogo("youtube", "sm")}<b>${esc(acctName(x))}</b><small>${esc(x.email || "")}</small><button type="button" data-ytoffacct="${esc(x.id)}" data-kind="drop">${ico("x", "sm")}${tr("acc.disconnect")}</button></li>`).join("")}</ul>` : `<p class="st-say2">${ytAccounts == null ? "–" : esc(tr("d_wf.ownnone"))}</p>`}
    <p class="st-acts"><a class="btn" href="/api/youtube/connect?account=new" data-kind="bring">${ico("plus", "sm")}${tr("vyt.another")}</a></p>`);
}

/* ---------- This studio: how it moves and its colours, shown ---------- */
function motionCard() {
  const p = moPref(), t = themePref(), dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const pick = (kind, v, on, pic, name, note) => `<label class="st-opt${on ? " on" : ""}"><input type="radio" name="studio-${kind}" value="${v}" data-${kind}pick ${on ? "checked" : ""}>${pic}<b>${esc(name)}${whyText(note)}</b></label>`;
  const wires = (still) => `<svg class="st-mov${still ? " still" : ""}" viewBox="0 0 220 120" aria-hidden="true"><path d="M44 60C90 60 90 26 138 26M44 60C90 60 90 94 138 94"/><path class="run" d="M44 60C90 60 90 26 138 26M44 60C90 60 90 94 138 94"/><rect x="14" y="44" width="32" height="32" rx="3"/><rect class="b" x="138" y="10" width="62" height="32" rx="3"/><rect class="c" x="138" y="78" width="62" height="32" rx="3"/></svg>`;
  const win = (d, half = false) => `<svg class="st-win" viewBox="0 0 220 300" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${[[d, 0, 220], ...(half ? [[!d, 110, 110]] : [])].map(([k, x, w]) => `<svg x="${x}" width="${w}" height="300" viewBox="${x} 0 ${w} 300"><path fill="${k ? "#191917" : "#f1dfb4"}" d="M0 0h220v300H0z"/><path fill="#111" d="M0 0h220v18H0z"/><path fill="#ffd23f" d="M8 5h22v8H8z"/><path fill="${k ? "#2b2b27" : "#fff"}" d="M14 30h90v74H14zM116 30h90v32h-90zM116 72h90v32h-90zM14 114h192v70H14zM14 194h90v92H14zM116 194h90v92h-90z"/><path fill="${k ? "#f4f2e6" : "#111"}" d="M22 40h54v8H22zM124 40h44v7h-44zM124 82h60v7h-60zM22 124h88v8H22zM22 204h46v7H22zM124 204h58v7h-58z"/><path fill="#ff9eb8" d="M22 142h120v10H22z"/><path fill="#c0a8ff" d="M22 160h84v10H22zM124 222h30v54h-30z"/><path fill="#ffd23f" d="M164 246h30v30h-30zM22 222h74v8H22z"/><path fill="#6fdc8c" d="M22 88h40v8H22z"/><path fill="#7cc4ff" d="M124 52h30v5h-30z"/></svg>`).join("")}</svg>`;
  return `<div class="st-looks">${sdCard("st-mot", "wave", tr("sd.move"), sdSign("none", tr(moCalm() ? "mo.nowstill" : "mo.nowmoving")), `<div class="st-opts" role="radiogroup" aria-label="${esc(tr("mo.label"))}">${["auto", "on", "reduced"].map((v) => pick("motion", v, p === v, wires(v === "reduced" || (v === "auto" && moSys())), tr("mo." + v), `${tr("mo." + v + "d")}${v === "auto" ? ` ${tr(moSys() ? "mo.sysreduce" : "mo.sysfull")}` : ""}`)).join("")}</div>`, `data-anchor="motion"`)}
    ${sdCard("st-thm", "sun", tr("sd.colour"), sdSign("none", tr(themeDark() ? "d_th.nowdark" : "d_th.nowlight")), `<div class="st-opts" role="radiogroup" aria-label="${esc(tr("d_th.label"))}">${[["auto", win(dark, true)], ["light", win(false)], ["dark", win(true)]].map(([v, pic]) => pick("theme", v, t === v, pic, tr("d_th." + v), `${tr("d_th." + v + "d")}${v === "auto" ? ` ${tr(dark ? "d_th.sysdark" : "d_th.syslight")}` : ""}`)).join("")}</div>`, `data-anchor="theme"`)}</div>`;
}

/* ---------- About and usage: the pages in their steps' colours ---------- */
function aboutUsageCard() {
  const rows = Object.entries(uiUsage).filter(([, c]) => c?.n).sort((a, b) => b[1].n - a[1].n), sec = (id) => FEATURES[id.split(":")[0]]?.sec || "today";
  const name = (id) => { const [f, act] = id.split(":"); return act ? tr(`uix.act.${act}`) : ftName(f); };
  const by = {}; for (const [id, c] of rows) if (!id.includes(":")) by[sec(id)] = (by[sec(id)] || 0) + c.n;
  const steps = ["today", ...STEPS, "settings"].filter((s) => by[s]), all = steps.reduce((a, s) => a + by[s], 0), top = rows[0]?.[1].n || 1;
  const label = (s) => tr("nav." + s);
  return `<div class="st-about" data-anchor="about"><section class="st-poster"><img src="/favicon.svg" alt="" width="120" height="120"><div><h2>Lazycow Studio</h2><p class="st-num"><b>${about?.version ? `v${esc(about.version)}` : "–"}</b><span>${about?.build ? `build ${esc(about.build)}` : ""}</span></p><p class="st-acts"><button type="button" data-about="1" data-kind="open">${ico("info", "sm")}${esc(tr("uix.credits"))}</button></p></div></section>
    ${setupReportHtml()}
    ${sdCard("st-use", "wave", tr("sd.opened"), why("mt.private"), rows.length ? `<div class="st-stack big" role="img" aria-label="${esc(steps.map((s) => `${label(s)} ${by[s]}`).join(", "))}">${steps.map((s) => `<i class="s-${s}" style="flex:${by[s]}">${by[s] / all > 0.07 ? `<b>${esc(label(s))}</b><em>${Math.round((100 * by[s]) / all)}%</em>` : ""}</i>`).join("")}</div>
      <ul class="st-urows">${rows.slice(0, 16).map(([id, c]) => `<li><b>${esc(name(id))}</b><i class="st-bar s-${sec(id)}" aria-hidden="true"><u style="width:${((100 * c.n) / top).toFixed(1)}%"></u></i><em>${vzN(c.n)}</em><small>${esc(uiAgo(c.last))}</small></li>`).join("")}</ul>` : `<p class="st-say2">${esc(tr("uix.usagenone"))}</p>`)}</div>`;
}
