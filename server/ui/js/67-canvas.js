/* ---------- The canvas: one prompt setup as a chat (29 Dec 2026, docs/one-prompt-setup.md) ----------
   The owner: "its a white canvas, user answer to build it up slowly by slowly", and later the same day: it "could give
   helpers, such as recommended or suggested answers", it felt "like a really unhelpful scammy chatbot", and the blank page
   needed "better animation, better motion, better user journey". So: on one side one question at a time, with answers to
   press, the best guess marked and why; on the other a little studio on the pasture, first as a drawing in dashes. The name is
   the sign on its roof, what it is stands in the window, the clock hangs on the tower, each network is a postbox at the fence,
   and the first video plays on a screen outside (that evening: "this could be better", four coloured boxes said nothing).
   An answer builds its own place in its own way, a picture shows on the page what an answer would do before it is pressed, the cow walks there, and the sun climbs with every place that is done.
   A press on a place asks about it. Each piece is one row of the plan that waits (server/setup.mjs), so the person's own
   agent fills the same canvas through MCP. At the end every change is looked over as before and after, one press sets it, and
   the studio opens. Nothing here waits for show: a piece appears the moment it is known. */
var cv = { mode: "", busy: false, err: "", mine: "", look: false, picks: new Set(), hello: null, why: "", over: false, tick: 0, q: "", at: "", x: null, walk: 0, slow: 0 };
const cvBox = () => document.getElementById("cv");
const cvIsOpen = () => !!cvBox()?.open;
const cvStill = () => moCalm();
const cvPlan = () => sp.v?.waiting || null;
/** What stands there already: the answers that changed nothing, and all of a project that is set up. */
const cvIs = () => (cv.mode && sp.v?.chat ? sp.v.chat.has || [] : sp.v?.chat?.has?.length ? sp.v.chat.has : sp.has);
/** Set up already? The studio's own answer once the chat is open. Before that, and when it cannot open: from the "?", or with a video made, nobody is new (30 Dec 2026). */
const cvSet = () => Boolean(cvIs().length || (cv.mode ? sp.v?.chat?.helps : cv.help || suMade()));
/** The words for a new studio, or those for one that is set up and only changes. */
const cvTr = (fresh, set) => tr(cvSet() ? set : fresh);
/** A page an answer leads to, by the name its tab has. */
const cvPageName = (addr) => { const to = addr.split("?")[0], [a, b] = to.split("/"), s = a === "keys" && KEYS_SECS.find((x) => x[0] === b); return s ? tr(s[2]) : to === "setup" ? tr("nav.settings") : a === "reel" ? tr("cv.gofilm") : ctName(GD.v?.pages?.[to] || to === "footage/health" ? to : a); };
const cvGoes = (list) => (list?.length ? `<span class="cv-go">${list.map((to, i) => `<a class="btn s-${ctSec(to.split("?")[0])}${i ? "" : " primary"}" href="${ctHref(to)}" data-cvleave data-kind="open">${esc(cvPageName(to))}</a>`).join("")}</span>` : "");
const cvHas = (p = cvPlan()) => { const said = [...(p?.had || []), ...(p?.rows || [])]; return [...(p?.had || []), ...cvIs().filter((r) => !said.some((x) => x.set === r.set))]; };
const cvOther = () => { const by = cvPlan()?.by; return by && by !== "chat" ? by : ""; };  // the name of the agent that fills it from outside

/* ---- The places: what goes there, and the question a press asks (ids of SCRIPT in server/setup-chat.mjs) ---- */
const CV_AT = [
  { id: "about", ask: "kind", sets: ["project.about"], art: `<svg viewBox="0 0 96 60" preserveAspectRatio="none"><path d="M2 2h92v56H2zM48 2v56M2 30h92"/></svg>` },
  { id: "name", ask: "name", sets: ["project.name"], art: "" },
  { id: "nets", ask: "networks", sets: ["networks"], art: `<i></i>`.repeat(4) },
  { id: "week", ask: "pace", sets: ["goals.film", "goals.make", "goals.post"], art: `<i></i>`.repeat(7) },
  { id: "rules", ask: "prices", sets: ["project.noPrices", "project.banned"], art: `<svg viewBox="0 0 60 34"><path d="M2 17 16 2h42v30H16z"/><circle cx="17" cy="17" r="3"/></svg>` },
  { id: "clock", ask: "zone", sets: ["project.timezone"], art: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><path d="M50 26v24h16"/></svg>` },
  { id: "film", ask: "video", sets: ["drafts.kinds", "theme.preset", "theme.add"], art: `<svg viewBox="0 0 60 60"><path d="M22 16v28l24-14z"/></svg>` },
  { id: "more", ask: "", sets: [], art: "" },
];
const CV_STEPS = [CV_AT.find((a) => a.id === "film"), ...CV_AT.filter((a) => a.ask && a.id !== "film")];  // the kinds of video come first
const cvAt = (set, type = "") => (CV_AT.find((a) => a.sets.includes(set)) || CV_AT.find((a) => a.id === (type === "preset" || type === "theme" ? "film" : "more"))).id;
const cvId = (r) => (r.adds ? r.key : r.set);

/** The clock of the place, by its hands and in figures. */
function cvClock(zone) {
  let h = 0, m = 0, say = "";
  try { say = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date()); [h, m] = say.split(":").map(Number); } catch { /* a zone this browser does not know: the hands stand at twelve */ }
  const hand = (deg, len, w) => `<line class="hand" x1="50" y1="50" x2="50" y2="${50 - len}" stroke-width="${w}" style="--a:${deg}deg"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/>${[0, 90, 180, 270].map((d) => `<line x1="50" y1="10" x2="50" y2="16" stroke-width="4" transform="rotate(${d} 50 50)"/>`).join("")}${hand(h * 30 + m / 2, 24, 7)}${hand(m * 6, 34, 4)}</svg><span><b>${esc(String(zone).split("/").pop().replace(/_/g, " "))}</b><time>${esc(say)}</time></span>`;
}
const cvNth = (list, say) => list.map((x, i) => say(x, `style="--i:${i}"`)).join("");
/** Words that stay whole on the sign. Japanese has no spaces: the browser knows its words, and a short ending stays with the word before it. */
function cvWords(v) {
  const out = []; let segs = String(v).split(/(?<= )/);
  if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(v) && Intl.Segmenter) segs = [...new Intl.Segmenter("ja", { granularity: "word" }).segment(String(v))].map((s) => s.segment);
  for (const s of segs) if (out.length && !/[ 、。]$/.test(out.at(-1)) && (/^[\u3040-\u309f]{1,3}$|^[\s、。」』）!?！？ー]+$/.test(s))) out[out.length - 1] += s; else out.push(s);
  return out;
}
/** A line whose words stay whole; a line break in it stays a line break. */
const cvWhole = (t) => String(t).split("\n").map((line) => cvWords(line).map((w) => `<span class="w">${esc(w.trimEnd())}</span>${w.endsWith(" ") ? " " : ""}`).join("")).join("<br>");
const cvNameNow = () => [...cvHas(), ...(cvPlan()?.rows || [])].find((r) => r.set === "project.name")?.to || tr("cv.yourname");
const cvBars = (v, cow = true) => cvNth(Array.from({ length: Math.max(7, Math.min(v, 14)) }, (_, i) => i < v), (on, at) => `<i class="${on ? "on" : ""}" ${at}>${on && cow ? pxCow() : ""}</i>`);
const cvKindName = (id) => spSay(sp.v?.chat?.kinds?.find((k) => k.id === id)?.name) || id;
const cvAboutNow = () => [...cvHas(), ...(cvPlan()?.rows || [])].find((r) => r.set === "project.about")?.to || "";
/** What one row of the plan looks like on the page: [class, inside]. */
function cvLook(r) {
  const v = r.to, poster = (kind, hook, title, film = []) => ["poster", `<div class="cv-scr"><div class="cv-sc">${cvScene(kind, true)}</div><small>${esc(tr("cv.first"))}</small><q>${cvWhole(hook || title)}</q><div class="cv-endc" aria-hidden="true"><b>${cvWhole(cvNameNow())}</b></div><i class="cv-bar"></i></div>${film.length ? `<span class="cv-shots"><em>${esc(tr("cv.shots"))}</em>${film.slice(0, 3).map((s) => `<span>${esc(s)}</span>`).join("")}</span>` : ""}`];
  if (r.set === "project.name") { let n = 0; return ["name", `<b aria-label="${esc(v)}">${cvWords(v).map((w) => `<span class="w" aria-hidden="true">${[...w.trimEnd()].map((c) => `<span style="--i:${n++}">${esc(c)}</span>`).join("")}</span>${w.endsWith(" ") ? " " : ""}`).join("")}</b>`]; }
  if (r.type === "made") { const pics = r.to.map((s) => overview.reels.find((x) => x.slug === s)).filter(Boolean).map((x) => `<img src="${thumb(x.hook, 480)}&v=${x.updated || 0}" alt="">`).join(""); return r.at === "film" ? ["poster", `<div class="cv-scr"><div class="cv-sc cv-made">${pics}</div><small>${esc(tr("cv.newest"))}</small></div>`] : ["about", `<div class="cv-win cv-made">${pics}<i></i><i></i></div>`]; }
  if (r.set === "project.about") return ["about", `<div class="cv-win">${cvScene(r.kind || cvKind(v))}<i></i><i></i></div><p>${esc(v)}</p>`];
  if (r.set === "project.timezone") return ["clock", cvClock(v)];
  if (r.type === "kinds") return ["kinds", v.map((k, i) => `<button type="button" data-cvask="video" data-kind="quiet" style="--i:${i}">${cvScene(k, true)}<b>${esc(cvKindName(k))}</b></button>`).join("")];
  if (r.type === "networks") return ["nets", cvNth(v, (n, at) => `<span ${at} title="${esc(spNet(n))}"><span class="cv-post">${netLogo(chOf(n))}</span><small>${esc(spNet(n))}</small></span>`)];
  if (r.type === "preset") return poster(CV_SCENES[v] ? v : cvKind(`${spSay(r.show?.title)} ${(r.show?.shots?.en || []).join(" ")}`), spSay(r.show?.hook), spSay(r.show?.title), spSay(r.show?.shots) || []);
  if (r.type === "theme") return poster(cvKind(`${cvAboutNow()} ${v.title} ${v.hook}`), v.hook, v.title, v.shots || []);
  if (/^goals\.(film|make|post)$/.test(r.set) && v) return ["week", `<small>${esc(tr("cv.w." + r.set.slice(6)))}</small><span aria-hidden="true">${cvBars(v)}</span><b>${esc(tr("cv.aweek", { n: v }))}</b>`];
  if (r.set === "project.noPrices") return ["sticker", `<b>${esc(tr(v ? "cv.noprices" : "cv.prices"))}</b>`];
  if (r.set === "project.banned") return ["words", `<small>${esc(spSay(r.what))}</small><p>${v.map((w) => `<s>${esc(w)}</s>`).join(" ")}</p>`];
  if (r.set === "project.hashtags") return ["words", `<p>${v.map((w) => `<b>${esc(String(w).startsWith("#") ? w : `#${w}`)}</b>`).join(" ")}</p>`];
  return ["bit", `<small>${esc(spSay(r.what))}</small><b>${spVal(r, r.to)}</b>`];
}

/** A picture of the pasture behind it all: the sun that climbs, a few clouds, a flower for each place that is done. */
const cvField = () => { const cloud = pxRows(["......wwww......", "...wwwwwwwww....", ".wwwwwwwwwwwwww.", "wwwwwwwwwwwwwwww"]), flower = (c) => `<svg viewBox="0 0 5 8" shape-rendering="crispEdges">${pxRows([".ccc.", "cyyyc", "cyyyc", ".ccc.", "..g..", "g.g.g", ".ggg.", "..g.."].map((r) => r.replaceAll("c", c)))}</svg>`;
  return `<div class="cv-field" aria-hidden="true"><i class="cv-stars"></i><i class="cv-hill"></i><i class="cv-hill h2"></i><svg class="cv-sun" viewBox="0 0 16 16" shape-rendering="crispEdges">${pxRows(["...yyyyyyyyyy...", ".yyyyyyyyyyyyyy.", ".yyyyyyyyyyyyyy.", ...Array(10).fill("yyyyyyyyyyyyyyyy"), ".yyyyyyyyyyyyyy.", ".yyyyyyyyyyyyyy.", "...yyyyyyyyyy..."])}</svg>
    ${[0, 1, 2].map((i) => `<svg class="cv-cloud c${i}" viewBox="0 0 16 4" shape-rendering="crispEdges">${cloud}</svg>`).join("")}<div class="cv-grass">${["p", "w", "r", "p", "w", "b", "p"].map((c, i) => `<span style="--i:${i}">${flower(c)}</span>`).join("")}</div></div>`; };
const cvArtHtml = (a) => (a.id === "name" ? `<b>${esc(tr("cv.yourname"))}</b>` : a.art);
/** Every place, drawn as an outline from the start: nobody looks at an empty page. */
const cvPlacesHtml = () => `<li class="cv-wall" aria-hidden="true"><i class="cv-awn"></i></li>` + CV_AT.map((a, i) => `<li class="cv-pl cv-p-${a.id}" data-cvat="${a.id}" style="--n:${i}"><h3>${esc(tr("cv.p." + a.id))}</h3><div class="cv-art" aria-hidden="true">${cvArtHtml(a)}</div><ul class="cv-rs"></ul>${a.ask ? `<button type="button" class="cv-askit" data-cvask="${a.ask}" data-kind="quiet"><span class="sr"></span></button>` : ""}</li>`).join("");
/** What stands in a place. A kind of place that brought a first video and no words of its own shows in the window all the same. */
function cvRowsAt(id, rows) {
  const mine = rows.filter((r) => cvAt(r.set, r.type) === id); if (mine.length) return mine;
  const reels = cvSet() && ["about", "film"].includes(id) ? overview.reels.filter((r) => !r.house && r.hook && r.rendered).slice(0, id === "film" ? 1 : 5) : [];  // a studio in use shows its own newest videos, never an empty frame
  if (reels.length) return [{ set: "made", type: "made", key: `made-${id}`, what: "", to: (reels.length > 1 ? reels.slice(1) : reels).map((r) => r.slug), at: id }];
  if (id !== "about") return mine;
  const film = rows.find((r) => r.type === "preset" && CV_SCENES[r.to]); return film ? [{ ...film, set: "project.about", type: "text", adds: false, key: film.key, kind: film.to, to: tr("cv.k." + film.to), show: null }] : [];
}
/** Put the pieces in their places. A piece that is there already stays as it is; a new or changed one comes in its own way. */
function cvPieces(p, q, busy) {
  const page = cvBox().querySelector(".cv-page"), old_ = cvHas(p), rows = [...old_, ...(p?.rows || [])], had = new Set(old_), other = cvOther(); let news = "";
  for (const a of CV_AT) {
    const li = page.querySelector(`[data-cvat="${a.id}"]`), list = li.querySelector(".cv-rs"), mine = cvRowsAt(a.id, rows), old = new Map([...list.children].map((el) => [el.dataset.cvid, el]));
    mine.forEach((r, n) => {
      const [cls, inside] = cvLook(r), off = sp.off.has(r.key), html = had.has(r) || r.type === "made" ? inside : `${inside}<button type="button" class="cv-x" data-cvoff="${esc(r.key)}" data-kind="quiet" aria-pressed="${off}" aria-label="${esc(tr(off ? "cv.back" : "cv.out", { w: spSay(r.what) }))}">${ico(off ? "undo" : "x", "sm")}</button>`;
      let el = old.get(cvId(r)); old.delete(cvId(r));
      const fresh = !el || el.cvKey !== r.key; if (!el) { el = document.createElement("li"); el.dataset.cvid = cvId(r); }
      el.className = `cv-r cv-${cls}${off ? " off" : ""}${had.has(r) ? " had" : ""}${fresh || el.cvHtml === html && el.classList.contains("in") ? " in" : ""}`; el.title = had.has(r) ? tr("cv.had") : r.why || "";
      if (el.cvHtml !== html) { el.innerHTML = html; el.cvHtml = html; }
      el.cvKey = r.key; if (fresh) news = a.id;
      if (list.children[n] !== el) list.insertBefore(el, list.children[n] || null);
    });
    for (const el of old.values()) el.remove();
    const now = !busy && !cv.look && q?.sets && cvAt(q.sets) === a.id, ask = li.querySelector(".cv-askit");
    li.classList.toggle("full", mine.length > 0); li.classList.toggle("many", mine.length > 1); li.classList.toggle("now", Boolean(now)); li.hidden = !a.ask && !mine.length;
    if (ask && a.id === "film") ask.dataset.cvask = mine.some((r) => r.type === "preset" || r.type === "theme") ? "story" : a.ask;
    if (ask) { ask.disabled = Boolean(busy || other || sp.v?.chat?.viewOnly || p?.rows.length && cv.over); const w = tr(mine.length ? "cv.change" : "cv.tell", { w: tr("cv.p." + a.id) }); if (ask.title !== w) { ask.title = w; ask.firstChild.textContent = w; } }
  }
  page.classList.toggle("built", CV_AT.some((a) => a.ask && a.id !== "nets" && page.querySelector(`[data-cvat="${a.id}"]`).classList.contains("full")));
  if (news) { cvFit(); cvPuff(page.querySelector(`[data-cvat="${news}"]`)); }
  const done = CV_AT.filter((a) => a.ask && page.querySelector(`[data-cvat="${a.id}"]`).classList.contains("full")).length;
  page.style.setProperty("--p", String(done / (CV_AT.length - 1)));
  page.querySelectorAll(".cv-grass > span").forEach((f, i) => f.classList.toggle("on", i < done));
  page.classList.toggle("crowd", page.querySelectorAll(".cv-post").length > 4);
  const go = news || page.querySelector(".cv-pl.now")?.dataset.cvat || cv.at || "about";
  if (news) { clearTimeout(cv.walk); cvCow(news, true); cv.walk = setTimeout(() => cvIsOpen() && !cv.over && cvCow(page.querySelector(".cv-pl.now")?.dataset.cvat || news), 1500); } else if (go !== cv.at) { clearTimeout(cv.walk); cvCow(go); }
}
/** A few squares fly off where something was just built. */
function cvPuff(li) {
  if (!li || cvStill()) return; const page = cvBox().querySelector(".cv-page").getBoundingClientRect(), a = li.getBoundingClientRect(), box = document.createElement("div"); box.className = "cv-puff"; box.style.cssText = `left:${a.left - page.left + a.width / 2}px;top:${a.top - page.top + a.height / 2}px`;
  box.innerHTML = Array.from({ length: 14 }, (_, i) => `<i style="background:var(--${["sun", "nose", "sky2", "grass", "iris"][i % 5]})"></i>`).join(""); cvBox().querySelector(".cv-page").append(box);
  [...box.children].forEach((s, i) => { const t = i / 14 * Math.PI * 2, r = .75 + (i % 3) * .22; s.animate([{ transform: "translate(0,0) scale(1.4)" }, { transform: `translate(${Math.cos(t) * a.width * .56 * r}px,${Math.sin(t) * a.height * .6 * r}px) scale(1)`, opacity: 1, offset: .7 }, { transform: `translate(${Math.cos(t) * a.width * .6 * r}px,${Math.sin(t) * a.height * .6 * r + 46}px) scale(.3)`, opacity: 0 }], { duration: 760, delay: 160, easing: "cubic-bezier(.15,.8,.4,1)", fill: "both" }); });
  setTimeout(() => box.remove(), 1000);
}
/** What an answer would do, shown on the page while the pointer or the keyboard is on it. Nothing is sent. */
function cvGhost(x = "") {
  const box = cvBox(); if (!box) return; box.querySelectorAll(".cv-ghost").forEach((g) => g.remove()); box.querySelectorAll(".cv-pl.try").forEach((l) => l.classList.remove("try"));
  const q = cvPlan()?.questions?.[0] || cv.hello, set = q?.sets; x ||= set === "drafts.kinds" && [...cv.picks].at(-1) || "";  // the kinds that are pressed stay on the screen outside
  if (!x || !set || cv.busy || cv.look) return;
  const n = Number(/\d+/.exec(x)?.[0]), id = cvAt(set), rows = set === "drafts.kinds" ? (cvVideo(x) ? [{ set, type: "kinds", to: [...new Set([...cv.picks].map(cvVideo).filter(Boolean).concat(cvVideo(x)))].slice(-3) }] : []) : set === "project.about" ? [{ set, to: x }] : set === "networks" ? (cvNetId(x) ? [{ set, type: "networks", to: [...new Set([...cv.picks].map(cvNetId).filter(Boolean).concat(cvNetId(x)))] }] : []) : /^goals\./.test(set) ? (n ? [{ set: "goals.make", to: n }] : []) : set === "project.noPrices" ? [{ set, to: /\b(?:no|never|not|don.?t)\b|ない|ません|いいえ/i.test(x) }] : set === "project.timezone" ? [{ set, to: x }] : [];
  if (!rows.length) return; const li = box.querySelector(`[data-cvat="${id}"]`), ul = document.createElement("ul"); ul.className = "cv-rs cv-ghost"; ul.setAttribute("aria-hidden", "true"); ul.innerHTML = rows.map((r) => { const [cls, inside] = cvLook(r); return `<li class="cv-r cv-${cls}">${inside}</li>`; }).join(""); li.append(ul); li.classList.add("try"); if (id !== cv.at) cvCow(id);
}
/** Words that are too long for their place get smaller, down to what can still be read. */
function cvFit() {
  cvBox()?.querySelectorAll(".cv-name > b, .cv-scr > q").forEach((b) => {
    const r = b.parentElement; b.style.fontSize = ""; b.style.maxHeight = "none";
    // the room: the place without what else stands in it. offsetHeight knows nothing of letters that hang over or still move
    const room = r.clientHeight - [...r.children].reduce((n, x) => n + (x === b || getComputedStyle(x).position === "absolute" ? 0 : x.offsetHeight + (parseFloat(getComputedStyle(r).rowGap) || 0)), 0);
    const words = [...b.querySelectorAll(".w")], broken = (size) => (words.length ? words.some((w) => w.offsetHeight > size * 1.7) : b.scrollWidth > b.offsetWidth + 2);  // a word that breaks inside itself
    for (let size = parseFloat(getComputedStyle(b).fontSize), n = 0; n < 24 && size > 13 && (b.offsetHeight > room + 1 || broken(size)); n++) b.style.fontSize = `${size *= .93}px`;
    b.style.maxHeight = "";
  });
}
/** She walks along the grass to below the place, and jumps when something was built there. */
function cvCow(at, hop = false, jump = false) {
  const cow = cvBox()?.querySelector(".cv-cow"), li = cvBox()?.querySelector(`[data-cvat="${at}"]`); if (!cow || !li) return;
  const page = cow.parentElement.getBoundingClientRect(), a = li.getBoundingClientRect(), w = cow.offsetWidth, posts = [...cvBox().querySelectorAll(".cv-post")].at(-1)?.getBoundingClientRect(), count = cvBox().querySelector(".cv-n").getBoundingClientRect(), edge = (count.width ? count.left - page.left : page.width) - w - 8, past = posts ? posts.right - page.left + 14 : 0,
    mid = a.left - page.left + a.width / 2 - w / 2, x = Math.round(Math.max(8, Math.min(edge, past < edge ? Math.max(mid, past) : mid))), from = cv.x ?? -w, far = Math.abs(x - from), ms = jump || cvStill() ? 0 : Math.min(1100, 120 + far * 2.2);
  cv.at = at; cv.x = x; cow.style.transitionDuration = `${ms}ms`; cow.style.setProperty("--x", `${x}px`);
  if (far > 4 && ms) { cow.classList.toggle("back", x < from); cow.classList.add("walk"); clearTimeout(cow.cvT); cow.cvT = setTimeout(() => cow.classList.remove("walk", "back"), ms); }
  if (hop && !cvStill()) setTimeout(() => cow.firstElementChild?.animate([{ transform: "none" }, { transform: "translateY(-16px)" }, { transform: "none" }, { transform: "translateY(-9px)" }, { transform: "none" }], { duration: 520, easing: "steps(9)" }), ms);
}
addEventListener("resize", () => { if (cvIsOpen() && cv.at) { cvPaint(); cvFit(); cvCow(cv.at, false, true); } });

/** Write `html` into `el` only when it is not there already, and keep the cursor where it was. */
function cvPut(el, html) { if (el.cvHtml === html) return false; const held = focusHeld(); el.innerHTML = html; el.cvHtml = html; focusBack(held); return true; }
/** A network from its name in an answer: "YouTube Shorts" is the one this page calls YouTube. */
const cvNetId = (name) => { const t = name.toLowerCase(); return /^google/.test(t) ? "gbp" : NETS.map((x) => chOf(x.id)).find((id) => t === id || t === spNet(id).toLowerCase() || t.startsWith(`${spNet(id).toLowerCase()} `)); };
/** The picture on an answer: what it is, a logo, frames of film, a tag, a clock. */
function cvPicture(q, x) {
  const set = q.sets || "", n = Number(/\d+/.exec(x)?.[0]);
  if (set === "drafts.kinds") return cvVideo(x) ? cvScene(cvVideo(x)) : "";
  if (set === "project.about") return cvScene(cvKind(x));
  if (set === "networks") return cvNetId(x) ? netLogo(cvNetId(x)) : "";
  if (/^goals\./.test(set) && n) return `<span class="cv-fr" aria-hidden="true">${cvBars(n, false)}</span>`;
  if (set === "project.timezone" && x.includes("/")) return cvClock(x).split("<span>")[0];
  return "";
}
/** Every kind as an answer, whatever an agent listed, by the name it gave or else its own. */
const cvChoices = (q) => q?.sets === "drafts.kinds" && sp.v?.chat?.groups?.length ? sp.v.chat.kinds.map((k) => q.choices.find((x) => cvVideo(x) === k.id) || spSay(k.name)) : q?.choices || [];
/** The kinds of video in their groups (70-kinds.js), then the three places for a choice; until one is pressed they show the suggestion. */
function cvKindsHtml(q, all, pick, tag) {
  const { kinds, groups } = sp.v.chat, name = (id) => all.find((x) => cvVideo(x) === id), on = [...cv.picks].map(cvVideo).filter(Boolean), best = (q.best || []).map(cvVideo).filter(Boolean).slice(0, 3), gs = vkGroups(kinds, groups), at = vkOpen(gs, on, "chat");
  return `<div class="vk-box">${vkTabs(gs, at, on, "chat")}<div class="cv-opts pics big kinds vk-g-${at.id}" ${vkPanel(gs, at, "chat")}>${at.kinds.map((k) => pick(name(k.id), !on.length && best.includes(k.id) ? tag : "")).join("")}</div></div>
    <div class="cv-slots${on.length ? "" : " sug"}">${vkSlots(on.length ? on : best, kinds, 3, (k) => `data-cvpick="${esc(name(k.id))}"`)}</div>`;
}
/** The last question got an answer with a page to go to. */
const cvAnswered = () => { const t = cvPlan()?.talk || []; return t.slice(t.findLastIndex((x) => x.who === "you") + 1).some((x) => x.go?.length); };
/** The question as a card: what, why, the answers to press with the best guess first, and a way on for who does not know. */
function cvCard(q) {
  const best = q.best || [], quick = sp.v?.chat?.quick || {}, begun = cvPlan()?.rows.length > 0, tag = `<em>${esc(tr("cv.best"))}</em>`;
  const all = cvChoices(q), tabs = q.many && all !== q.choices && all.length > 0, pics = all.length > 0 && all.every((x) => cvPicture(q, x)), zone = q.sets === "project.timezone";
  const pick = (x, more = "", cls = "") => `<button type="button" data-cvpick="${esc(x)}" data-kind="quiet" class="${cls}${cv.picks.has(x) ? " on" : ""}" ${q.many ? `aria-pressed="${cv.picks.has(x)}"` : ""}>${pics ? `<span class="cv-pic">${cvPicture(q, x)}</span>` : ""}<span>${esc(q.many && cvNetId(x) ? spNet(cvNetId(x)) : zone ? x.split("/").pop().replace(/_/g, " ") : x)}</span>${more}</button>`;
  const doors = sp.v?.chat?.doors || [];  // on a studio that is set up: what to ask on one side, what to change on the other
  if (doors.length && doors.every((x) => q.choices.includes(x)) || sp.v?.chat?.viewOnly && !q.sets) {
    const two = `<div class="cv-two${doors.length ? "" : " one"}">${[["cv.askfor", "search", q.choices.filter((x) => !doors.includes(x))], ["cv.doors", "gear", doors]].filter((x) => x[2].length).map(([k, i, list]) => `<div role="group" aria-label="${esc(tr(k))}"><b>${ico(i, "sm")}${esc(tr(k))}</b>${list.map((x) => pick(x)).join("")}</div>`).join("")}</div>`;
    // Under an answer the questions are folded: on a phone they pushed the answer itself out of sight (30 Dec 2026).
    return cvAnswered() ? `<details class="cv-else"><summary id="cvAsk">${ico("chat", "sm")}${esc(tr("cv.else"))}</summary>${two}</details>` : `<h3 id="cvAsk">${esc(q.ask)}</h3>${q.why ? `<p class="cv-why">${esc(q.why)}</p>` : ""}${two}`;
  }
  const lead = q.many ? [] : q.choices.filter((x) => best.includes(x)), rest = q.choices.filter((x) => !lead.includes(x));
  return `<h3 id="cvAsk">${esc(q.ask)}</h3>${q.why ? `<p class="cv-why">${esc(q.why)}</p>` : ""}
    ${lead.map((x) => pick(x, `${tag}${q.because ? `<small>${esc(q.because)}</small>` : ""}`, "best")).join("")}
    ${tabs ? cvKindsHtml(q, all, pick, tag) : rest.length ? `<div class="cv-opts${pics ? ` pics ${q.sets === "project.about" ? "big" : q.sets === "drafts.kinds" ? "big kinds" : ""}` : ""}" role="group" aria-labelledby="cvAsk">${rest.map((x) => pick(x, q.many && best.includes(x) ? tag : "")).join("")}</div>` : ""}
    ${q.many ? `${q.because && !(tabs && cv.picks.size) ? `<p class="cv-why">${tag} ${esc(q.because)}</p>` : ""}<button type="button" class="primary" data-cvpicked data-kind="do" ${cv.picks.size || best.length ? "" : "disabled"}>${ico("check", "sm")}${esc(cv.picks.size === 1 ? tr("cv.this") : cv.picks.size ? tr("cv.these", { n: cv.picks.size }) : tr("cv.sug", { n: best.length }))}</button>` : ""}
    <div class="cv-quick">${q.choices.length && !best.length && quick.choose ? `<button type="button" class="linkish" data-cvtell="${esc(quick.choose)}">${esc(quick.choose)}</button>` : ""}${quick.skip ? `<button type="button" class="linkish" data-cvtell="${esc(quick.skip)}">${esc(quick.skip)}</button>` : ""}${begun && quick.rest ? `<button type="button" class="linkish" data-cvtell="${esc(quick.rest)}">${ico("sparkle", "sm")}${esc(quick.rest)}</button>` : ""}</div>`;
}
const cvStepsHtml = (p, q) => { const rows = [...cvHas(p), ...(p?.rows || [])]; return CV_STEPS.map((a) => { const done = cvRowsAt(a.id, rows).length > 0, now = !done && q?.sets && cvAt(q.sets) === a.id; return `<li class="${done ? "done" : ""}${now ? " now" : ""}"${now ? ` aria-current="step"` : ""}><i aria-hidden="true"></i><span>${esc(tr("cv.s." + a.id))}</span>${done ? `<span class="sr"> ${esc(tr("cv.isdone"))}</span>` : ""}</li>`; }).join(""); };
/** The example in the typing box, as much of it as fits: with "For example", alone, or else only what the box is for. */
function cvEg(input, eg) {
  const room = input.clientWidth - 28, all = [tr("cv.eg", { w: eg }), eg]; if (room <= 0) return all[0];
  const c = (cvEg.c ||= document.createElement("canvas").getContext("2d")), s = getComputedStyle(input); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  return all.find((x) => c.measureText(x).width <= room) || tr("cv.say");
}
function cvPaint() {
  const box = cvBox(); if (!box?.open || cv.over) return;
  const p = cvPlan(), c = sp.v?.chat || {}, busy = cv.busy || c.busy, other = cvOther(), n = p ? p.rows.filter((r) => !sp.off.has(r.key)).length : 0, q = p?.questions?.[0] || (p?.talk?.length ? null : cv.hello), at = (s) => box.querySelector(s);
  if ((q?.ask || "") !== cv.q) { cv.q = q?.ask || ""; const films = q?.sets === "drafts.kinds", idOf = films ? cvVideo : cvNetId, have = q?.many && [...cvHas(p), ...(p?.rows || [])].find((r) => r.type === (films ? "kinds" : "networks"))?.to; cv.picks = new Set(!q?.many ? [] : have ? cvChoices(q).filter((x) => have.includes(idOf(x))) : films ? [] : q.best || []); }
  if (p?.ready && p.rows.length && !busy && !other && !cv.asked && cv.shown !== p.id) { cv.shown = p.id; cv.look = true; }  // the last answer: what comes next is the list to check
  const look = Boolean(cv.look && p?.rows.length), why_ = c.why || cv.err, all_ = p?.talk || [], from = all_.findLastIndex((t) => t.who === "you"), said = cv.asked || q && !busy && all_.length && all_.at(-1).say !== q.ask ? [] : all_.slice(Math.max(0, busy && cv.mine ? all_.length : from)).filter((t, i, all) => !(q && !busy && i === all.length - 1 && t.who === "agent" && t.say === q.ask));
  const talk = [...said, cv.mine && p?.talk?.findLast((t) => t.who === "you")?.say !== cv.mine.replace(/\s+/g, " ") && { who: "you", say: cv.mine }].filter(Boolean);
  box.classList.toggle("look", look); box.classList.toggle("begun", Boolean(p?.rows.length)); box.classList.toggle("ready", Boolean(p?.ready && p.rows.length));
  cvPieces(p, q, busy); at("#cvT").textContent = cvTr("cv.t", "cv.t2");
  at(".cv-steps").hidden = cvSet(); cvPut(at(".cv-steps"), cvSet() ? "" : cvStepsHtml(p, q));  // the seven steps are a beginner's way, not a mark for a studio in use
  cvPut(at(".cv-n"), p?.rows.length ? `<b>${n}</b> ${esc(tr("cv.changes"))}` : esc(cvTr("cv.blank", "cv.blank2")));
  const log = at(".cv-talk"), html = (talk.length || p ? "" : `<li class="agent hi">${esc(sp.v?.chat?.viewOnly ? tr("cv.hi3") : cvTr("cv.hi", "cv.hi2"))}</li>`) + talk.map((t) => `<li class="${t.who === "you" ? "you" : "agent"}">${esc(t.say)}${cvGoes(t.go)}</li>`).join("") + (busy ? `<li class="agent dots" role="status"><i></i><i></i><i></i><span>${esc(tr(cv.slow ? "cv.slow" : "cv.thinks"))}</span></li>` : "");
  const news = cvPut(log, html), card = at(".cv-card"); if (busy || look) cvGhost();
  cvPut(at(".cv-check"), look ? `<h3>${esc(p.ready ? cvTr("cv.readyto", "cv.readyto2") : tr("cv.lookt"))}</h3>${p.ready ? `<p class="cv-why">${esc(tr("cv.isready2"))}</p>` : ""}<div class="sp-rows">${spRows(p, true)}</div>${spLeft(p)}` : "");
  if (cvPut(card, look || busy || other && !q ? "" : q ? cvCard(q) : p?.rows.length ? `<h3>${esc(cvTr("cv.readyto", "cv.readyto2"))}</h3><p class="cv-why">${esc(tr("cv.isready2"))}</p>` : p ? `<h3>${esc(tr("cv.nothing"))}</h3><div class="cv-opts"><button type="button" class="primary" data-cvclose data-kind="open">${esc(tr("cv.without"))}</button>${CV_STEPS.slice(0, 2).map((a) => `<button type="button" data-cvask="${a.ask}" data-kind="quiet">${esc(tr("cv.tell", { w: tr("cv.p." + a.id) }))}</button>`).join("")}</div>` : "") && card.cvAsk !== cv.q) { card.cvAsk = cv.q; card.classList.remove("in"); void card.offsetWidth; card.classList.add("in"); }
  const zone = look && p.rows.some((r) => r.set === "project.timezone" && !sp.off.has(r.key));
  cvPut(at(".cv-end"), `${sp.err || (why_ && !busy) ? `<p class="cn-fix bad" role="alert">${ico("alert", "sm")}<span>${esc(sp.err || cv.err || tr("as_v.e." + asKey(why_)))}</span></p>${c.why && !sp.err ? `<button type="button" data-cvretry data-kind="quiet">${ico("refresh", "sm")}${esc(tr("cv.retry"))}</button>` : ""}` : ""}
    ${other && !look ? `<p class="meta">${esc(tr(q ? "cv.otherq" : talk.length && talk.at(-1).who === "you" ? "cv.othera" : "cv.other", { w: other }))}</p><button type="button" data-cvhere data-kind="quiet">${esc(tr("cv.here"))}</button>` : ""}
    ${look ? `<button type="button" class="primary big" data-spgo="${esc(p.id)}" data-kind="do" ${n && !sp.busy ? "" : "disabled"}>${sp.busy === "go" ? `<span class="spin"></span>` : ico("check", "sm")}${esc(tr(n === 1 ? "sp.go1" : "sp.gon", { n }))}</button><button type="button" data-cvlook="0" data-kind="quiet">${esc(tr("cv.more"))}</button><button type="button" class="linkish" data-spdrop="${esc(p.id)}">${esc(tr("sp.drop"))}</button><p class="as-safe">${ico("shield", "sm")} ${esc(tr(zone ? "sp.zone" : "sp.safe"))}</p>`
    : p?.rows.length && !busy ? `<button type="button" class="${p.ready || other && !q ? "primary big" : ""}" data-cvlook="1" data-kind="open">${ico("eye", "sm")}${esc(tr("cv.look"))}</button>` : ""}`);
  const form = at(".cv-say"), input = form.querySelector("input"), hint = q?.hint ? cvEg(input, q.hint) : tr(q?.choices?.length ? "cv.own_" : p?.ready ? "cv.also" : "cv.say");
  form.hidden = Boolean(look || other && !q); form.querySelector("button").disabled = Boolean(busy); if (input.placeholder !== hint) input.placeholder = hint;
  at(".cv-skip").textContent = p?.rows.length ? tr("cv.later") : cvTr("cv.skip", "wz.close"); at(".cv-lang").hidden = Boolean(p) || busy;
  // Who asks, and where the answers go. The person's own agent does the same from outside: what to paste, where, and who presses (a newcomer test, 29 Dec 2026).
  const foot = look || other || !cv.mode ? "" : `<p class="cv-who">${ico("shield", "sm")}<span>${esc(tr(cv.mode === "script" ? "cv.script" : "cv.claude"))} ${why(cv.mode === "script" ? "cv.scriptwhy" : "cv.claudewhy")}</span></p>${p?.rows.length ? "" : `<details class="cv-own"><summary>${esc(tr("cv.own"))}</summary><ol>
    <li><a href="#/keys/connect" data-cvleave>${esc(tr("sp.connect"))} ›</a> <span>${esc(tr("cv.own1"))}</span></li>
    <li><button type="button" data-copy="cvPrompt" data-kind="send">${ico("copy", "sm")}${esc(tr("cv.own2b"))}</button> <span>${esc(tr("cv.own2"))}</span></li>
    <li><span>${esc(tr("cv.own3"))}</span></li></ol><pre id="cvPrompt" hidden>${esc(spPrompt())}</pre></details>`}`;
  cvPut(at(".cv-foot"), foot);
  if (news || card.cvTop !== cv.q + look) { card.cvTop = cv.q + look; const mid = at(".cv-mid"); mid.scrollTop = look ? 0 : cvAnswered() ? log.offsetTop - mid.offsetTop : card.childElementCount ? card.offsetTop - mid.offsetTop - 6 : mid.scrollHeight; }  // last, when the answers under it have their height: the question itself stays in sight
}
function cvBuild() {
  document.body.insertAdjacentHTML("beforeend", `<dialog id="cv" class="cv" aria-labelledby="cvT"><section class="cv-chat">
    <div class="cv-head"><h2 id="cvT">${esc(tr("cv.t"))}</h2><button type="button" class="linkish cv-lang" data-cvlang lang="${lang === "ja" ? "en" : "ja"}">${lang === "ja" ? "English" : "日本語"}</button><button type="button" class="cv-skip" data-cvclose data-kind="quiet"></button></div>
    <ol class="cv-steps" aria-label="${esc(tr("cv.steps"))}"></ol>
    <div class="cv-mid"><ol class="cv-talk" role="log" aria-live="polite" aria-label="${esc(tr("cv.t"))}"></ol><div class="cv-card" aria-live="polite"></div><div class="cv-check"></div></div>
    <form class="cv-say" data-cvform="1"><input id="cvSay" maxlength="600" autocomplete="off" aria-label="${esc(tr("cv.say"))}"><button type="submit" class="primary icon" data-kind="ai" aria-label="${esc(tr("cv.send"))}">${ico("chev-r", "sm")}</button></form>
    <div class="cv-end"></div><div class="cv-foot meta"></div></section>
    <section class="cv-page" aria-label="${esc(tr("cv.page"))}">${cvField()}<ul class="cv-places">${cvPlacesHtml()}</ul><p class="cv-n" role="status"></p><div class="cv-cow" aria-hidden="true">${pxCow()}</div><div class="cv-fin" role="status"></div></section></dialog>`);
  const box = cvBox();
  box.addEventListener("close", () => { if (box.dataset.gone) return; clearInterval(cv.tick); clearTimeout(cv.walk); box.remove(); spPaint(); if (cv.over || cv.turn) return; cvKeep(false); if (atHome() && page === "home") renderHome(true); });
}
/** A page that is read again in the middle of the chat comes back to the chat; a tab that the browser brings back days later does not. */
const cvKeep = (on) => { try { on ? sessionStorage.setItem("lc.cv.open", `${cv.help ? "help" : "1"}:${Date.now()}`) : sessionStorage.removeItem("lc.cv.open"); } catch { /* private window */ } };
/** Open it. `first`: what the person has written already, their first answer. */
/** `help`: from the "?" of any page, for somebody who looks for something; it never asks the seven questions. */
async function cvOpen(first = "", ready = /** @type {any} */ (null), help = false) {
  if (cvIsOpen()) return;
  cv.help = help;
  Object.assign(cv, { busy: true, early: false, err: "", mine: first, look: false, picks: new Set(), over: false, q: "", at: "", x: null, turn: false }); sp.err = ""; cvKeep(true);
  cvBuild(); cvBox().showModal(); cvPaint();
  cv.tick = setInterval(() => cvPaint(), 30_000);  // the clock's hands
  try { const v = ready || await post("/api/setup", { action: "open", lang, help }); spKeep(v); cv.mode = v.chat.mode; cv.hello = v.chat.hello; }
  catch (e) { cv.err = e.message; }
  const box = /** @type {HTMLInputElement | null} */ (document.getElementById("cvSay")), typed = !first && cv.early && box?.value.trim(); Object.assign(cv, { busy: false, early: false });
  if (typed && !cv.err) box.value = "";  // who pressed Enter while the chat was opening is not asked to press it again
  if ((first || typed) && !cv.err) return cvTell(first || typed);
  cvPaint(); cvFocus();
}
/** With a mouse and a keyboard the cursor waits in the box; on a phone the keyboard would hide the answers to press. */
const cvFocus = () => { if (matchMedia("(pointer: fine)").matches && !cv.look) document.getElementById("cvSay")?.focus(); };
/** One answer. The pieces arrive on their own while it is worked in (spLoad, from the "setup" event). */
async function cvTell(text) {
  const say = text.trim(); if (!say || cv.busy) return;
  const sets = (cvPlan() ? cvPlan().questions?.[0] : cv.hello)?.sets;  // the question they see: if it is another one by now, nothing is taken
  Object.assign(cv, { busy: true, err: "", mine: say, look: false, slow: 0, asked: false }); cvPaint();
  const late = setTimeout(() => { cv.slow = 1; cvPaint(); }, 9000);
  try { spKeep(await post("/api/setup", { action: "say", text: say, lang, ...(sets ? { sets } : {}) })); cv.mode = sp.v.chat.mode; cv.hello = null; sp.wish = ""; lsSet("lc.sp.wish", ""); }
  catch (e) { cv.err = e.message; const i = document.getElementById("cvSay"); if (e.code === "secret") { sp.wish = ""; lsSet("lc.sp.wish", ""); } else if (i && !i.value) i.value = say; if (e.code === "conflict") await spLoad(); }  // a password does not come back into any box
  clearTimeout(late); Object.assign(cv, { busy: false, mine: "", slow: 0 }); cvPaint(); cvFocus();
}
/** A press on a place, or on a step: the question about it. */
async function cvAsk(about) {
  if (cv.busy || cvOther()) return;
  Object.assign(cv, { look: false, err: "", asked: true, q: "", busy: true }); cvPaint();  // until its question is here, no answer can be pressed
  try { const v = await post("/api/setup", { action: "ask", about, lang }); spKeep(v); cv.mode = v.chat.mode; cv.hello = v.chat.hello || cv.hello; } catch (e) { cv.err = e.message; }
  cv.busy = false; cvPaint(); cvFocus();
}
/** The person goes on here with what their agent began. */
async function cvHere() {
  if (cv.busy) return;
  Object.assign(cv, { busy: true, err: "", look: false }); cvPaint();
  try { const v = await post("/api/setup", { action: "here", lang }); spKeep(v); cv.mode = v.chat.mode; } catch (e) { cv.err = e.message; }
  cv.busy = false; cvPaint(); cvFocus();
}
/** It is set: the chat leaves, the sun is up over the finished page, and the studio opens on Today. */
async function cvEnd() {
  const box = cvBox(); if (!box?.open) return;
  cv.over = true; clearInterval(cv.tick); clearTimeout(cv.walk); cvKeep(false);
  const last = sp.v.last, bad = last.rows.some((r) => ["failed", "changed"].includes(r.state));
  try { sessionStorage.setItem("lc.cv.done", "1"); } catch { /* private window */ }
  location.hash = bad ? "#/setup" : "#/";  // what did not work is told there, row by row
  box.querySelector(".cv-fin").innerHTML = `<b>${esc(tr("cv.fin"))}</b><span>${esc(tr("cv.opens"))}</span>`; box.classList.add("over"); box.querySelector(".cv-page").style.setProperty("--p", "1");
  setTimeout(() => cvCow("nets", true), cvStill() ? 0 : 620);
  await Promise.all([new Promise((r) => setTimeout(r, cvStill() ? 300 : 1900)), cvWarm()]);
}
/** What Today shows is worked out while the finished studio is in sight, so that the way there never ends on "Loading". At most 12 seconds. */
const cvWarm = () => Promise.race([fetch("/api/overview").catch(() => null), new Promise((r) => setTimeout(r, 12_000))]);
/** On Today, once it is set up and nothing is filmed yet: the first video by name, what to film for it, and what the studio will make of it. */
function cvNextHtml() {
  const last = sp.v?.last; if (!last || last.undone) return "";
  const ok = last.rows.filter((r) => ["set", "same"].includes(r.state)), r = ok.find((x) => /^theme\./.test(x.set)); if (!r) return "";
  const v = r.type === "theme" ? r.to : null, title = v ? v.title : spSay(r.show?.title), shots = (v ? v.shots : spSay(r.show?.shots)) || [], kinds = ok.find((x) => x.type === "kinds")?.to || [];
  if (!title || !shots.length) return "";
  vkLoad();
  const own = vkOwnHtml(kinds, "btn");
  return `<section class="hm-next" aria-labelledby="hmNextT">${cvScene(v ? cvKind(`${cvAboutNow()} ${v.title} ${v.hook}`) : CV_SCENES[r.to] ? r.to : "any")}<div><h3 id="hmNextT">${esc(tr("cv.next.t", { t: title }))}</h3><p class="meta">${esc(tr("cv.next.s"))}</p>
    <ol>${shots.slice(0, 6).map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    <p class="meta">${kinds.length ? `${esc(tr("cv.next.k", { k: kinds.map(cvKindName).join(lang === "ja" ? "・" : ", ") }))} ` : ""}<a href="#/setup">${esc(tr("cv.next.c"))} ›</a></p>${own ? `<p class="hm-own">${own}</p>` : ""}</div></section>`;
}
/** A project with nothing in it starts with the chat, once; it can be left at once and is always on Settings. It opens when
    the studio is ready to talk, and not at all where nothing may be changed. Getting ready takes a moment: whoever has gone to
    another page by then, or has added videos, is not interrupted (1 Jan 2027: it covered the Footage page). */
let cvBusyHand = false;  // somebody has begun by themselves: the chat opened over Today under their finger (2 Jan 2027)
for (const k of ["pointerdown", "keydown"]) addEventListener(k, () => { cvBusyHand = true; }, { capture: true, once: true, passive: true });
function cvFirst() {
  const key = `lc.cv.first.${wsView?.running || ""}`;
  if (cv.first || !wsView?.running || inSample() || lsGet(key, "")) return;
  cv.first = true;
  (async () => { await spLoad(); if (sp.v.gone || sp.v.last) return;
    const v = await post("/api/setup", { action: "open", lang }).catch(() => null);
    if (!(atHome() && page === "home" && document.querySelector("#home .hm-one")) || cvBusyHand) { cv.first = false; return; }  // next time Today is empty
    if (v && !v.chat.helps && !document.querySelector("dialog[open]")) { lsSet(key, "1"); cvOpen("", v); } })();
}
/** On Today while a plan waits: what it is and how far, so that nobody loses it. */
function cvWaitsHtml() {
  if (!sp.v) { spLoad().then(() => { if ((cvPlan()?.rows.length || sp.v?.last) && atHome() && page === "home" && !cvIsOpen()) renderHome(true); }); return ""; }
  const p = sp.v.waiting; if (!p?.rows.length) return "";
  const name = p.rows.find((r) => r.set === "project.name")?.to || tr("sp.plan");
  return `<button type="button" class="cv-waits" data-cvopen data-kind="open">${pxCow()}<span><b>${esc(tr("cv.carry", { w: name }))}</b><small>${esc(tr(p.rows.length === 1 ? "sp.n1" : "sp.nn", { n: p.rows.length }))}</small></span></button>`;
}
try {
  const [again, at] = (sessionStorage.getItem("lc.cv.open") || "").split(":");
  if (sessionStorage.getItem("lc.cv.done")) { sessionStorage.removeItem("lc.cv.done"); setTimeout(() => toast(`${ico("check", "sm")} ${esc(tr("cv.done"))} <a href="#/setup">${esc(tr("sp.undo"))} ›</a>`, 12000), 1200); }
  else if (again && !(Date.now() - Number(at) < 600_000)) sessionStorage.removeItem("lc.cv.open");
  else if (again) setTimeout(() => { if (!document.querySelector("dialog[open]")) { cv.first = true; cvOpen("", null, again === "help"); } }, 700);
} catch { /* private window */ }
for (const [on, off] of [["pointerover", "pointerout"], ["focusin", "focusout"]]) {
  document.addEventListener(on, (e) => { const b = cvIsOpen() && e.target.closest?.("[data-cvpick]"); if (b && (on === "pointerover" ? e.pointerType === "mouse" : b.matches(":focus-visible"))) cvGhost(b.dataset.cvpick); });
  document.addEventListener(off, (e) => { const b = cvIsOpen() && e.target.closest?.("[data-cvpick]"); if (b && !b.contains(e.relatedTarget)) cvGhost(); });
}
/* While the chat opens its button is off, and a form with its button off hears no Enter: it is kept, and sent when the chat is there. */
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing && e.target.id === "cvSay" && cv.busy) cv.early = true; });
document.addEventListener("submit", (e) => {
  if (!e.target.matches?.("[data-cvform]")) return;
  e.preventDefault(); const i = document.getElementById("cvSay"), text = i.value.trim();
  if (!text || cv.busy) return i.focus();
  i.value = ""; cvTell(text);
});
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-cvopen], [data-cvclose], [data-cvleave], [data-cvpick], [data-cvpicked], [data-cvlook], [data-cvoff], [data-cvhere], [data-cvretry], [data-cvask], [data-cvtell], [data-cvlang]"); if (!b) return;
  const d = b.dataset;
  if ("cvopen" in d) return void cvOpen("", null, d.cvopen === "help");
  if ("cvclose" in d || "cvleave" in d) return cvBox().close();
  if ("cvask" in d) return void cvAsk(d.cvask);
  if ("cvtell" in d) return void cvTell(d.cvtell);
  if ("cvlang" in d) { const old = cvBox(); cv.turn = true; old.dataset.gone = "1"; old.close(); old.remove(); clearInterval(cv.tick); clearTimeout(cv.walk); setLang(lang === "ja" ? "en" : "ja"); return void cvOpen("", null, cv.help); }
  if ("cvpicked" in d) return void cvTell([...(cv.picks.size ? cv.picks : (cvPlan()?.questions?.[0] || cv.hello)?.best || [])].join(", "));
  if ("cvpick" in d) { const q = cvPlan()?.questions?.[0] || cv.hello; if (!q?.many) return void cvTell(d.cvpick);
    if (d.slot && !cv.picks.size) for (const x of q.best || []) cv.picks.add(x);  // "Take out" on a suggested one leaves the others: it kept the one that was pressed
    cv.picks[cv.picks.has(d.cvpick) ? "delete" : "add"](d.cvpick); if (cvVideo(d.cvpick) && cv.picks.size > 3) cv.picks.delete([...cv.picks][0]); cvPaint(); return cvGhost(cv.picks.has(d.cvpick) ? d.cvpick : ""); }
  if ("cvlook" in d) { cv.look = d.cvlook === "1"; return cvPaint(); }
  if ("cvoff" in d) { sp.off[sp.off.has(d.cvoff) ? "delete" : "add"](d.cvoff); return cvPaint(); }
  if ("cvhere" in d) return void cvHere();
  cvTell(cvPlan()?.talk?.filter((t) => t.who === "you").at(-1)?.say || "");
});
Object.assign(I18N.en, {
  "cv.t": "Let us build your studio", "cv.own": "Use my own AI agent", "cv.own1": "Once.", "cv.own2b": "Copy the request", "cv.own2": "Paste it into Claude Code, Cursor or another agent.", "cv.own3": "It fills this page. You check it and press, not your agent.", "cv.skip": "Skip", "cv.later": "Later", "cv.say": "Your answer", "cv.own_": "Or say it your way", "cv.also": "Anything else? Say it here", "cv.eg": "For example: {w}", "cv.send": "Send", "cv.page": "Your studio so far", "cv.steps": "What we go through", "cv.isdone": "done",
  "cv.t2": "Ask, or change something", "cv.hi2": "Lost? Ask me. Want something to be different? Say it. What you do not name stays as it is.", "cv.hi3": "Lost? Ask me. This is a second studio, for looking only.", "cv.askfor": "Ask", "cv.doors": "Change", "cv.else": "Something else?", "cv.gofilm": "Open the video", "cv.blank2": "This is your studio now.", "cv.readyto2": "This is what changes.",
  "cv.hi": "Seven short questions, and your studio is ready to use. Press an answer, or type your own. You can change everything later.", "cv.blank": "This is your studio, still a drawing. Each answer builds a part of it.", "cv.changes": "ready to set up", "cv.thinks": "Building it in", "cv.slow": "Still building. You can go on typing.",
  "cv.p.name": "Name", "cv.p.about": "What it is", "cv.p.clock": "Clock", "cv.next.t": "First video: {t}", "cv.next.s": "Film these with your phone, a few seconds each, then add them above.", "cv.next.k": "It will be made as: {k}.", "cv.next.c": "See the setup",
  "cv.p.film": "Your videos", "cv.s.film": "Kind", "cv.p.nets": "Where it goes", "cv.p.week": "Every week", "cv.p.rules": "House rules", "cv.p.more": "Also", "cv.s.name": "Name", "cv.s.about": "Topic", "cv.s.clock": "Clock", "cv.s.nets": "Networks", "cv.s.week": "Pace", "cv.s.rules": "Rules", "cv.w.film": "Film", "cv.w.make": "Make", "cv.w.post": "Post", "cv.w.filmday": "Film day", "cv.k.how-made": "How it is made", "cv.k.come-visit": "A place to visit", "cv.k.day-here": "A day here", "cv.k.cafe": "Cafe", "cv.k.guesthouse": "Guesthouse", "cv.k.campsite": "Campsite", "cv.k.shop": "Shop", "cv.k.restaurant": "Restaurant", "cv.yourname": "Your name", "cv.first": "Your first video", "cv.newest": "Your newest video", "cv.shots": "Film this", "cv.tell": "Tell me: {w}", "cv.change": "Change: {w}",
  "cv.best": "Suggested", "cv.this": "Use this one", "cv.these": "Use these {n}", "cv.sug": "Use the {n} suggested", "cv.readyto": "Your studio is ready to set up.", "cv.isready2": "Look it over. Press a part of the picture to change it.", "cv.nothing": "Nothing is set yet.", "cv.without": "Start without it",
  "cv.look": "Check it", "cv.lookt": "Before and after", "cv.more": "Change something", "cv.out": "Leave out: {w}", "cv.back": "Put back: {w}", "cv.aweek": "{n} a week", "cv.noprices": "No prices", "cv.prices": "Prices are fine", "cv.carry": "Carry on: {w}",
  "cv.retry": "Try again", "cv.other": "{w} is building this with you. Answer there.", "cv.here": "Go on here instead", "cv.otherq": "{w} asks this. It gets your answer.", "cv.othera": "{w} gets your answer. Tell it to go on.", "cv.had": "Set that way already", "cv.fin": "This is your studio.", "cv.opens": "Opening it", "cv.done": "Your studio is set up.",
  "cv.claude": "Claude answers here, on your own plan. Nothing changes until you press.", "cv.claudewhy": "Your answers and the studio's settings go to Claude through Claude Code on this computer. Never type a password or a key here.", "cv.script": "Set questions. Nothing leaves this computer, and nothing changes until you press.", "cv.scriptwhy": "With Claude Code on this computer, or your own AI agent, this becomes a real chat.",
});
Object.assign(I18N.ja, {
  "cv.t": "スタジオを一緒に作りましょう", "cv.own": "自分のAIエージェントを使う", "cv.own1": "最初の一度だけ。", "cv.own2b": "お願い文をコピー", "cv.own2": "Claude CodeやCursorなどに貼り付けます。", "cv.own3": "このページが埋まっていきます。確かめて押すのは、エージェントではなくあなたです。", "cv.skip": "あとで", "cv.later": "続きはあとで", "cv.say": "答えを書く", "cv.own_": "自分の言葉でも書けます", "cv.also": "ほかに希望があれば、書いてください", "cv.eg": "例：{w}", "cv.send": "送る", "cv.page": "今のスタジオ", "cv.steps": "質問の流れ", "cv.isdone": "済み",
  "cv.t2": "聞く・変える", "cv.hi2": "迷ったら聞いてください。変えたいことも、そのまま書けます。ほかは、そのままです。", "cv.hi3": "迷ったら聞いてください。ここは、見るための2つめのスタジオです。", "cv.askfor": "聞く", "cv.doors": "変える", "cv.else": "ほかのことを聞く・変える", "cv.gofilm": "動画を開く", "cv.blank2": "これが今のスタジオです。", "cv.readyto2": "変わるのは、ここです。",
  "cv.hi": "短い質問が7つ。終わればすぐ使えます。答えを押すか、自由に書いてください。あとから全部変えられます。", "cv.blank": "まだ下絵のスタジオです。答えるたびに、できていきます。", "cv.changes": "件、準備ができました", "cv.thinks": "反映しています", "cv.slow": "まだ反映しています。続けて書いても大丈夫です。",
  "cv.p.name": "名前", "cv.p.about": "何についてか", "cv.p.clock": "時計", "cv.next.t": "最初の動画：{t}", "cv.next.s": "スマホで数秒ずつ撮って、上の枠に入れてください。", "cv.next.k": "作り方：{k}。", "cv.next.c": "設定を見る",
  "cv.p.film": "動画", "cv.s.film": "種類", "cv.p.nets": "出す場所", "cv.p.week": "毎週", "cv.p.rules": "決まりごと", "cv.p.more": "そのほか", "cv.s.name": "名前", "cv.s.about": "内容", "cv.s.clock": "時計", "cv.s.nets": "投稿先", "cv.s.week": "本数", "cv.s.rules": "決まり", "cv.w.film": "撮る", "cv.w.make": "作る", "cv.w.post": "出す", "cv.w.filmday": "撮る日", "cv.k.how-made": "手作りのもの", "cv.k.come-visit": "訪れる場所", "cv.k.day-here": "毎日の暮らし", "cv.k.cafe": "カフェ", "cv.k.guesthouse": "ゲストハウス", "cv.k.campsite": "キャンプ場", "cv.k.shop": "お店", "cv.k.restaurant": "レストラン", "cv.yourname": "お名前", "cv.first": "最初の動画", "cv.newest": "いちばん新しい動画", "cv.shots": "撮るもの", "cv.tell": "教える：{w}", "cv.change": "変える：{w}",
  "cv.best": "おすすめ", "cv.this": "これにする", "cv.these": "この{n}つにする", "cv.sug": "おすすめの{n}つにする", "cv.readyto": "スタジオの準備ができました。", "cv.isready2": "見てみてください。直したいところは、絵を押せば変えられます。", "cv.nothing": "まだ何も決まっていません。", "cv.without": "このまま始める",
  "cv.look": "確かめる", "cv.lookt": "変更の前と後", "cv.more": "直したい", "cv.out": "外す：{w}", "cv.back": "戻す：{w}", "cv.aweek": "週{n}本", "cv.noprices": "値段は出さない", "cv.prices": "値段を出してよい", "cv.carry": "続きをする：{w}",
  "cv.retry": "もう一度", "cv.other": "{w}と話しながら作っています。答えはそちらへ。", "cv.here": "ここで続ける", "cv.otherq": "{w}からの質問です。答えは{w}に届きます。", "cv.othera": "答えを{w}に渡します。続けるように伝えてください。", "cv.had": "もうこの設定です", "cv.fin": "これがあなたのスタジオです。", "cv.opens": "開いています", "cv.done": "スタジオの設定ができました。",
  "cv.claude": "Claudeがお答えします（ご自分のプランで動きます）。押すまで何も変わりません。", "cv.claudewhy": "答えとスタジオの設定は、このパソコンのClaude CodeからClaudeに送られます。パスワードやキーは書かないでください。", "cv.script": "決まった質問です。このパソコンの外には何も送りません。押すまで何も変わりません。", "cv.scriptwhy": "このパソコンのClaude Codeや、ご自分のAIエージェントを使うと、自由に話せます。",
});
