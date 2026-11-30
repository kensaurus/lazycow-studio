/* ---------- Pace (30 Nov 2026): fewer reels than the footage can carry, and findings only from enough posts ----------
   An outside review found 410 reels made from 125 usable videos (top clips in 30, 29 and 29 reels) and "lessons" that
   rested on 1 to 4 posts. This part holds the words for what changed, in English and Japanese:
   - a fourth reject reason, "words do not fit the picture" (py/studio/review_actions.py REASONS);
   - drafts by themselves stop while approved and booked reels already cover drafts.queueDays days (auto-drafts.mjs),
     and a theme whose clips are all in 3 reels is skipped (py/studio/assemble.py WornFootage);
   - no multiple under 10 posts a side (py/studio/learn.py FINDING_MIN_POSTS);
   - Home names the newest change the loop made and why, instead of counting "lessons";
   - the four stages are called Film, Make, Approve and See (the values override 01-i18n.js: Object.assign runs later);
   - Review says when a reel was made with AI and whether YouTube's altered-content box will be ticked.
   Keys of new strings start "pace_" (test/i18n.test.mjs reads keys whose first part has an underscore). ---------- */
Object.assign(I18N.en, {
  "td_rv.r.wrong-words": "Words do not fit the picture",
  "pace_d.held": "Made no drafts: approved and booked reels already cover {n} days",
  "pace_d.heldtip": "Drafts by themselves wait until the approved and booked reels cover fewer than {q} days (Settings › Workflow).",
  "pace_d.skipped": "Skipped {n}: not enough fresh footage",
  "pace_d.skippedtip": "Every clip these themes need is already in 3 reels that were approved, booked or posted in the last 90 days: {list}. Film more for them.",
  "pace_r.few": "{n} of {m} posts",
  "pace_r.fewtip": "Not enough posts yet ({n} of {m}). A multiple is shown once {m} measured posts have this choice and {m} do not.",
  "pace_r.notyet": "Not enough posts yet ({n} of {m}).",
  "res.notyet": "No finding yet. A choice is listed here once 10 measured posts have it and 10 do not.",
  "pace_l.reel": "Latest change ({d}), {reel}: {why}",
  "pace_l.hour": "Latest change ({d}): {reel} is booked on {net} at {h} instead of {u}, to see whether another hour does better.",
  "pace_l.retired": "Latest change ({d}): the headline “{ja}” was retired, so new reels stop using it.",
  // The four stages in plain verbs (30 Nov 2026); these override 01-i18n.js's Plan, Do, Check and Act.
  "lpa_a.plan": "Film", "lpa_a.do": "Make & approve", "lpa_a.check": "See", "lpa_a.act": "Next",
  "pace_ai.line": "Made with AI: {list}.",
  "pace_ai.yt": "YouTube's altered-content box will be ticked on upload.",
  "pace_ai.ytno": "YouTube's altered-content box stays unticked: these edits do not need it.",
  "pace_ai.t.living": "moving photo", "pace_ai.t.voice": "AI voice", "pace_ai.t.music": "AI music", "pace_ai.t.sharpen": "sharpened clips",
  "pace_ai.t.slowmo": "slow motion", "pace_ai.t.foley": "added sound", "pace_ai.t.behind": "cut-out layer",
});
Object.assign(I18N.ja, {
  "td_rv.r.wrong-words": "言葉が映像に合わない",
  "pace_d.held": "下書きは作りませんでした（承認・予約済みのリールで{n}日分あります）",
  "pace_d.heldtip": "承認・予約済みのリールが{q}日分を下回るまで、自動の下書きは待ちます（設定 › ワークフロー）。",
  "pace_d.skipped": "{n}件を見送り：新しい素材が足りません",
  "pace_d.skippedtip": "これらのテーマに使えるクリップは、どれも直近90日に承認・予約・投稿されたリール3本に使われています：{list}。追加で撮影してください。",
  "pace_r.few": "投稿 {n}/{m}件",
  "pace_r.fewtip": "まだ投稿が足りません（{n}/{m}件）。この選択を使った投稿と使わなかった投稿が、計測済みでそれぞれ{m}件そろうと倍率を出します。",
  "pace_r.notyet": "まだ投稿が足りません（{n}/{m}件）。",
  "res.notyet": "まだ言えることはありません。ある選択を使った投稿と使わなかった投稿が、計測済みでそれぞれ10件そろうと、ここに載ります。",
  "pace_l.reel": "最近の変更（{d}）{reel}：{why}",
  "pace_l.hour": "最近の変更（{d}）：{reel}を{net}で、いつもの{u}ではなく{h}に予約しました。別の時間のほうが伸びるか確かめます。",
  "pace_l.retired": "最近の変更（{d}）：見出し「{ja}」を引退させました。新しいリールでは使いません。",
  "lpa_a.plan": "撮る", "lpa_a.do": "作って承認", "lpa_a.check": "見る", "lpa_a.act": "次へ",
  "pace_ai.line": "AIで作った部分：{list}。",
  "pace_ai.yt": "YouTubeへのアップロード時に「改変または合成されたコンテンツ」にチェックが入ります。",
  "pace_ai.ytno": "YouTubeの「改変または合成されたコンテンツ」にはチェックを入れません（この加工では不要です）。",
  "pace_ai.t.living": "動く写真", "pace_ai.t.voice": "AI音声", "pace_ai.t.music": "AI音楽", "pace_ai.t.sharpen": "高精細化",
  "pace_ai.t.slowmo": "スローモーション", "pace_ai.t.foley": "後から足した環境音", "pace_ai.t.behind": "切り抜き",
});
/* A finding from studio.learn describe(): enough says it has FINDING_MIN_POSTS posts a side; an older answer without
   the field falls back to the post count. Function declarations, so earlier parts can call them during start-up. */
function paceNeed(r) { return Number(r?.need) > 0 ? Number(r.need) : 10; }
function paceEnough(r) { return r && typeof r.enough === "boolean" ? r.enough : Number(r?.posts) >= paceNeed(r); }
/* Home's one sentence about the newest change the loop applied and why (GET /api/loop lesson, server/lessons.mjs), or
   nothing when there is none. A reel says why in the words it was made with (made.steer why / whyJa). */
function paceLessonHtml(l) {
  if (!l || !l.at) return "";
  const d = postDayLabel(dayOf(l.at)), reel = l.slug ? reelName(l.slug) : "";
  const hm = (iso) => (iso ? wallOf(new Date(iso).getTime()).slice(11, 16) : "");
  let text = "";
  if (l.kind === "reel") {
    const why = lang === "ja" ? l.whyJa || l.why : l.why || l.whyJa;
    text = why ? tr("pace_l.reel", { d, reel, why }) : "";
  } else if (l.kind === "test-hour") {
    text = tr("pace_l.hour", { d, reel, net: NET_NAME[chOf(l.network)] || NET_NAME[l.network] || l.network || "", h: hm(l.when), u: l.usual || "" });
  } else if (l.kind === "retired" && l.ja) {
    text = tr("pace_l.retired", { d, ja: String(l.ja).replace(/\n/g, " ") });
  }
  return text ? `<span class="pace-lesson">${esc(text)}</span>` : "";
}
/* Review: one line when a reel was made with AI (GET /api/reel ai notes, py/studio/ai.py), saying whether YouTube's
   altered-content box will be ticked (aiLabel: the rule youtube.synthetic uploads by). The AI review is no content.
   var, not const: a render can run before this part on a slow start (as tdRej in 09-ideas-words.js). */
var PACE_AI_TOOLS = ["living", "voice", "music", "sharpen", "slowmo", "foley", "behind"];
function paceAiHtml(m) {
  const tools = PACE_AI_TOOLS.filter((t) => (m?.ai || []).some((n) => n && n.tool === t));
  if (!tools.length) return "";
  const list = tools.map((t) => tr("pace_ai.t." + t)).join(lang === "ja" ? "、" : ", ");
  return `<p class="td-why pace-ai">${ico("info", "sm")}<span>${esc(tr("pace_ai.line", { list }))} ${esc(tr(m.aiLabel ? "pace_ai.yt" : "pace_ai.ytno"))}</span></p>`;
}
/* The Do tile's line about drafts by themselves: why the last run made nothing, and the themes it skipped. */
function paceDraftsLine(dr) {
  if (!dr) return "";
  if (dr.held) return `<span title="${esc(tr("pace_d.heldtip", { q: dr.queueDays || 14 }))}">${esc(tr("pace_d.held", { n: dr.held.days ?? "" }))}</span>`;
  const sk = Array.isArray(dr.lastSkipped) ? dr.lastSkipped : [];
  return sk.length ? `<span title="${esc(tr("pace_d.skippedtip", { list: sk.map((s) => s.theme).join(", ") }))}">${esc(tr("pace_d.skipped", { n: sk.length }))}</span>` : "";
}
