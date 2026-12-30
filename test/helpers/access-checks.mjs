/**
 * FILE: test/helpers/access-checks.mjs
 * PURPOSE: What a person who cannot see well, or works without a mouse, needs from the page on the screen, measured in the browser.
 * OVERVIEW: accessFaults() runs inside the page (page.evaluate). It returns one line per fault:
 *             contrast  words under 4.5:1 on what is painted behind them (3:1 from 24 px, or 18.7 px bold)
 *             name      a control a screen reader cannot name, or names only with a sign
 *             ring      a control that looks the same with and without the keyboard on it, or has a ring under 3:1
 *             moves     a control that jumps when the keyboard reaches it
 *             page      not exactly one name of the page (h1), or no main part
 * NOTES: Left out: words on a photo (their ground cannot be read from the styles), a network's own mark, and a number as large as a sign
 *        that only decorates (aria-hidden, 100 px and more). Press Tab once before calling it, so that the
 *        browser shows the keyboard's ring.
 */
export const accessFaults = () => {
  const out = [], cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true }), memo = {};
  const rgb = (c) => memo[c] ??= (() => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; })();
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => c.slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const who = (e) => { const p = []; for (let x = e; x && p.length < 3 && x !== document.body; x = x.parentElement) p.unshift(x.tagName.toLowerCase() + (x.id ? `#${x.id}` : "") + (typeof x.className === "string" && x.className.trim() ? `.${x.className.trim().split(/\s+/).slice(0, 2).join(".")}` : "")); return p.join(" > "); };
  /* The colour behind something: its own ground and its parents', painted over each other. Nothing for a picture. */
  const ground = (e) => {
    const st = [];
    for (let x = e; x; x = x.parentElement) {
      const s = getComputedStyle(x), c = rgb(s.backgroundColor);
      if (c[3] < 1 && /url\((?!"data:)/.test(s.backgroundImage)) return null;
      if (c[3] < 1 && /gradient/.test(s.backgroundImage) && !/\b[0-3]px\b/.test(s.backgroundSize)) return null;
      if (c[3] > 0) st.push(c);
      if (c[3] >= 0.995) break;
      if (/absolute|fixed/.test(s.position) && !st.length) {  // it may lie on a picture that is no parent of it
        const r = x.getBoundingClientRect(), under = document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (under.some((y) => /^(img|video|canvas)$/i.test(y.tagName))) return null;
      }
    }
    return st.reverse().reduce((a, c) => over(c, a), [255, 255, 255, 1]);
  };
  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), done = new Set();
  for (let n; (n = words.nextNode());) {
    const e = n.parentElement;
    if (!n.data.trim() || done.has(e) || /^(SCRIPT|STYLE|OPTION|NOSCRIPT)$/.test(e.tagName)) continue;
    done.add(e);
    if (!seen(e) || e.closest("[disabled], [aria-disabled=true], .sr, .sr-only, svg, .logo-ch")) continue;
    const s = getComputedStyle(e), bg = ground(e); if (!bg || (e.ariaHidden === "true" && parseFloat(s.fontSize) >= 100)) continue;
    let see = rgb(s.color)[3]; for (let x = e; x; x = x.parentElement) see *= Number(getComputedStyle(x).opacity);
    const size = parseFloat(s.fontSize), need = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5, v = ratio(over([...rgb(s.color).slice(0, 3), see], bg), bg);
    if (v < need - 0.02) out.push(`contrast ${v.toFixed(2)}: ${who(e)} "${n.data.trim().slice(0, 30)}"`);
  }
  const text = (e) => { const c = /** @type {Element} */ (e.cloneNode(true)); c.querySelectorAll("[aria-hidden=true], select, textarea").forEach((x) => x.remove()); return [c.textContent, ...[...c.querySelectorAll("[alt], [aria-label]")].map((x) => x.getAttribute("alt") || x.getAttribute("aria-label"))].join(" ").trim(); };
  const field = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName);
  const name = (e) => e.getAttribute("aria-label")?.trim() || (e.getAttribute("aria-labelledby") || "").split(/\s+/).map((i) => i && document.getElementById(i)?.textContent || "").join(" ").trim()
    || [...(e.labels || [])].map(text).join(" ").trim() || (field(e) ? "" : text(e)) || e.title?.trim() || "";
  const controls = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch]')].filter(seen);
  for (const e of controls) { const nm = name(e); if (!nm) out.push(`name none: ${who(e)}`); else if (!field(e) && !/[\p{L}\p{N}]/u.test(nm)) out.push(`name only a sign "${nm}": ${who(e)}`); }
  const still = document.head.appendChild(Object.assign(document.createElement("style"), { textContent: "*, *::before, *::after { transition: none !important; }" }));
  const look = (e) => { const s = getComputedStyle(e); return [s.outlineColor, s.outlineWidth, s.outlineStyle, s.boxShadow].join("|"); }, at = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); };
  const tried = new Set();
  for (const e of controls) {
    const k = who(e); if (e.disabled || e.tabIndex < 0 || tried.has(k) || /** @type {HTMLInputElement} */ (e).type?.match(/checkbox|radio|file/)) continue;
    tried.add(k); /** @type {HTMLElement} */ (document.activeElement)?.blur(); const was = look(e), stood = at(e); e.focus({ preventScroll: true }); if (document.activeElement !== e || !e.matches(":focus-visible")) continue;
    const s = getComputedStyle(e), bg = e.parentElement && ground(e.parentElement);
    if (!e.matches(".skipkey") && at(e).split(",").some((v, i) => Math.abs(Number(v) - Number(stood.split(",")[i])) > 4)) out.push(`moves ${stood} to ${at(e)}: ${k}`);
    if (look(e) === was) { out.push(`ring none: ${k}`); continue; }
    const lines = [...s.boxShadow.matchAll(/((?:rgba?|oklch|oklab|color)\([^)]*\)) 0px 0px 0px/g)].map((m) => m[1]); if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth)) lines.push(s.outlineColor);
    const best = bg && Math.max(0, ...lines.map((c) => ratio(over(rgb(c), bg), bg))); if (bg && best < 2.98) out.push(`ring ${best.toFixed(2)}: ${k}`);
  }
  /** @type {HTMLElement} */ (document.activeElement)?.blur(); still.remove();
  const top = [...document.querySelectorAll('h1, [role=heading][aria-level="1"]')].filter((e) => e.checkVisibility()).length; if (top !== 1) out.push(`page: ${top} names (h1)`);
  if (![...document.querySelectorAll("main, [role=main]")].some(seen)) out.push("page: no main part");
  return out;
};
