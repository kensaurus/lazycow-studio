/* ---------- Settings › Anywhere (27 Dec 2026): the studio on your phone and laptop, wherever you are. The owner: "can i
   expose it to the web somehow in a free and simple manner so i can actually use it anywhere?" One button turns it on
   (Tailscale, server/door.mjs), a QR code adds a device, a row removes one. Below it, how well the studio's own
   connections are protected, quantum computers included (server/quantum.mjs). ---------- */
Object.assign(I18N.en, {
  "aw.title": "Anywhere", "aw.t": "Your studio, on your phone", "aw.on": "Turn on", "aw.off": "Turn off", "aw.add": "Add a device", "aw.is": "Your studio is open to your devices",
  "aw.how": "Your devices reach this computer through Tailscale, a free private network. Nothing is put on the open internet, and every device needs a code from this screen. The computer has to be on.",
  "aw.free": "Tailscale is free for personal use, for up to 6 people. Its free plan is not meant for business use: look at its plans if the studio is for work.",
  "aw.docker": "This studio runs in Docker, so Tailscale goes on the computer around it: two commands.", "aw.dockergo": "Show me how",
  "aw.s1": "Get Tailscale on this computer", "aw.s2": "Sign in to Tailscale", "aw.s3": "Allow secure addresses", "aw.s4": "Get Tailscale on your phone, same account", "aw.get": "Get it", "aw.open": "Open", "aw.again": "Look again",
  "aw.s2n": "Open Tailscale from the taskbar and sign in.", "aw.s3n": "On that page: turn on MagicDNS, then HTTPS Certificates.", "aw.scan": "Point your phone's camera here", "aw.ortype": "or open {u} and type", "aw.until": "Works once, until {t}.", "aw.wait": "Getting your address ready. The first time takes about a minute.",
  "aw.devs": "Paired devices", "aw.nodevs": "No device yet.", "aw.remove": "Remove", "aw.signout": "Sign out here", "aw.seen": "last here {t}", "aw.this": "this device", "aw.added": "Added: {n}", "aw.removed": "Removed. It has to be added again to get in.",
  "aw.atcomp": "Add or remove devices on the studio's own computer.", "aw.turned": "On. Now add your phone.", "aw.offed": "Off. Only this computer can open the studio.", "aw.offnot": "Off here. Tailscale did not answer, so look there too: tailscale serve status", "aw.allow": "Allow it at Tailscale",
  "aw.look": "Check now", "aw.p3": "Ready for quantum computers",
  "aw.q": "A quantum computer could one day open traffic that somebody records today. New key exchanges (ML-KEM) prevent that. The studio uses them wherever the other side can.",
  "aw.q.safe": "quantum-safe", "aw.q.classic": "today's encryption", "aw.q.unknown": "no answer", "aw.q.ts": "Your devices (Tailscale {v})", "aw.q.old": "Update Tailscale to 1.106 or newer, on both ends.", "aw.q.node": "This computer's Node {v} does not have it yet: update to Node 24.",
  "aw.st.on": "On · {n} paired", "aw.st.off": "This computer only", "aw.st.bad": "Needs a look", "ly_ks.kw.anywhere": "phone remote outside access vpn tailscale security quantum password sign in" });
Object.assign(I18N.ja, {
  "aw.title": "どこでも", "aw.t": "スタジオをスマホで", "aw.on": "オンにする", "aw.off": "オフにする", "aw.add": "端末を追加", "aw.is": "自分の端末から開けます",
  "aw.how": "無料のプライベートネットワークTailscaleを通って、このパソコンにつながります。インターネットには公開されず、端末ごとにこの画面のコードが必要です。パソコンの電源は入れておいてください。",
  "aw.free": "Tailscaleは個人利用なら6人まで無料です。無料プランは仕事での利用を対象にしていないので、仕事で使う場合は料金プランを確認してください。",
  "aw.docker": "このスタジオはDockerの中で動いています。Tailscaleは外側のパソコンに入れます。コマンドは2つです。", "aw.dockergo": "手順を見る",
  "aw.s1": "このパソコンにTailscaleを入れる", "aw.s2": "Tailscaleにサインイン", "aw.s3": "安全なアドレスを許可", "aw.s4": "スマホにもTailscaleを入れる（同じアカウント）", "aw.get": "入手", "aw.open": "開く", "aw.again": "もう一度確認",
  "aw.s2n": "タスクバーのTailscaleを開いてサインインします。", "aw.s3n": "開いたページでMagicDNS、次にHTTPS Certificatesをオンにします。", "aw.scan": "スマホのカメラを向けてください", "aw.ortype": "または {u} を開いて入力", "aw.until": "1回だけ、{t}まで使えます。", "aw.wait": "アドレスを準備しています。初回は1分ほどかかります。",
  "aw.devs": "追加した端末", "aw.nodevs": "まだありません。", "aw.remove": "外す", "aw.signout": "この端末からサインアウト", "aw.seen": "最後の利用 {t}", "aw.this": "この端末", "aw.added": "追加しました：{n}", "aw.removed": "外しました。もう一度使うには追加が必要です。",
  "aw.atcomp": "端末の追加と削除は、スタジオのパソコンで行います。", "aw.turned": "オンになりました。次はスマホを追加します。", "aw.offed": "オフにしました。このパソコンからだけ開けます。", "aw.offnot": "こちらはオフにしました。Tailscaleの応答がないので確認してください：tailscale serve status", "aw.allow": "Tailscaleで許可する",
  "aw.look": "今すぐ確認", "aw.p3": "量子コンピューターへの備え",
  "aw.q": "今日記録された通信が、将来の量子コンピューターで読まれるおそれがあります。新しい鍵交換（ML-KEM）はそれを防ぎます。相手が対応していれば、スタジオは必ず使います。",
  "aw.q.safe": "量子対応", "aw.q.classic": "今の暗号", "aw.q.unknown": "応答なし", "aw.q.ts": "自分の端末（Tailscale {v}）", "aw.q.old": "両方の端末でTailscaleを1.106以降に更新してください。", "aw.q.node": "このパソコンのNode {v} は未対応です。Node 24に更新してください。",
  "aw.st.on": "オン・{n}台", "aw.st.off": "このパソコンだけ", "aw.st.bad": "確認が必要", "ly_ks.kw.anywhere": "スマホ 外出先 リモート セキュリティ 量子 パスワード サインイン" });

const AW = { v: null, code: null, look: null, busy: "", allow: "", timer: 0 };
const awHere = () => page === "keys" && keysSec === "anywhere";
async function awLoad(quiet = false) {
  if (AW.busy === "load") return;
  if (!quiet) AW.busy = "load";
  const had = new Set((AW.v?.devices || []).map((d) => d.id));
  try { AW.v = await api("/api/anywhere"); } catch (e) { if (!AW.v) AW.v = { error: e.message }; }
  if (!quiet) AW.busy = "";
  const fresh = AW.code && (AW.v.devices || []).find((d) => !had.has(d.id));
  if (fresh) { AW.code = null; toast(`${ico("check", "sm")} ${esc(tr("aw.added", { n: fresh.name }))}`, 8000); }
  if (AW.code && Date.parse(new Date(AW.code.until).toISOString()) < Date.now()) AW.code = null;
  if (page === "keys" && (!quiet || fresh || !AW.code)) renderHome(true);
}
/* While the address is made ready, or a code is on the screen, the page looks every 3 seconds. */
function awWatch() {
  clearTimeout(AW.timer);
  if ((AW.code || (AW.v?.on && !AW.v.ready && !AW.v.trouble)) && awHere()) AW.timer = setTimeout(async () => { await awLoad(true); awWatch(); }, 3000);
}
function awStatus() {
  const v = AW.v; if (!v) { if (!AW.busy) awLoad(); return ["–", ""]; }
  return !v.on ? [tr("aw.st.off"), ""] : v.trouble ? [tr("aw.st.bad"), "warn"] : [tr("aw.st.on", { n: v.devices.length }), "ok"];
}
function awSteps(state) {
  const at = { missing: 0, signin: 1, https: 2, ready: 3 }[state] ?? 0;
  const steps = [["aw.s1", "https://tailscale.com/download", "aw.get", ""], ["aw.s2", "", "", "aw.s2n"], ["aw.s3", "https://login.tailscale.com/admin/dns", "aw.open", "aw.s3n"], ["aw.s4", "https://tailscale.com/download", "aw.get", ""]];
  return `<ol class="aw-steps">${steps.map(([k, href, act, note], i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}"><i>${i < at ? ico("check", "sm") : i + 1}</i><b>${esc(tr(k))}</b>${note && i === at ? `<span>${esc(tr(note))}</span>` : ""}${href && i >= at ? `<a class="btn" href="${href}" target="_blank" rel="noopener" data-kind="open">${esc(tr(act))}</a>` : ""}</li>`).join("")}</ol>`;
}
function awStage(v) {
  const t = v.tailscale || {}, wait = AW.busy && AW.busy !== "load" ? `<span class="spin"></span> ` : "";
  if (v.from === "device") return `<div class="aw-say"><h2>${esc(tr("aw.is"))}</h2><p>${esc(tr("aw.atcomp"))}</p></div>${awPicture(true)}`;
  if (v.docker && !v.on) return `<div class="aw-say"><h2>${esc(tr("aw.t"))}</h2><p>${esc(tr("aw.docker"))}</p><p class="row"><a class="btn" href="https://github.com/kensaurus/lazycow-studio/blob/main/docs/self-host.md" target="_blank" rel="noopener" data-kind="open">${esc(tr("aw.dockergo"))}</a></p></div>${awPicture(false)}`;
  if (v.on && AW.code) return `<div class="aw-say"><h2>${esc(tr("aw.scan"))}</h2><p>${esc(tr("aw.ortype", { u: v.url.replace("https://", "") }))}</p><p class="aw-code" lang="en">${esc(AW.code.code)}</p><p>${esc(tr("aw.until", { t: new Date(AW.code.until).toLocaleTimeString(lang === "ja" ? "ja-JP" : "en-GB", { hour: "2-digit", minute: "2-digit" }) }))}</p></div><div class="aw-qr">${qrImg(AW.code.link, tr("aw.scan"))}</div>`;
  if (v.on) return `<div class="aw-say"><h2>${esc(tr("aw.is"))} ${why("aw.how")}</h2><p class="aw-url" lang="en">${esc(v.url.replace("https://", ""))}</p>${v.trouble ? `<p class="bad">${ico("alert", "sm")} ${esc(v.trouble)}</p>` : ""}
    <p class="row"><button type="button" class="primary big" data-awcode="1" ${v.ready ? "" : "disabled"} data-kind="do">${v.ready ? wait : `<span class="spin"></span> `}${ico("plus", "sm")}${esc(tr("aw.add"))}</button><button type="button" data-awoff="1" data-kind="drop">${esc(tr("aw.off"))}</button></p>${v.ready || v.trouble ? "" : `<p role="status">${esc(tr("aw.wait"))}</p>`}</div>${awPicture(true)}`;
  const ready = t.state === "ready";
  return `<div class="aw-say"><h2>${esc(tr("aw.t"))} ${why("aw.how")}</h2>${ready ? "" : awSteps(t.state)}
    <p class="row">${ready ? `<button type="button" class="primary big" data-awon="1" ${AW.busy ? "disabled" : ""} data-kind="do">${wait}${ico("wifi", "sm")}${esc(tr("aw.on"))}</button>` : `<button type="button" class="primary" data-awlook="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("aw.again"))}</button>`}
    ${AW.allow ? `<a class="btn" href="${escUrl(AW.allow)}" target="_blank" rel="noopener" data-kind="open">${esc(tr("aw.allow"))}</a>` : ""}${why("aw.free")}</p></div>${awPicture(false)}`;
}
/* This computer and a phone, joined by a line that runs while the way is open. */
const awPicture = (on) => `<svg class="aw-pic ${on ? "on" : ""}" viewBox="0 0 320 170" aria-hidden="true"><rect x="8" y="22" width="164" height="104" rx="3"/><path d="M60 148h60M90 126v22"/><image href="/favicon.svg" x="64" y="48" width="52" height="52"/><path class="aw-line" d="M182 78h58"/><rect x="250" y="34" width="58" height="104" rx="5"/><image href="/favicon.svg" x="262" y="66" width="34" height="34"/></svg>`;
function awSafe(v) {
  const q = AW.look, t = v.tailscale || {}, row = (name, state, note = "") => `<li class="q-${state}"><b>${esc(name)}</b><span>${ico(state === "safe" ? "check" : state === "classic" ? "shield" : "info", "sm")}${esc(tr("aw.q." + state))}</span>${note ? `<em>${esc(note)}</em>` : ""}</li>`;
  return `<section class="sheet aw-safe"><h2>${ico("shield", "sm")} ${esc(tr("aw.p3"))} ${why("aw.q")}<button type="button" data-awq="1" ${AW.busy === "q" ? "disabled" : ""} data-kind="bring">${AW.busy === "q" ? `<span class="spin"></span>` : ico("refresh", "sm")}${esc(tr("aw.look"))}</button></h2>
    <ul class="aw-q">${t.version ? row(tr("aw.q.ts", { v: t.version }), t.quantum ? "safe" : "classic", t.quantum ? "" : tr("aw.q.old")) : ""}${q ? q.services.map((s) => row(s.name, s.state)).join("") : ""}</ul>${q && !q.ready ? `<p class="meta">${esc(tr("aw.q.node", { v: q.node }))}</p>` : ""}</section>`;
}
function anywhereCard() {
  const v = AW.v; if (!v) { if (!AW.busy) awLoad(); return ""; }
  if (v.error) return `<section class="sheet"><p class="bad">${ico("alert", "sm")} ${esc(v.error)}</p><p><button type="button" data-awlook="1" data-kind="bring">${esc(tr("aw.again"))}</button></p></section>`;
  awWatch();
  const ago = (d) => tr("aw.seen", { t: uiAgo(new Date(d.seen).toISOString()) });
  return `<section class="aw-stage ${v.on ? "on" : ""}">${awStage(v)}</section>
    ${v.on || v.devices.length ? `<section class="sheet"><h2>${ico("phone", "sm")} ${esc(tr("aw.devs"))}</h2>${v.devices.length ? `<ul class="aw-devs">${v.devices.map((d) => `<li>${ico("phone", "sm")}<b>${esc(d.name)}</b><span>${esc([d.login, d.here ? tr("aw.this") : ago(d)].filter(Boolean).join(" · "))}</span>${d.here || v.from === "computer" ? `<button type="button" data-awdrop="${esc(d.id)}" data-kind="drop">${esc(tr(d.here ? "aw.signout" : "aw.remove"))}</button>` : ""}</li>`).join("")}</ul>` : `<p class="meta">${esc(tr("aw.nodevs"))}</p>`}</section>` : ""}
    ${uiLevel === "simple" ? "" : awSafe(v)}`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-awon],[data-awoff],[data-awcode],[data-awlook],[data-awdrop],[data-awq]"); if (!b || AW.busy) return;
  if (b.dataset.awlook) { AW.v = null; return awLoad(); }
  const act = b.dataset.awon ? "on" : b.dataset.awoff ? "off" : b.dataset.awcode ? "code" : b.dataset.awq ? "q" : "remove";
  AW.busy = act; renderHome(true);
  try {
    if (act === "q") AW.look = await api("/api/anywhere/connections");
    else if (act === "code") AW.code = await post("/api/anywhere/code", {});
    else {
      const here = AW.v?.devices.find((d) => d.id === b.dataset.awdrop)?.here;
      AW.v = await post(`/api/anywhere/${act}`, act === "remove" ? { id: b.dataset.awdrop } : {});
      if (here) return location.reload();
      AW.allow = ""; if (act !== "on") AW.code = null;
      toast(`${ico("check", "sm")} ${esc(tr(act === "on" ? "aw.turned" : act === "remove" ? "aw.removed" : AW.v.closed ? "aw.offed" : "aw.offnot"))}`, 7000);
    }
  } catch (err) { AW.allow = err.url || ""; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 12000); }
  AW.busy = ""; renderHome(true);
});
