/* The how-to pages that are drawn, not filmed (idea, install-windows, install-mac .html): the cow, small pictures, and the
   words in the language after the # of the address. go(scene) moves on; scripts/howto/steps.mjs calls it. */
const L = location.hash === "#ja" ? "ja" : "en";
document.documentElement.lang = L;
const COW = ["k...............h....h..", "k...............hhkkhh..", "kk.kkkkkkkkkkkk.kwwwwk..", ".kkwwkkkwwwwkkwkkwwwwkk.", "..kwwkkkwwwwkkwwkwwwwwk.", "..kwwwkwwwwwwwwwkwkwkwk.", "..kwwwwwwkkwwwwwkwwwwwk.", "..kwkkwwwkkkwwwwkpppppk.", "..kwkkkwwwkwwwwwkpdpdpk.", "..kwwkwwwwwwwwwwkpppppk.", "..kwwwwwwwwwwwwwwkkkkk..", "..kwwkkwwpppwwkwwk......", "..kwk.kwkkkkkwk.kwk.....", "..kwk.kwk...kwk.kwk.....", "..kkk.kkk...kkk.kkk....."];
const INK = { k: "#111", w: "#fff", h: "#ffeeb0", p: "#ff9eb8", d: "#b3476a" };
const cow = () => `<svg class="cow" viewBox="0 0 24 15" shape-rendering="crispEdges" aria-hidden="true">${COW.map((r, y) => [...r].map((c, x) => (c === "." ? "" : `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${INK[c]}"/>`)).join("")).join("")}</svg>`;
const SCENES = {
  fire: '<rect width="9" height="9" fill="#26324d"/><path d="M0 7h9v2H0z" fill="#3b2a20"/><path d="M4.5 2.4c1.8 1.6 2.2 2.8 1.6 4.4H2.9c-.6-1.6.2-2.8 1.6-4.4z" fill="#ff7a2f"/><path d="M4.5 4.6c.8.7 1 1.4.7 2.2H3.8c-.3-.8 0-1.500.7-2.200z" fill="#ffd23f"/>',
  hill: '<rect width="9" height="9" fill="#a8dcff"/><circle cx="7" cy="2" r="1" fill="#ffd23f"/><path d="M0 7l3-3.500 2 2 1.500-1.500L9 7v2H0z" fill="#4fae69"/>',
  cup: '<rect width="9" height="9" fill="#ffe3b8"/><path d="M2.500 4h3.500v2.200a1.200 1.200 0 0 1-1.200 1.200H3.700A1.200 1.200 0 0 1 2.500 6.200z" fill="#fff"/><path d="M6 4.500h1.200v1.400H6" fill="none" stroke="#fff" stroke-width=".5"/><path d="M3.500 3.200c0-.6.500-.6.500-1.200M4.900 3.200c0-.6.500-.6.500-1.200" stroke="#b98a55" stroke-width=".3" fill="none"/>',
  sea: '<rect width="9" height="9" fill="#ffc7a1"/><circle cx="4.500" cy="4.400" r="1.500" fill="#fff3c4"/><path d="M0 5h9v4H0z" fill="#2f86c9"/><path d="M1 6.300h2M5 7.200h2.500" stroke="#bfe4ff" stroke-width=".3"/>',
  flower: '<rect width="9" height="9" fill="#c8f0c6"/><path d="M4.500 8.500V4.500" stroke="#2f8a4d" stroke-width=".5"/><g fill="#ff7fa6"><circle cx="4.500" cy="2.700" r=".9"/><circle cx="3.300" cy="3.600" r=".9"/><circle cx="5.700" cy="3.600" r=".9"/><circle cx="3.800" cy="4.800" r=".9"/><circle cx="5.200" cy="4.800" r=".9"/></g><circle cx="4.500" cy="3.800" r=".7" fill="#ffd23f"/>',
  house: '<rect width="9" height="9" fill="#d9ccff"/><path d="M0 7.200h9v1.800H0z" fill="#6fbf80"/><path d="M2.200 4.500h4.600v3H2.200z" fill="#fff"/><path d="M1.600 4.700L4.500 2.300l2.900 2.400z" fill="#d6452f"/><path d="M4 5.800h1.100v1.700H4z" fill="#7a4a2b"/>',
};
const pic = (name) => `<svg viewBox="0 0 9 9" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[name]}</svg>`;
const say = (en, ja) => (L === "ja" ? ja : en);
document.querySelectorAll("[data-en]").forEach((e) => { e.textContent = say(e.dataset.en, e.dataset.ja); });
document.querySelectorAll("[data-cow]").forEach((e) => { e.innerHTML = cow(); });
/* The setup window, in the words of scripts/bootstrap/windows.ps1 and mac.sh. */
window.setup = (folder, key) => {
  const bar = (n) => `<i>[${"#".repeat(n)}${".".repeat(40 - n)}]</i> ${n * 2.5}%`, rows = [
    [0, "L A Z Y C O W   S T U D I O   S E T U P"], [300, ""],
    [900, `<b>${say("Step 2 of 8", "手順 2/8")}</b>  ${say("Choosing folders", "フォルダを決めます")}`], [100, bar(5)], [700, `${say("Footage folder", "素材のフォルダ")} [${folder}]  <b>${key}</b>`], [900, ""],
    [500, `<b>${say("Step 8 of 8", "手順 8/8")}</b>  ${say("Shortcuts", "ショートカット")}`], [900, bar(40)], [500, ""], [200, `<b>${say("SETUP COMPLETE.", "準備ができました。")}</b>`]];
  let t = 300; for (const [wait, row] of rows) { t += wait; setTimeout(() => { document.getElementById("log").innerHTML += `${row}\n`; }, t); }
};
window.go = (s) => { document.body.dataset.s = s; window.onscene?.(s); };
