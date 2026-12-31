/* X through its paid API (py/studio/connectors/x.py), with the person's own developer app. Until it is connected, X stays a
   network they post on by hand: its rules forbid a script on its website (docs/network-rules.md), so nothing nags about it. */
Object.assign(I18N.en, {
  "xa.offer": "Let the studio post here", "xa.price": "X charges about ${p} a post.", "xa.plink": "X charges about ${p} a post with a link.",
  "xa.nolink": "The link is left out.", "xa.setup": "Connect X with your own app",
  "xa.why": "X lets apps post only through its paid service. You buy credits from X, and the studio never sees your card. The daily plan then books X like your other networks.",
  "xa.s1": "Sign in there with the account that should post.", "xa.s2": "New App: choose Native App, with Read and write.", "xa.s3": "Callback address, exactly this:",
  "xa.s4": "Billing: add credits, and set a monthly limit.", "xa.s5": "Paste the app's Client ID:", "xa.open": "Open X's console", "xa.go": "Connect with X", "xa.save": "Save",
  "xa.wrong": "X says something went wrong? The callback address or the Client ID differs.", "xa.web": "My app is a Web App", "xa.change": "App and link", "xa.ended": "The sign-in ended. Your app is still here: one press connects it again.",
});
Object.assign(I18N.ja, {
  "xa.offer": "スタジオから投稿する", "xa.price": "Xの料金は1投稿 約{p}ドルです。", "xa.plink": "Xの料金は、リンク付きの投稿1件で約{p}ドルです。",
  "xa.nolink": "リンクは入りません。", "xa.setup": "自分のアプリでXにつなぐ",
  "xa.why": "Xがアプリからの投稿を認めているのは、有料サービスだけです。料金はXに直接払い、カード情報がスタジオに渡ることはありません。つなぐと、ほかのネットワークと同じように毎日の自動予約に入ります。",
  "xa.s1": "投稿に使うアカウントでサインインします。", "xa.s2": "New App：種類は Native App、権限は Read and write。", "xa.s3": "コールバックURLは、このとおりに入力：",
  "xa.s4": "Billing：クレジットを買い、月の上限を決めます。", "xa.s5": "アプリの Client ID を貼り付け：", "xa.open": "Xの管理画面を開く", "xa.go": "Xにつなぐ", "xa.save": "保存",
  "xa.wrong": "Xでエラーが出るときは、コールバックURLか Client ID が違っています。", "xa.web": "種類が Web App のとき", "xa.change": "アプリとリンク", "xa.ended": "サインインの期限が切れました。アプリの設定は残っているので、ボタン1つでつなぎ直せます。",
});
/** Posted by hand for now, although the studio could: X, which may not be driven in Chrome and is not connected. */
const handUntil = (n) => !!chanOf(n)?.chromeNever && !connections?.[n]?.connected && !connections?.[n]?.error;
// Also an address without https://, which X makes a link of; it ends where Japanese begins. The same as x.py URL.
const X_URL = /https?:\/\/[!-~]+|(?<![a-z0-9_@./-])(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:com|net|org|info|biz|dev|app|page|site|online|shop|store|blog|xyz|link|live|cloud|travel|tokyo|io|ai|me|tv|co|us|it|jp|gg|be|ly)|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.){2,}[a-z]{2}|[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.[a-z]{2}(?=\/))(?![a-z0-9-]|\.[a-z0-9])(?:\/[!-~]*)?/gi;
/** The text as X gets it (x.py words()): the studio leaves links out unless they are wanted. */
const xWords = (text, links) => (links === "keep" ? text : String(text).replace(X_URL, "")).replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
/** Letters as X counts them (py/studio/reels.py x_length): a link is 23, a Japanese letter 2. */
const xCount = (text) => [...String(text).replace(X_URL, "x".repeat(23))].reduce((n, ch) => {
  const o = ch.codePointAt(0);
  return n + (o <= 0x10ff || (o >= 0x2000 && o <= 0x200d) || (o >= 0x2010 && o <= 0x201f) || (o >= 0x2032 && o <= 0x2037) ? 1 : 2);
}, 0);
/** What one post costs, said before it is sent. text: as it goes out. */
const xPrice = (conn, text) => { const link = String(text || "").search(X_URL) >= 0, c = conn?.cost || {};
  return tr(link ? "xa.plink" : "xa.price", { p: (link ? c.link : c.post) ?? "?" }) + (conn?.links === "out" ? " " + tr("xa.nolink") : ""); };
/** The steps in X's console and the boxes that take what it shows. */
function xSetup(id, c, err) {
  const s = c.signin || {}, own = (o) => (lang === "ja" && o.labelJa) || o.label, wants = s.fields?.find((f) => f.key === "links")?.options || [];
  const copy = `<button type="button" class="icon" data-kitcopy="${esc(s.redirect || "")}" title="${esc(tr("x.copy"))}" aria-label="${esc(tr("x.copy"))}">${ico("copy", "sm")}</button>`;
  const idBox = `<input id="xaId" name="client_id" autocomplete="off" spellcheck="false" ${s.ready ? "" : "required"} value="${esc(signDraft[id] ?? s.app ?? "")}">`;
  return `<form class="accform xsetup" data-accsetup="${esc(id)}">
    ${c.connected ? `<label for="xaId"><span class="meta">Client ID</span>${idBox}</label>` : `<ol class="xsteps">
      <li><span>${esc(tr("xa.s1"))}</span> <a class="btn" href="${escUrl(s.link || "https://console.x.com")}" target="_blank" rel="noopener" data-kind="open">${ico("link", "sm")}${esc(tr("xa.open"))} ↗</a></li>
      <li><span>${esc(tr("xa.s2"))}</span></li>
      <li><span>${esc(tr("xa.s3"))}</span> <span class="xcb"><code>${esc(s.redirect || "")}</code>${copy}</span></li>
      <li><span>${esc(tr("xa.s4"))}</span></li>
      <li><label for="xaId">${esc(tr("xa.s5"))}</label>${idBox}</li>
    </ol>`}
    <label class="xlink"><span class="meta">${esc(own(s.fields?.find((f) => f.key === "links") || {}))}</span><select name="links">${wants.map((o) => `<option value="${esc(o.value)}" ${o.value === (signDraft[id + ":links"] || s.links || "out") ? "selected" : ""}>${esc(own(o))}</option>`).join("")}</select></label>
    <details class="xweb"><summary class="meta">${esc(tr("xa.web"))}</summary><label><span class="meta">Client Secret</span><input name="client_secret" type="password" autocomplete="off" spellcheck="false"></label></details>
    ${err}
    <div class="row"><button class="primary" type="submit" data-kind="bring">${ico("link", "sm")}${esc(tr(c.connected ? "xa.save" : "xa.go"))}</button>${c.connected ? "" : `<span class="meta">${esc(tr("xa.wrong"))}</span>`}</div></form>`;
}
/** On X's card: the offer while it is posted by hand, the price and the settings once it is connected. */
function xCard(id, c, err) {
  if (!c?.signin) return "";
  if (c.connected) return `<p class="meta">${esc(xPrice(c, c.links === "keep" ? "https://x.com" : ""))}</p><details class="accother" ${signErr[id + ":setup"] ? "open" : ""}><summary class="meta">${esc(tr("xa.change"))}</summary>${xSetup(id, c, err)}</details>`;
  return `<details class="accother xoffer" ${err ? "open" : ""}><summary>${ico("send", "sm")}${esc(tr("xa.offer"))}</summary><b>${esc(tr("xa.setup"))}</b>${whyText(tr("xa.why"))}${xSetup(id, c, err)}</details>`;
}
