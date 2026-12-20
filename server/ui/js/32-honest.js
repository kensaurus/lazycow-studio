/* ---------- Honest numbers (14 Dec 2026 review) ----------
   Results said 77 of 81 predictions "landed inside their range" while the predictions ordered posts no better than
   chance, a 2.1x "winning opener" rested on 4 Shorts, and the studio's Shorts were falling while the page showed only
   all-time medians. These strings go with py/studio/predict.py skill, learn.py noise, perf.py outside/trend. */
Object.assign(I18N.en, {
  p42_noise: "Posts vary about {x}× around their typical result for reasons the studio cannot see, so a {m}× difference takes about {n} posts a side to tell apart. A look or layout is changed for you only when it is at least {p} % likely to beat the others; bigger changes (the kind of video, the footage) show up much sooner.",
  "p42_out.t": "Your other uploads get {x}× the views",
  "p42_out.sub": "median views, last 30 days: {n} other Shorts vs {s} of the studio's",
  "p42_out.do": "Open the best ones below: what do they show that your reels do not? Then test that one thing.",
  "p42_out.why": "Not chance: over the same 30 days the channel's other Shorts got {x}× the studio's median views (Mann-Whitney p {p}). They run about {a} s against the studio's {b} s. This says what did better, not why: what they show, their length and their titles all differ.",
  "p42_trend.down": "Your {net} results are falling",
  "p42_trend.up": "Your {net} results are rising",
  "p42_trend.sub": "the typical post's result, first half vs second half of {n} posts",
  "p42_trend.dodown": "Change something big (the footage, the kind of video), not the look.",
  "p42_trend.doup": "Keep doing what changed; note what it was.",
  "p42_trend.why": "Each of the last {n} measured posts since {since}, as a multiple of the network's typical post at about a week old, in posting order: the first half did about {a}×, the second half {b}×. The order goes with the results at ρ {r} (90 % range {lo} to {hi}), so it is not noise. New footage and a new kind of video move this; a new look rarely does.",
  "p42_model.big": "No better than chance yet", "p42_model.sub": "the order it predicted for {n} posts, against what happened",
  "p42_model.why": "The studio predicts each post before it goes out. Ranked against what happened, its predictions score ρ {r} over {n} posts (90 % range {lo} to {hi}): no better than chance yet. Most posts land inside their predicted range only because the ranges are wide (the top is about {w}× the bottom). Until this rises, the plan is ordered by score as a tie-break and the suggestions are experiments.",
});
Object.assign(I18N.ja, {
  p42_noise: "投稿の結果は、スタジオから見えない理由で、ふつうの投稿の約{x}倍の幅でばらつきます。そのため{m}倍の違いを見分けるには、片側約{n}件の投稿が必要です。見た目やレイアウトを自動で変えるのは、他に勝つ見込みが{p}％以上のときだけです。動画の種類や素材のような大きな変化なら、ずっと早く差が見えます。",
  "p42_out.t": "ほかの投稿は再生数が{x}倍",
  "p42_out.sub": "直近30日の再生数の中央値：ほかのショート{n}本 対 スタジオ{s}本",
  "p42_out.do": "下の上位の動画を見て、リールにないものを1つ見つけ、それを試してください。",
  "p42_out.why": "偶然ではありません。同じ30日間で、チャンネルのほかのショートはスタジオの中央値の{x}倍の再生でした（Mann-Whitney p {p}）。長さは約{a}秒（スタジオは{b}秒）です。わかるのは「どちらが伸びたか」で、「なぜか」ではありません。映っているもの、長さ、タイトルがすべて違います。",
  "p42_trend.down": "{net}の結果が下がっています",
  "p42_trend.up": "{net}の結果が上がっています",
  "p42_trend.sub": "{n}件の前半と後半での、ふつうの投稿の結果",
  "p42_trend.dodown": "見た目ではなく、大きなもの（素材、動画の種類）を変えてください。",
  "p42_trend.doup": "変えたことを続けて、何を変えたかを記録してください。",
  "p42_trend.why": "{since}以降に計測した直近{n}件を、約1週間時点でのふつうの投稿に対する倍率で、投稿順に並べました。前半は約{a}倍、後半は{b}倍です。順番と結果の相関は ρ {r}（90％の幅 {lo}〜{hi}）で、ばらつきではありません。動かすのは新しい素材と新しい種類の動画で、見た目の変更ではほとんど動きません。",
  "p42_model.big": "まだ偶然と同じくらい", "p42_model.sub": "{n}件の投稿で、予測した順位と実際の結果を比べたもの",
  "p42_model.why": "スタジオは投稿前に結果を予測しています。実際の結果と順位を比べると、{n}件で ρ {r}（90％の幅 {lo}〜{hi}）。まだ偶然と変わりません。ほとんどの投稿が予測の幅に収まるのは、幅が広いから（上が下の約{w}倍）にすぎません。これが上がるまで、予定はスコア順（目安）で並べ、提案は実験として扱います。",
});
/* A p value as it is written: never "p = 0" (the rank test rounds to four places). */
function pText(p) { return p == null ? "–" : p < 0.001 ? "< 0.001" : `= ${p}`; }
/* What worked, in the page's language (15 Dec 2026): studio.learn writes its findings in English, and a Japanese page
   showed them so. English keeps the helper's own sentence; Japanese is written here from the same numbers. */
Object.assign(I18N.en, { p43_keep: "Keep its \"Welcome\" window open (minimizing is fine): closing it disconnects the helper." });
Object.assign(I18N.ja, {
  p43_keep: "「Welcome」のウィンドウは開いたままにしてください（最小化は大丈夫です）。閉じるとヘルパーとの接続が切れます。",
  "p43_f.look": "見た目「{v}」", "p43_f.recipe": "レシピ「{v}」", "p43_f.style": "文字の配置「{v}」", "p43_f.length": "長さ{v}", "p43_f.clips": "カット数{v}",
  "p43_f.hour": "{v}時の投稿", "p43_f.weekday": "{v}の投稿", "p43_f.theme": "テーマ「{v}」", "p43_f.loop": "ループする終わり方", "p43_f.noloop": "ループなし",
  "p43_f.music": "音楽「{v}」", "p43_f.sfx": "効果音あり", "p43_f.nosfx": "効果音なし", "p43_f.hook": "つかみ「{v}」", "p43_f.cut": "カット「{v}」",
  "p43_f.mood": "雰囲気「{v}」", "p43_f.arc": "展開「{v}」", "p43_f.treat": "ショットの加工「{v}」",
  "p43_s": "ふつうの投稿の約{x}倍（{n}件、{v}）",
  "p43_v.up2": "効いている可能性がかなり高い", "p43_v.up": "たぶん効いている、まだ不確か", "p43_v.down2": "逆効果の可能性がかなり高い", "p43_v.down": "たぶん逆効果、まだ不確か", "p43_v.none": "まだ不確か",
  "p43_h": "{n}件を計測しました。", "p43_hfew": "まだ数が足りません：計測{n}件（{of}件から比べます）。結論ではなく、早めの手がかりとして見てください。",
  "p43_hsilent": "{nets}は数えていません（だれにも表示されていない投稿です）。", "p43_hnone": "まだ目立つ違いはありません。",
});
const DAY_JA = { Monday: "月曜", Tuesday: "火曜", Wednesday: "水曜", Thursday: "木曜", Friday: "金曜", Saturday: "土曜", Sunday: "日曜" };
function findLabel(e) {
  const f = e.feature, v = String(e.level ?? "");
  if (lang !== "ja" || !I18N.ja[`p43_f.${f}`]) return e.label || "";
  if (f === "loop") return tr(v === "loop" ? "p43_f.loop" : "p43_f.noloop");
  if (f === "sfx") return tr(v === "effects" ? "p43_f.sfx" : "p43_f.nosfx");
  const said = f === "look" ? nameOf("looks", v) : f === "recipe" ? nameOf("recipes", v) : f === "length" ? rbLen(v) : f === "weekday" ? DAY_JA[v] || v : v === "none" ? "なし" : v;
  return tr(`p43_f.${f}`, { v: said });
}
function findSentence(e) {
  if (lang !== "ja" || !e.mult || e.pBetter == null) return e.sentence || "";
  const p = e.pBetter, v = p >= 0.9 ? "up2" : p >= 0.75 ? "up" : p <= 0.1 ? "down2" : p <= 0.25 ? "down" : "none";  // studio.learn verdict()
  return tr("p43_s", { x: e.mult.toFixed(1), n: e.posts || 0, v: tr(`p43_v.${v}`) });
}
function findHead(pv) {
  if (lang !== "ja" || !pv.measured) return pv.headline || "";
  const need = pv.needed || 15, off = (pv.silent || []).map((n) => NET_NAME[n] || n).join("、");
  return [pv.measured >= need ? tr("p43_h", { n: pv.measured }) : tr("p43_hfew", { n: pv.measured, of: need }),
    off ? tr("p43_hsilent", { nets: off }) : "", pv.worked?.length || pv.didnt?.length ? "" : tr("p43_hnone")].join("");
}
