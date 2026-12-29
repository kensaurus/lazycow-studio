/* ---------- Settings › Overview (#/setup, docs/journey.md) ----------
   The owner, 25 Dec 2026: "rethink logically what the user does first? configuration page?". What a person sets up was a
   small gear at the end of the menu, a chip, a ten-step window and five pages. Now it is the first place of the menu and one
   page: six cards in the order a person needs them, each with how it stands now and the one press that changes it. What is
   next is said in one sentence above them. It is no step of the way (27 Dec 2026): the gear in the corner of every page. A
   studio with no videos yet opens on Today, where the one box for them is; the key here leads there. */
const SU = { at: 0 };
/** What the cards say comes from five reads; each draws its card when it is in. */
function suLoad() {
  if (Date.now() - SU.at < 30_000) return;
  SU.at = Date.now();
  const draw = () => { if (page === "setup" && atHome() && !document.activeElement?.closest?.("#home select, #home input")) renderHome(true); };
  if (!startKnown) askStartFacts().then(draw);
  if (!brandView) api("/api/brand").then((b) => { brandView = b; paintWsChip(); }).catch(() => {}).then(draw);
  if (aiView === null) { aiView = undefined; loadKeys().then(draw); }
  if (autoView === null) loadAuto().then(draw);
  loadBackup().then(draw);
  if (!cn.v) cnLoad().then(draw);
  if (!profilesKit) loadAccounts();
}
/** The networks this project uses, and which of them are ready: Accounts' own answer (netState). */
function suNets() {
  const all = netsInUse(), known = !!profilesKit && !!channelsSpec?.channels;
  const ready = new Set(known ? all.filter((n) => netState(n).group === "ready") : []);
  // One posted by hand is ready without a sign-in, so it counts, but it is no tick: this card was ticked in a studio where
  // nothing had been connected at all (27 Dec 2026).
  return { all, ready, signed: [...ready].some((n) => netState(n).how !== "hand"), known };
}
/** The biggest a name can be with its longest word whole: "Bean&Bread" was cut into "Bean&Brea" and "d". */
const suFit = (name) => Math.min(15, 98 / (0.86 * Math.max(1, ...(String(name).match(/[\x21-\x7e]+/g) || []).map((w) => w.length)))).toFixed(2);
/** What still has to be done, from the one setup list (startSteps): the number in the menu and the sentence here.
   A project that makes its videos without footage
   (an app's own screens) has nothing to bring in. */
/* The project is set when it has a time zone and a name of its own; not known yet is not "left". */
const suOwnName = () => { const own = (lang === "en" && brandView?.nameEn) || brandView?.name || WORKSPACE || ""; return own && own !== "Lazycow" ? own : ""; };
const suNamed = () => !!AUD_TZ && (!brandView || !!suOwnName());
const setupSteps = () => startSteps().filter((s) => s.set && !(s.id === "footage" && suMade()));
const suMade = () => overview.reels.some((r) => !r.house);
function suCards() {
  const num = (n) => Number(n || 0).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
  const lib = overview.library || {}, clips = lib.ranch || lib.total || 0, nets = suNets(), P = autoView?.settings?.plan, st = autoView?.startup, B = backupView;
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pics = [...new Set(overview.reels.filter((r) => !r.house && r.hook).sort((a, b) => (b.updated || 0) - (a.updated || 0)).map((r) => `${thumb(r.hook, 160)}&v=${r.updated || 0}`))].slice(0, 7);
  const zones = [...new Set([here, ...TZ_CHOICES.map(([z]) => z)])].map((z) => `<option value="${esc(z)}">${esc((TZ_CHOICES.find(([c]) => c === z)?.[1] || z.replace(/_/g, " ")))}</option>`).join("");
  const K = keyCount(), keys = K.set, name = !brandView ? "" : suOwnName() || tr("su.noname"), caps = aiView?.caps, spent = aiView?.spent, left = caps ? Math.max(0, (caps.total ?? 20) - (spent?.total ?? 0)) : null;
  const hour = P ? `${String(P.hour ?? 9).padStart(2, "0")}:00` : "", kept = B?.backups?.[0], app = cn.v?.app;
  const tick = (on, key) => `<li class="${on ? "on" : ""}">${ico(on ? "check" : "x", "sm")}${esc(tr(key))}</li>`;
  const wait = `<span class="skel skel-line"></span>`;
  return [
    { id: "you", icon: "user", ok: suNamed(), todo: true, href: "#/keys/brand", go: "su.change",
      pic: `<p class="su-name" style="--fit:${suFit(name)}cqw">${name ? esc(name) : wait}</p>`,
      say: `<div class="su-ctl"><span class="seg" role="group" aria-label="${esc(tr("uix.lang"))}"><button type="button" class="${lang === "en" ? "on" : ""}" aria-pressed="${lang === "en"}" data-uilang="en">English</button><button type="button" class="${lang === "ja" ? "on" : ""}" aria-pressed="${lang === "ja"}" data-uilang="ja">日本語</button></span>
        ${AUD_TZ ? `<span class="su-fact" title="${esc(tr("uix.tz"))}">${ico("clock", "sm")}${esc(AUD_TZ.split("/").pop().replace(/_/g, " "))}</span>` : `<select data-uitz="1" aria-label="${esc(tr("uix.tz"))}">${zones}</select><button type="button" data-uitzsave="1" data-kind="do">${esc(tr("uix.tzsave"))}</button>`}</div>` },
    { id: "footage", icon: "camera", ok: clips > 0, need: !suMade(), href: ctAdd(), go: clips ? "su.addmore" : "su.add",
      pic: pics.length ? `<div class="su-film">${pics.map((p) => `<img src="${p}" alt="" loading="lazy">`).join("")}</div>` : `<div class="su-film none">${`<i>${ico("film")}</i>`.repeat(5)}</div>`,
      say: `<p class="su-big"><b>${num(clips)}</b> ${esc(tr("su.clips"))}</p>` },
    { id: "accounts", icon: "link", ok: startSteps().some((s) => s.id === "network" && s.ok) || nets.signed, need: true, href: "#/accounts", go: nets.signed ? "su.change" : "su.connect",
      pic: `<div class="su-nets">${(nets.all.length ? nets.all : POST_NETS.slice(0, 8)).map((n) => `<span class="${!nets.known || (nets.signed && nets.ready.has(n)) ? "" : "off"}">${netLogo(chOf(n))}</span>`).join("")}</div>`,
      say: `<p class="su-big">${!nets.known ? wait : nets.all.length && !nets.signed ? esc(tr("su.nosign")) : nets.all.length ? `<b>${nets.ready.size}</b> ${esc(tr("su.nets", { m: nets.all.length }))}` : esc(tr("su.nonets"))}</p>` },
    { id: "ai", icon: "robot", ok: keys > 0, href: ftShown("workflow") ? "#/workflow" : "#/keys/keys", go: keys ? "su.change" : "su.key",
      pic: aiView && !keys ? `<div class="su-line">${["type", "film", "eye"].map((i) => `<span>${ico(i)}</span>`).join("")}</div>` : caps ? `<div class="su-money"><b>${usd(left)}</b><span>${esc(tr("su.left", { c: usd(caps.total ?? 20) }))}</span><i class="su-bar"><i style="transform:scaleX(${((caps.total ?? 20) ? left / (caps.total ?? 20) : 0).toFixed(3)})"></i></i></div>` : aiView === undefined || aiView === null ? wait : "",
      say: `<p class="su-big">${!K.known ? wait : keys ? `<b>${keys}</b> ${esc(tr(keys === 1 ? "su.keys1" : "su.keys"))}` : esc(tr("su.nokeys"))}</p>` },
    { id: "auto", icon: "refresh", ok: !!P?.on && st?.on !== false && !!kept, href: "#/keys/general", go: "su.change",
      pic: P ? `<p class="su-clock ${P.on ? "" : "off"}">${esc(P.on ? hour : tr("uix.off"))}</p>` : wait,
      say: `<ul class="su-ticks">${P ? tick(P.on, "su.books") : ""}${st?.supported ? tick(st.on, "su.starts") : ""}${B?.settings ? tick(B.settings.on !== false && !!kept, "su.backs") : ""}</ul>` },
    { id: "agents", icon: "chat", ok: !!app, href: "#/keys/connect", go: app ? "su.change" : "su.link",
      pic: `<div class="su-line"><span>${ico("robot")}</span><i></i><span>${ico("home")}</span></div>`,
      say: `<p class="su-big">${app ? `<b>${esc(app.client)}</b> ${esc(ago(new Date(app.at).toISOString()))}` : esc(tr("su.agents"))}</p>` },
  ];
}
/** The sentence above the cards, and its one key. No sign-in stands before the first video. */
function suSay(cards) {
  const key = (href, icon, words, kind, attrs = "") => `<a class="btn rp-key" href="${href}" ${attrs} data-kind="${kind}">${ico(icon)}${esc(words)}</a>`;
  const next = cards.find((c) => c.need && !c.ok), fj = fjState();
  if (fj?.at === "read" && fj.job?.of) return { say: tr("su.reading", { d: fj.job.done || 0, n: fj.job.of }), act: key("#/home", "eye", tr("rp.watch"), "open"), next: null };
  if (next?.id === "footage" && !["read", "make"].includes(fj?.at)) return { say: tr("su.first"), act: key("#/home", "plus", tr("su.start"), "bring"), next };
  if (fj && ["read", "make"].includes(fj.at)) return { say: tr("su.making"), act: key("#/home", "eye", tr("rp.watch"), "open"), next: null };
  if (!suMade() && !vlogView?.parts?.length) return { say: tr("su.ready"), act: key("#/reels", "clapper", tr("hm.first.title"), "make", 'data-openmaker="1"'), next: null };
  if (next && startKnown) return { say: tr(suNamed() ? "su.todo" : "su.next"), act: key(next.href, next.icon, tr("su.connect"), "open"), next };
  if (startKnown && !suNamed()) return { say: tr("su.nameit"), act: key("#/keys/brand", "user", tr("su.change"), "open"), next: cards[0] };
  return { say: tr(startKnown ? "su.done" : "su.wait"), next: null };
}
function renderSetup() {
  suLoad();
  const head = `<div class="pagehead">${crumbs([tr("nav.settings")])}</div>`;
  if (!overviewLoaded) { $("#home").innerHTML = head + loadingHtml(tr("nav.settings")); return; }  // each card waits for its own facts
  const cards = suCards(), s = suSay(cards);
  $("#home").innerHTML = `${head}<div class="su">${spBox()}
    <section class="su-say"><h2>${esc(s.say)}</h2>${s.act ? `<p>${s.act}</p>` : ""}</section>
    <ol class="su-cards">${cards.map((c) => `<li class="su-card s-${c.id}${c.ok ? " ok" : ""}${s.next?.id === c.id ? " next" : ""}">
      <h3><a href="${c.href}">${esc(tr("su.t." + c.id))}</a>${c.ok ? `<i class="su-ok" title="${esc(tr("su.ok"))}">${ico("check", "sm")}<span class="sr">${esc(tr("su.ok"))}</span></i>` : `<em>${esc(tr(c.need || c.todo ? "su.need" : "su.opt"))}</em>`}</h3>
      <div class="su-pic">${c.pic}</div><div class="su-foot">${c.say}<a class="btn su-go" href="${c.href}" data-kind="open" aria-label="${esc(`${tr(c.go)}: ${tr("su.t." + c.id)}`)}">${esc(tr(c.go))}</a></div></li>`).join("")}</ol></div>`;
}

Object.assign(I18N.en, {
  "nav.setup": "Set up", "su.t.you": "Your project", "su.t.footage": "Your footage", "su.t.accounts": "Where it goes", "su.t.ai": "AI helpers", "su.t.auto": "By itself", "su.t.agents": "Claude & API",
  "su.first": "Start with your videos.", "su.reading": "Reading your videos: {d} of {n}.", "su.making": "Your first video is on its way.", "su.ready": "Your videos are in.", "su.todo": "One thing left: where your videos go.", "su.next": "Next: where your videos go.", "su.nameit": "One thing left: your project's name and place.", "su.done": "Everything is set up.", "su.wait": "Your studio",
  "su.ok": "Set up", "su.need": "To do", "su.opt": "Optional", "su.change": "Change", "su.add": "Add videos", "su.addmore": "Add more", "su.connect": "Connect", "su.key": "Add a key", "su.link": "Connect an app",
  "su.clips": "clips", "su.nets": "of {m} networks ready", "su.nonets": "No network yet", "su.nosign": "None connected yet. You can post by hand.", "su.start": "Add your videos", "su.keys": "keys saved", "su.keys1": "key saved", "su.noname": "No name yet", "su.nokeys": "Works without it", "su.left": "left of {c}",
  "su.books": "Books approved videos", "su.starts": "Starts with the computer", "su.backs": "Backs up every day", "su.agents": "Ask for videos from a chat or a script",
  "su.left1": "{n} thing left to set up", "su.leftn": "{n} things left to set up", "su.palsub": "What is set up and what is next",
});
Object.assign(I18N.ja, {
  "nav.setup": "はじめの設定", "su.t.you": "プロジェクト", "su.t.footage": "素材", "su.t.accounts": "投稿先", "su.t.ai": "AIの手伝い", "su.t.auto": "自動でやること", "su.t.agents": "Claude・API",
  "su.first": "まず、動画を入れましょう。", "su.reading": "動画を読んでいます：{d} / {n}", "su.making": "最初の動画を作っています。", "su.ready": "動画が入りました。", "su.todo": "あとは投稿先をつなぐだけです。", "su.next": "次は、投稿先をつなぎましょう。", "su.nameit": "あとはプロジェクトの名前と場所だけです。", "su.done": "設定はすべて済んでいます。", "su.wait": "あなたのスタジオ",
  "su.ok": "設定済み", "su.need": "これから", "su.opt": "任意", "su.change": "変更", "su.add": "動画を追加", "su.addmore": "さらに追加", "su.connect": "つなぐ", "su.key": "キーを追加", "su.link": "アプリをつなぐ",
  "su.clips": "クリップ", "su.nets": "/ {m} のSNSが準備完了", "su.nonets": "SNSはまだつないでいません", "su.nosign": "まだつないでいません。手動でも投稿できます。", "su.start": "動画を追加する", "su.keys": "件のキーを保存済み", "su.keys1": "件のキーを保存済み", "su.noname": "名前はまだです", "su.nokeys": "なくても使えます", "su.left": "残り（上限 {c}）",
  "su.books": "承認した動画を予約", "su.starts": "パソコンと一緒に起動", "su.backs": "毎日バックアップ", "su.agents": "チャットやスクリプトから動画を頼めます",
  "su.left1": "設定があと{n}つ残っています", "su.leftn": "設定があと{n}つ残っています", "su.palsub": "設定済みのものと、次にすること",
});
