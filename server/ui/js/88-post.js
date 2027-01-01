/* ---------- Post in pictures (docs/room.md, "A colour means one thing") ----------
   The owner, 1 Jan 2027, of the redrawn pages: "so much better! make sure you enhance fully and thoroughly to all other pages".
   The week stood in black boxes with cut-off words: a post is its cover now, with its network's colour under it, solid when it is
   out and striped while it is booked. Two posts in one day stand side by side. Looks css/58-post.css, words wv.*. */
Object.assign(I18N.en, {
  "wv.booked": "booked", "wv.out": "out", "wv.studio": "this computer sends it", "wv.hand": "you post it", "wv.bad": "did not go out", "wv.gap": "free: press to fill it",
  "wv.talk": "What people write about", "wv.talkwhy": "Each block is as large as the number of comments and reviews that speak of it. Press one to read them.", "wv.talkall": "Show all", "wv.reviews": "{n} reviews on Google Maps",
  "wv.looked": "Words it looked for", "wv.found": "{n} found",
});
Object.assign(I18N.ja, {
  "wv.booked": "予約済み", "wv.out": "投稿済み", "wv.studio": "このパソコンが送信", "wv.hand": "自分で投稿", "wv.bad": "投稿されていません", "wv.gap": "空き：押すと入れられます",
  "wv.talk": "どんなことが書かれているか", "wv.talkwhy": "その話題にふれたコメントとクチコミが多いほど、大きく表示されます。押すと読めます。", "wv.talkall": "すべて表示", "wv.reviews": "Googleマップのクチコミ{n}件",
  "wv.looked": "探した言葉", "wv.found": "{n}件",
});
/** The covers that can be shown now. The week was drawn before the list of videos had come, and never again: no cover was ever seen. */
const wvCovers = (m) => m.items.map((p) => { const r = overview.reels.find((z) => z.slug === p.slug); return r?.hook ? r.updated || 1 : 0; }).join();
const wvFits = (cw, rh, n) => rh >= 52 && (cw - 6 - (n - 1) * 2) / n >= 38;
const WV_SIGN = { studio: "home", hand: "user", bad: "alert", out: "check" };
/** The posts of one network on one day, as covers; the name stands under the picture until it has come. Each stays one hit for the mouse, the arrows and a drag (16-lanes.js). */
function wvCell(m, id, xs, d, x0, y0, W, H) {
  const gap = 2, w = (W - (xs.length - 1) * gap) / xs.length, foot = 17, bar = 5, top = H - foot - bar, f = (n) => n.toFixed(1);
  return xs.map((p, j) => {
    const x = x0 + j * (w + gap), r = overview.reels.find((z) => z.slug === p.slug), img = r?.hook ? thumb(r.hook, 240) : "", tall = w * 16 / 9;
    m.hit.push({ x, y: y0, w, h: H, p });
    const off = Math.max(0, Math.min(tall - top, tall * .07)), net = CH_STYLE[chOf(p.row)]?.[1] || "#555", sign = WV_SIGN[p.state], small = w < 70;
    const words = wvWords(p.name, w - 12).map((t, i) => `<text class="wv-n" x="${f(x + 6)}" y="${f(y0 + 17 + i * 15)}" lang="ja">${esc(t)}</text>`).join("");
    return `<g class="ch wv s-${p.state}${p.movable ? " mov" : ""}${LANES.drag?.p?.id === p.id ? " dragging" : ""}" style="--c:${d};--net:${net}">
      <rect class="wv-bg" x="${f(x)}" y="${f(y0)}" width="${f(w)}" height="${f(H)}" rx="3"/>
      ${words}${img ? `<svg x="${f(x)}" y="${f(y0)}" width="${f(w)}" height="${f(top)}"><image href="${escUrl(`${img}&v=${r.updated || 0}`)}" x="0" y="${f(-off)}" width="${f(w)}" height="${f(tall)}" preserveAspectRatio="xMidYMid slice"/></svg>` : ""}
      <rect class="wv-net" x="${f(x)}" y="${f(y0 + top)}" width="${f(w)}" height="${bar}"/>${p.state === "out" ? "" : `<rect class="wv-str" x="${f(x)}" y="${f(y0 + top)}" width="${f(w)}" height="${bar}" style="fill:url(#${esc(id)}-wv)"/>`}
      <text class="wv-t" x="${f(x + (w < 48 ? 3 : 6))}" y="${f(y0 + H - 4.5)}">${esc(p.hm)}</text>${sign ? `<use class="wv-s" href="#i-${sign}" x="${f(x + w - 17)}" y="${f(y0 + H - 14.5)}" width="12" height="12"/>` : ""}
      ${p.test && !(small && sign) ? `<g class="tc-testb"><title>${esc(tr("tc.testwhy", { h: p.test }))}</title><rect x="${f(x + w - (sign ? 20 : 3) - (small ? 14 : 41))}" y="${f(y0 + H - 15.5)}" width="${small ? 14 : 41}" height="14" rx="2"/><text x="${f(x + w - (sign ? 20 : 3) - (small ? 7 : 20.5))}" y="${f(y0 + H - 4.5)}">${esc(small ? "T" : lang === "ja" ? "テスト" : "test")}</text></g>` : ""}</g>`;
  }).join("");
}
/** A name in at most two lines: a Japanese letter is as wide as two Latin ones. */
function wvWords(name, w) {
  const cap = w / 6.8, out = [""]; let used = 0;
  for (const ch of name) { const a = ch.charCodeAt(0) > 0x2e7f ? 1.9 : 1; if (used + a > cap) { if (out.length === 2) { out[1] = `${out[1].slice(0, -1)}…`; break; } out.push(""); used = 0; } out[out.length - 1] += ch; used += a; }
  return out;
}
const wvDefs = (id) => `<pattern id="${esc(id)}-wv" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.5" height="7" class="wv-gap"/></pattern>`;
/** What the signs under a cover mean. */
const wvKey = () => `<p class="lnkey wv-key">${[["booked", ""], ["out", "check"], ["studio", "home"], ["hand", "user"], ["bad", "alert"], ["gap", ""]].map(([s, i]) => `<span><i class="k wv-k ${s}" aria-hidden="true">${i ? ico(i, "sm") : ""}</i>${esc(tr(`wv.${s}`))}</span>`).join("")}</p>`;

/* ---------- Where each video is: a wall of covers, and under each the networks it is on ----------
   It was a table of empty squares: the eye had to walk up to the head of a column to learn which network a square was. */
const wvTile = (slug, n, p, { off, skip }) => { const cls = (p ? (p.status === "queued" ? "scheduled" : p.status) : skip ? "skip" : "none") + (off ? " off" : "");
  return `<button class="cell wv-sq ${cls}" data-net="${esc(slug)}" data-ch="${n}" ${off ? "disabled" : ""} aria-label="${esc(`${NET_NAME[n] || n}: ${p ? postWord(p.status) : tr(skip ? "st.skip" : "st.notyet")}`)}" title="${esc(`${NET_NAME[n] || n}: ${p ? postWord(p.status) + (p.at ? " " + whenText(p.at) : "") : tr(skip ? "st.skip" : "st.notyet")}`)}">${netLogo(n, "sm")}</button>`; };
function wvWall(rows, all, nets) {
  return `<ul class="wv-wall">${rows.map((r) => {
    const s = reelState(r), st = postState(r.slug), twins = all.filter((x) => (x.title || x.slug) === (r.title || r.slug)), k = twins.indexOf(r) + 1, busy = s === "making" || s === "draft";
    const note = [twins.length > 1 ? `<b class="ver">${esc(tr("posting.ver", { k, n: twins.length }))}</b>` : "", r.status === "rendered" && !r.house ? `<span class="warnline">${ico("eye", "sm")}${esc(tr("st.review"))}</span>` : ""].filter(Boolean).join("");
    const pic = r.hook ? `<img src="${thumb(r.hook, 240)}&v=${r.updated || 0}" alt="" loading="lazy">` : `<i class="wv-none">${kTile(KINDS[kindOf(r)], "sm")}</i>`, name = `${pic}<b class="clamp" lang="ja">${esc(r.title || r.slug)}</b>`;
    const on = nets.filter((n) => st[n]?.status === "posted").length;
    return `<li class="st-${s}">${busy ? `<div class="wv-go">${name}</div>` : `<a class="wv-go" href="#/reel/${esc(r.slug)}">${name}</a>`}
      <span class="spill s-${stageOf(r)} inline wv-when">${ico(busy ? "clapper" : on ? "check" : s === "scheduled" ? "cal" : "clock", "sm")}${esc(busy ? (r.job?.status === "queued" ? tr("job.queued", { n: r.job.position }) : jobLabel(r.job?.label) || tr(STATE_KEY[s])) : stateLine(r, s))}</span>${note ? `<span class="wv-note">${note}</span>` : ""}
      ${busy ? "" : `<div class="wv-nets">${nets.map((n) => wvTile(r.slug, n, st[n], { off: (chanOf(n)?.off || notForLong(r.slug, n)) && !st[n], skip: s === "skip" })).join("")}</div>`}</li>`;
  }).join("")}</ul>`;
}
const wvLegend = () => `<ul class="jp-legend wv-legend" aria-label="${esc(tr("posting.legend"))}">${["posted", "scheduled", "planned", "none"].map((s) => `<li><span class="cell wv-sq ${s}" aria-hidden="true">${netLogo("youtube", "sm")}</span>${esc(s === "none" ? tr("st.notyet") : postWord(s))}</li>`).join("")}<li>${why("jn_p.squares")}</li></ul>`;

/* ---------- Comments: what people write about, as blocks of their size ----------
   "Nobody is waiting for an answer" stood alone on half a page, above ten reviews that said what guests like. */
let wvTopic = "";
const WV_TOPIC = { price: "tag", booking: "cal", access: "pin", work: "wifi", car: "car", facilities: "home", pets: "paw", groups: "users", night: "moon", season: "snow" };
const wvKeep = (x) => !wvTopic || (x.topics || []).includes(wvTopic);
function wvTalk(V, name) {
  const items = V.items || [], n = (t) => items.filter((x) => (x.topics || []).includes(t)).length;
  const tops = (V.topics || []).map((t) => [t, n(t)]).filter(([, k]) => k).sort((a, b) => b[1] - a[1]); if (!tops.length) return "";
  const score = /^(\d+) reviews?, ([\d.]+) stars/.exec(V.networks?.gbp?.say || ""), s = Number(score?.[2]) || 0;  // the server's own words (py/studio/comments.py)
  return `<section class="wv-talk" aria-label="${esc(tr("wv.talk"))}"><h2>${esc(tr("wv.talk"))}${why("wv.talkwhy")}${wvTopic ? `<button type="button" class="linkbtn" data-wvtopic="">${esc(tr("wv.talkall"))}</button>` : ""}</h2>
    ${score ? `<p class="wv-score">${netLogo("gbp", "sm")}<b>${esc(score[2])}</b><span class="wv-stars" aria-hidden="true" style="--s:${(s * 20).toFixed(0)}%">★★★★★</span><span>${esc(tr("wv.reviews", { n: score[1] }))}</span></p>` : ""}
    <div class="wv-tops">${tops.map(([t, k]) => `<button type="button" data-wvtopic="${esc(t)}" data-kind="open" aria-pressed="${wvTopic === t}" style="--n:${k}">${ico(WV_TOPIC[t] || "chat")}<b>${k}</b><span>${esc(name(t))}</span></button>`).join("")}</div></section>`;
}
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-wvtopic]"); if (!t) return;
  wvTopic = t.dataset.wvtopic === wvTopic ? "" : t.dataset.wvtopic; renderHome(true);
});
/** The words Mentions looked for, each with what it found. */
const wvTerms = (terms, items) => `<section class="wv-terms"><h3>${esc(tr("wv.looked"))}</h3><ul>${terms.map((t) => { const k = items.filter((m) => `${m.text} ${m.url || ""}`.toLowerCase().includes(t.toLowerCase())).length; return `<li class="${k ? "on" : ""}">${ico("search", "sm")}<b>${esc(t)}</b><span>${esc(tr("wv.found", { n: k }))}</span></li>`; }).join("")}</ul></section>`;

/* ---------- Stop bookings: the covers that would be taken back ---------- */
const wvThumb = (slug) => { const r = overview.reels.find((x) => x.slug === slug); return r?.hook ? `<img class="wv-th" src="${thumb(r.hook, 120)}&v=${r.updated || 0}" alt="" loading="lazy">` : `<i class="wv-th"></i>`; };
const wvStrip = (rows, most = 9) => { const all = [...new Set(rows.map((r) => r.slug))]; return `<span class="wv-strip" aria-hidden="true">${all.slice(0, most).map(wvThumb).join("")}${all.length > most ? `<em>+${all.length - most}</em>` : ""}</span>`; };

/** The other networks this video is on, in the panel of one post. */
const wvElse = (slug, net) => Object.entries(postState(slug)).filter(([n, p]) => n !== net && ["posted", "scheduled", "queued"].includes(p?.status)).map(([n, p]) => `<span class="cell wv-sq ${p.status === "posted" ? "posted" : "scheduled"}" title="${esc(`${NET_NAME[n] || n}: ${postWord(p.status)}${p.at ? " " + whenText(p.at) : ""}`)}">${netLogo(n, "sm")}</span>`).join("");
/* ---------- Your answers: one subject at a time ----------
   Twenty text boxes one under the other. All of them stay in the form, so what was typed in one is saved with the next. */
let wvAns = "";
const wvAnsOn = (all) => (all?.includes(wvAns) ? wvAns : all?.[0]);
const wvAnsTabs = (all, saved, name) => `<div class="wv-atabs" role="tablist">${all.map((t) => `<button type="button" role="tab" data-wvanstab="${esc(t)}" data-kind="open" aria-selected="${t === wvAnsOn(all)}">${ico(WV_TOPIC[t] || "chat")}<span>${esc(name(t))}</span>${saved[t]?.saved ? ico("check", "sm") : ""}</button>`).join("")}</div>`;
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-wvanstab]"); if (!t) return; wvAns = t.dataset.wvanstab;
  t.closest("form").querySelectorAll("[data-wvanstab]").forEach((b) => b.setAttribute("aria-selected", b === t)); t.closest("form").querySelectorAll("[data-wvans]").forEach((f) => { f.hidden = f.dataset.wvans !== wvAns; });
});

/** A plan by hand: each day with the covers it would send, the network under each. It was a table, and most of it dashes. */
const wvPlanDays = (plan, days) => `<ol class="wv-days">${days.map((d) => { const xs = plan.filter((x) => x.day === d), t = new Date(`${d}T12:00:00Z`); return `<li style="--k:${xs.length}"><h4>${esc(t.toLocaleDateString(vzL(), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }))}</h4><div>${xs.map((x) => `<figure title="${esc(reelName(x.slug))}">${x.hook ? `<img src="${thumb(x.hook, 240)}&v=${x.updated || 0}" alt="${esc(reelName(x.slug))}" loading="lazy">` : "<i></i>"}<figcaption style="--net:${CH_STYLE[chOf(x.net)]?.[1] || "#555"}">${netLogo(x.net, "sm")}${esc(x.hm)}</figcaption></figure>`).join("")}</div></li>`; }).join("")}</ol>`;
