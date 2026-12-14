/* ---------- Honest numbers (14 Dec 2026 review) ----------
   Results said 77 of 81 predictions "landed inside their range" while the predictions ordered posts no better than
   chance, a 2.1x "winning opener" rested on 4 Shorts, and the studio's Shorts were falling while the page showed only
   all-time medians. These strings go with py/studio/predict.py skill, learn.py noise, perf.py outside/trend. */
Object.assign(I18N.en, {
  p42_noise: "Posts vary about {x}× around their typical result for reasons the studio cannot see, so a {m}× difference takes about {n} posts a side to tell apart. A look or layout is changed for you only when it is at least {p} % likely to beat the others; bigger changes (the kind of video, the footage) show up much sooner.",
  "p42_out.t": "Your other uploads get {x}× the views",
  "p42_out.sub": "median views, last 30 days: {n} other Shorts vs {s} of the studio's (rank test p = {p})",
  "p42_out.do": "Make more like them: one-take or site-walk cuts of real moments, a title that says what happens.",
  "p42_out.why": "Not chance: over the same 30 days the channel's other Shorts got {x}× the studio's median views (Mann-Whitney p = {p}). They run about {a} s against the studio's {b} s, and they show one real moment instead of a message. The studio's one-take and site-walk cuts are the closest it makes; give them more of the slots.",
  "p42_trend.down": "Your {net} results are falling",
  "p42_trend.up": "Your {net} results are rising",
  "p42_trend.sub": "the typical post's result, first half vs second half of {n} posts (ρ {r})",
  "p42_trend.dodown": "Change something big (the footage, the kind of video), not the look.",
  "p42_trend.doup": "Keep doing what changed; note what it was.",
  "p42_trend.why": "Each of the last {n} measured posts since {since}, as a multiple of the network's typical post at about a week old, in posting order: the first half did about {a}×, the second half {b}×. The order goes with the results at ρ {r} (90 % range {lo} to {hi}), so it is not noise. New footage and a new kind of video move this; a new look rarely does.",
  "p42_model.why": "The studio predicts each post before it goes out. Ranked against what happened, its predictions score ρ {r} over {n} posts (90 % range {lo} to {hi}): no better than chance yet. Most posts land inside their predicted range only because the ranges are wide (the top is about {w}× the bottom). Until this rises, the plan is ordered by score as a tie-break and the suggestions are experiments.",
});
Object.assign(I18N.ja, {
  p42_noise: "投稿の結果は、スタジオから見えない理由で、ふつうの投稿の約{x}倍の幅でばらつきます。そのため{m}倍の違いを見分けるには、片側約{n}件の投稿が必要です。見た目やレイアウトを自動で変えるのは、他に勝つ見込みが{p}％以上のときだけです。動画の種類や素材のような大きな変化なら、ずっと早く差が見えます。",
  "p42_out.t": "ほかの投稿は再生数が{x}倍",
  "p42_out.sub": "直近30日の再生数の中央値：ほかのショート{n}本 対 スタジオ{s}本（順位検定 p = {p}）",
  "p42_out.do": "それに近いものを増やす：本物の瞬間をワンテイクやサイトウォークで、何が起きるかをタイトルに。",
  "p42_out.why": "偶然ではありません。同じ30日間で、チャンネルのほかのショートはスタジオの中央値の{x}倍の再生でした（Mann-Whitney p = {p}）。長さは約{a}秒（スタジオは{b}秒）で、メッセージではなく本物の瞬間を見せています。スタジオで一番近いのはワンテイクとサイトウォークです。その枠を増やしてください。",
  "p42_trend.down": "{net}の結果が下がっています",
  "p42_trend.up": "{net}の結果が上がっています",
  "p42_trend.sub": "{n}件の前半と後半での、ふつうの投稿の結果（ρ {r}）",
  "p42_trend.dodown": "見た目ではなく、大きなもの（素材、動画の種類）を変えてください。",
  "p42_trend.doup": "変えたことを続けて、何を変えたかを記録してください。",
  "p42_trend.why": "{since}以降に計測した直近{n}件を、約1週間時点でのふつうの投稿に対する倍率で、投稿順に並べました。前半は約{a}倍、後半は{b}倍です。順番と結果の相関は ρ {r}（90％の幅 {lo}〜{hi}）で、ばらつきではありません。動かすのは新しい素材と新しい種類の動画で、見た目の変更ではほとんど動きません。",
  "p42_model.why": "スタジオは投稿前に結果を予測しています。実際の結果と順位を比べると、{n}件で ρ {r}（90％の幅 {lo}〜{hi}）。まだ偶然と変わりません。ほとんどの投稿が予測の幅に収まるのは、幅が広いから（上が下の約{w}倍）にすぎません。これが上がるまで、予定はスコア順（目安）で並べ、提案は実験として扱います。",
});
