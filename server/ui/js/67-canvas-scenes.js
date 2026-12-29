/* ---------- The little pictures of the canvas (29 Dec 2026) ----------
   What a person makes videos of, as a pixel picture that moves: in the shop window of the studio, on the screen that plays the
   first video, and on the answers to press. Each is 48 by 30 squares; what matters stands in the middle 24, which is all an
   upright screen shows. One line a layer: "colour x y w h", or "^colour x y rows" for a peak; {name …} is a part that moves. */
const CV_INK = { k: "#1b1b1f", w: "#ffffff", y: "#ffd23f", p: "#ff9cb8", g: "#6fdc8c", G: "#2f9e55", b: "#7cc4ff", B: "#3f74d9", r: "#ff5a3c", o: "#e9a24f", n: "#a8693f", d: "#5b3524", c: "#fff1cf", v: "#bfa5ff", m: "#8a97cf", s: "#cfd6e6", N: "#1b2250", e: "#33406f" };
const CV_SCENES = {
  cafe: "c 0 0 48 30|b 3 4 9 11|w 7 4 1 11|w 3 9 9 1|k 23 -40 1 43|y 20 3 7 2|n 0 23 48 7|d 0 23 48 1|w 17 13 13 9|s 27 13 3 9|d 18 13 9 1|w 30 15 4 1|w 33 15 1 5|w 30 19 4 1|w 13 22 21 1|w 2 22 10 1|o 4 19 6 3|o 3 20 8 1|k 38 13 7 10|k 36 15 2 1|r 39 11 5 2|{steam w 20 8 1 3;w 21 5 1 3;w 24 9 1 2;w 25 6 1 3;w 24 3 1 3}",
  guesthouse: "v 0 0 48 30|b 18 3 12 11|{rise y 21 8 6 6}|G 18 12 12 2|v 17 15 14 11|w 17 2 14 1|w 17 14 14 1|w 17 3 1 11|w 30 3 1 11|w 24 3 1 11|n 0 26 48 4|d 0 26 48 1|n 12 14 2 12|w 14 21 22 3|w 14 17 6 4|r 20 18 16 5|p 20 18 2 5|n 14 24 22 1|n 34 25 2 1|k 41 18 1 8|{glow y 38 13 7 5}|n 4 20 6 1|n 6 21 2 5|g 5 15 4 3|w 6 18 2 2",
  campsite: "N 0 0 48 30|{glow w 5 4 1 1;w 14 7 1 1;w 41 9 1 1;w 30 3 1 1}|w 20 2 1 1|w 45 3 1 1|c 36 4 4 4|^e 6 10 13|^e 43 12 11|G 0 23 48 7|^r 22 10 13|^d 22 17 6|n 32 23 6 1|{fire r 33 18 4 5;y 34 20 2 3;r 34 16 1 2}|{glow o 30 24 10 1}",
  shop: "g 0 0 48 30|w 3 3 42 22|n 5 11 38 1|n 5 20 38 1|v 7 6 4 5|r 12 8 3 3|y 34 5 4 6|b 39 8 3 3|B 7 15 3 5|p 11 17 4 3|o 35 16 5 4|G 41 14 2 6|G 0 25 48 5|k 0 25 48 1|{hop p 18 13 12 12;r 23 13 2 12;r 18 17 12 2;r 21 11 2 2;r 25 11 2 2}",
  restaurant: "p 0 0 48 30|w 0 14 48 9|s 6 14 1 9|s 14 14 1 9|s 22 14 1 9|s 30 14 1 9|s 38 14 1 9|k 0 25 48 5|k 13 20 17 2|k 14 22 15 1|k 30 20 9 1|{fire r 16 23 3 2;y 20 23 3 2;r 24 23 3 2}|{toss r 16 15 3 2;G 21 13 3 2;o 25 16 3 2;y 19 18 2 1}|k 5 3 1 7|k 3 10 5 3|k 41 3 1 9|k 40 12 3 3",
  "how-made": "o 0 0 48 30|c 4 4 9 9|n 5 5 7 7|k 36 4 1 8|k 35 12 3 4|k 41 4 1 6|k 40 10 3 2|n 0 24 48 6|d 0 24 48 1|k 15 23 18 1|B 20 12 8 10|B 18 14 12 6|B 21 10 6 1|b 20 14 2 5|{turn w 19 16 3 1;w 24 16 3 1;w 21 18 3 1;w 26 18 3 1}|w 38 22 6 2|r 4 21 7 3|k 9 19 1 2",
  "come-visit": "b 0 0 48 30|{rise y 33 3 6 6}|^m 24 5 15|^w 24 5 4|^m 7 11 9|^m 42 12 8|B 0 20 48 10|{drift w 21 13 1 6;r 22 14 4 4;n 18 19 11 1;n 19 20 9 1}|g 0 26 48 4|G 4 24 3 2|G 40 24 4 2|{glow w 10 22 5 1;w 32 23 6 1}",
  "day-here": "b 0 0 48 30|{cross y 2 3 5 5}|g 0 24 48 6|w 15 12 18 12|^r 24 5 7|n 22 17 4 7|{glow y 17 15 3 3;y 28 15 3 3}|n 6 18 1 6|G 3 12 7 6|G 4 10 5 2|n 40 20 1 4|G 37 15 7 5|c 22 24 4 6",
  // the broad kinds of video (shared/video-kinds.json)
  advert: "y 0 0 48 30|{glow r 38 5 6 1;r 40 10 6 1;r 38 15 6 1;r 3 6 5 1;r 3 14 5 1}|w 13 9 8 8|w 21 7 4 12|w 25 5 4 16|w 29 3 4 20|r 33 3 2 20|k 13 17 5 8|k 11 11 2 4|p 21 12 12 2|G 0 26 48 4",
  explainer: "B 0 0 48 30|w 9 3 30 20|{hop k 20 6 8 2;k 26 8 2 4;k 23 11 4 2;k 23 13 2 2;r 23 16 2 2}|n 22 23 4 5|n 17 27 14 2|{glow y 11 5 3 3;y 34 5 3 3}",
  viral: "p 0 0 48 30|{rise r 17 8 5 4;r 26 8 5 4;r 15 10 18 5;r 17 15 14 3;r 20 18 8 2;r 22 20 4 2}|w 18 10 2 2|{glow y 5 5 3 3;y 40 8 3 3;y 8 21 3 3;y 37 22 3 3}|k 0 28 48 2|{drift r 6 28 12 2}",
  teaching: "o 0 0 48 30|n 6 2 36 21|G 8 4 32 17|{glow y 12 7 3 2;y 12 11 3 2;y 12 15 3 2}|w 17 7 14 2|w 17 11 18 2|w 17 15 10 2|d 0 25 48 5|w 30 23 6 2|r 14 22 6 3",
  animation: "v 0 0 48 30|k 0 0 48 5|k 0 25 48 5|w 3 1 4 3|w 11 1 4 3|w 19 1 4 3|w 27 1 4 3|w 35 1 4 3|w 43 1 4 3|w 3 26 4 3|w 11 26 4 3|w 19 26 4 3|w 27 26 4 3|w 35 26 4 3|w 43 26 4 3|m 10 17 5 5|m 16 12 5 5|{hop y 22 10 8 8;y 23 9 6 10;y 21 11 10 6;k 24 12 1 2;k 27 12 1 2;r 24 15 4 1}|m 34 15 4 4",
  vlog: "b 0 0 48 30|{cross y 4 3 5 5}|G 0 24 48 6|k 16 2 16 23|c 18 4 12 18|d 21 7 6 3|o 21 9 6 6|k 22 11 1 1|k 25 11 1 1|r 23 13 2 1|B 20 15 8 7|{glow r 27 5 2 2}|k 23 25 2 5",
  travel: "b 0 0 48 30|{glow w 5 9 9 2;w 36 5 8 2}|^m 8 14 11|^w 8 14 3|^G 40 17 9|{drift w 14 9 19 3;w 31 7 3 3;w 12 6 3 4;B 17 10 2 1;B 21 10 2 1;B 25 10 2 1;s 20 12 6 4}|G 0 26 48 4",
  music: "N 0 0 48 30|{glow w 6 4 1 1;w 41 6 1 1;w 38 14 1 1;w 9 13 1 1}|n 0 25 48 5|k 17 5 14 18|k 15 7 18 14|k 13 10 22 8|{turn m 17 9 4 1;m 27 18 4 1;m 28 9 2 1}|r 21 11 6 6|w 23 13 2 2|w 35 4 2 11|w 33 14 3 2|c 39 20 5 5|{steam w 40 16 1 2;w 42 15 1 2}",
  dj: "k 0 0 48 30|{glow v 5 0 3 18;p 14 0 3 9;b 32 0 3 9;g 40 0 3 18}|o 21 5 6 6|d 21 4 6 2|r 19 6 2 4|r 27 6 2 4|y 19 11 10 8|{hop y 14 9 5 2;y 29 9 5 2}|m 6 19 36 9|w 10 17 9 3|w 29 17 9 3|{turn r 12 18 2 1;r 34 18 2 1}|{glow y 21 21 2 2;p 25 21 2 2;b 21 24 2 2;g 25 24 2 2}",
  product: "c 0 0 48 30|k 16 2 16 26|w 18 5 12 19|{hop p 19 7 3 3;b 23 7 3 3;g 27 7 2 3}|y 19 12 10 5|s 19 18 10 1|s 19 20 7 1|{glow r 24 21 5 2}|k 22 25 4 1|v 5 20 7 7|G 36 18 7 9",
  behind: "d 0 0 48 30|r 0 0 9 30|r 39 0 9 30|p 3 0 2 30|p 43 0 2 30|r 0 0 48 4|y 0 4 48 1|k 17 9 12 8|k 29 11 4 4|w 19 6 3 3|w 24 6 3 3|{glow r 18 10 2 2}|k 22 17 2 5|k 19 21 2 8|k 25 21 2 8|k 22 22 2 7",
  event: "N 0 0 48 30|{glow y 6 3 1 1;y 43 4 1 1}|w 0 5 48 1|r 4 6 4 3|y 12 6 4 3|g 20 6 4 3|p 28 6 4 3|b 36 6 4 3|{toss y 11 13 1 1;p 19 11 1 1;g 27 12 1 1;r 36 13 1 1;b 23 14 1 1}|{hop o 12 18 4 4;B 11 22 6 8;o 30 18 4 4;r 29 22 6 8}|o 21 19 4 4|G 20 23 6 7|v 3 23 6 7|y 39 23 6 7",
  any: "y 0 0 48 30|g 0 24 48 6|^G 8 18 6|^G 41 17 7|k 17 9 13 9|k 30 11 3 5|w 20 11 6 5|k 22 12 3 3|k 19 7 4 2|{glow r 27 10 2 2}|k 23 18 2 2|k 20 20 1 5|k 27 20 1 5|k 21 19 6 1",
};
/** The picture of a kind of place. `mid`: only the middle, for an upright screen; its wall or its sky goes on above it. */
function cvScene(id, mid = false) {
  const rect = (one) => { const [c, x, y, w, h] = one.trim().split(" "), n = [x, y, w, h].map(Number);
    return c[0] === "^" ? Array.from({ length: n[2] }, (_, i) => `<path fill="${CV_INK[c[1]]}" d="M${n[0] - i} ${n[1] + i}h${2 * i + 1}v1.05h-${2 * i + 1}z"/>`).join("") : `<path fill="${CV_INK[c]}" d="M${n[0]} ${n[1]}h${n[2]}v${n[3]}h-${n[2]}z"/>`; };
  return `<svg class="cv-scene" viewBox="${mid ? "11 0 26 30" : "0 0 48 30"}" preserveAspectRatio="xMidYMax ${mid ? "meet" : "slice"}" style="background:${CV_INK[(CV_SCENES[id] || CV_SCENES.any)[0]]}" shape-rendering="crispEdges" aria-hidden="true">${(CV_SCENES[id] || CV_SCENES.any).split("|").map((s) => { const m = /^\{(\w+) (.*)\}$/.exec(s); return m ? `<g class="m-${m[1]}">${m[2].split(";").map(rect).join("")}</g>` : rect(s); }).join("")}</svg>`;
}
/** A kind of video by its name in an answer. */
const cvVideo = (name) => sp.v?.chat?.kinds?.find((k) => [k.id, k.name.en, k.name.ja].includes(name))?.id;
/** Which picture fits what somebody wrote, in their own words (shared/starter-stories.json words). */
const cvKind = (text) => {
  const t = String(text), c = sp.v?.chat, hit = c?.words?.find(([, w]) => new RegExp(w, "i").test(t))?.[0] || CV_LIKE.find(([, w]) => w.test(t))?.[0] || c?.kinds?.find((k) => new RegExp(k.words, "i").test(t))?.id;
  return hit || cvPlan()?.rows.find((r) => r.type === "kinds")?.to[0] || "any";  // nothing it knows: the kind of video they chose
};
/** Topics that are no kind of place: only the picture follows from these words, never a setting. */
const CV_LIKE = [["travel", /\btrains?\b|\brail\w*|\bflights?\b|\broad ?trips?\b|abroad|電車|列車|鉄道|飛行機/i], ["campsite", /\bnature\b|outdoor|\bhik\w*|forest|mountain|garden|自然|山歩き|登山|庭/i], ["come-visit", /\bcit(?:y|ies)\b|\btowns?\b|\bwalks?\b|streets?\b|街|町|散歩/i],
  ["music", /\bmusic\w*|\bsongs?\b|guitar|piano|曲|ギター|ピアノ/i], ["product", /\bgames?\b|\btech\w*|gadgets?|phones?\b|ゲーム|ガジェット/i], ["teaching", /what i know|\bschool\b|\btips\b|知っていること|学校|コツ/i], ["day-here", /daily|my day|\blife\b|\bfamily\b|暮らし|日常|毎日|家族/i]];
