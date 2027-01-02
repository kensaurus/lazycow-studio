/** The chat helps who is lost (30 Dec 2026): where a thing is done, what to do now, and why nothing goes out, in both
 *  languages, with and without Claude, and only with pages that are there. (shared/answers.json, server/chat-help.mjs) */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ANSWERS, ASKS, createHelp, NOT_SURE } from "../server/chat-help.mjs";
import { sortOf } from "../server/chat-wish.mjs";
import { chatBrief } from "../server/setup-chat.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), G = JSON.parse(read("shared/guide.json"));
const steps = (n = {}) => G.steps.map((s) => ({ ...s, n: n[s.id] || 0, here: s.id === (n.here || "footage") }));
const help = (state = {}, problems = []) => createHelp({ pages: G.pages, problems: () => problems, zone: () => "Europe/Paris", guide: async () => ({ steps: steps(state), now: state.now || [], nextPost: state.nextPost || null }) });

test("a question finds its page, however it is asked, in English and in Japanese", async () => {
  const h = help();
  for (const [ask, page] of [
    // Asked by beginners on 2 January 2027, answered wrongly or not at all.
    ["How do I put the video on Facebook?", "posting"], ["how do i get this on instagram", "posting"], ["動画をFacebookに載せるには？", "posting"], ["インスタに出したい", "posting"], ["I added 7 videos but it says 0 clips. Why?", "footage/library"], ["Why are my clips left out?", "footage/library"], ["I added videos and they don't appear", "footage/library"], ["動画を入れたのに出てきません", "footage/library"],
    ["Where do I add videos?", "footage/sources"], ["how can i upload my clips", "footage/sources"], ["How do I import a folder from Google Drive?", "footage/sources"], ["How do I make a new video?", "reels"], ["where can I create a reel", "reels"],
    ["How do I change the music in my video?", "review"], ["the caption is wrong, how do I fix the words", "review"], ["Where do I approve?", "review"], ["How do I schedule a post?", "posting"], ["Where is the calendar?", "posting"], ["how do I cancel a post", "posting"],
    ["How do I sign in to TikTok?", "accounts"], ["How do I connect YouTube?", "accounts"], ["how do I post on Instagram", "accounts"], ["Where are my comments?", "comments"], ["How many views did I get?", "results"], ["How are my videos doing?", "results"], ["how do i change the language", "keys/general"], ["Is there a dark mode?", "keys/studio"],
    ["Can I use this on my phone?", "keys/anywhere"], ["Does it cost money?", "keys/caps"], ["Is it safe?", "guide"], ["Where are my backups?", "keys/general"], ["How do I start a second business?", "projects"], ["where do I put my API key?", "keys/keys"], ["What should I film?", "ideas"], ["Can I make a video without filming?", "explainer"], ["how do I make a Thai lesson", "explainer"],
    ["how do i delete a video", "review"], ["where did my video go", "reels"], ["how does this work", "guide"], ["why is my video still rendering", "making"], ["how do I turn off the music", "review"], ["how to change thumbnail", "review"], ["change the time of a post", "posting"], ["how do I get more views", "results"], ["can I post to all networks at once", "posting"],
    ["how do i save the video to my phone", "review"], ["where are the settings", "setup"], ["how do I change my logo", "keys/brand"], ["what's a theme", "reels"], ["how to remove a person from a video", "review"], ["how do I invite my team", "projects"], ["how do I update lazycow", "keys/about"], ["is claude needed", "connect"],
    ["動画を消したい", "review"], ["顔をぼかしたい", "review"], ["設定はどこ", "setup"], ["再生数が増えない", "results"], ["レンダリングが終わらない", "making"], ["更新の仕方", "keys/about"], ["全部のSNSに一度に出せる？", "posting"], ["ロゴを変えたい", "keys/brand"],
    ["動画はどこから追加しますか", "footage/sources"], ["新しい動画の作り方を教えて", "reels"], ["字幕の直し方がわからない", "review"], ["承認はどこ？", "review"], ["予約はどうやってするの", "posting"], ["TikTokにログインするには？", "accounts"], ["コメントはどこで見られますか？", "comments"], ["再生数はどこ", "results"], ["画面の言語を英語にしたい", "keys/general"], ["画面が明るすぎる", "keys/studio"],
    ["スマホから使えますか", "keys/anywhere"], ["料金はかかりますか", "keys/caps"], ["バックアップはある？", "keys/general"], ["何を撮ればいい？", "ideas"], ["アイデアがほしい", "ideas"], ["長い動画はどこで作る？", "videos"],
  ]) { const a = await h.helpFor(ask); assert.equal(a?.go[0], page, `${ask} -> ${a?.go} ${a?.say.en}`); assert.ok(a.say.en && a.say.ja); }
});

test("why is nothing posted: the real reason of this project, the worst first", async () => {
  const WHY = ["Why is nothing going out?", "why is nothing posting", "My posts are not going out", "nothing was published this week", "投稿が出ないのはなぜですか？", "なぜ投稿されないの", "予約した投稿が失敗した"];
  const bad = { id: "x", level: "red", title: "The TikTok sign-in has ended", ja: { title: "TikTokのサインインが切れています" }, fix: { href: "#/accounts" } }, slow = { id: "y", level: "amber", title: "Few people see Bluesky", fix: { href: "#/results" } };
  for (const w of WHY) assert.deepEqual((await help({ post: 4 }, [slow, bad]).helpFor(w)).go, ["accounts"], w);
  const one = await help({ post: 4 }, [slow, bad]).helpFor(WHY[0]); assert.match(one.say.en, /One thing stands in the way\. The TikTok sign-in has ended\./); assert.match(one.say.ja, /TikTokのサインインが切れています。/);
  const fine = await help({ post: 4, nextPost: "2026-12-31T11:00:00Z" }, [slow]).helpFor(WHY[0]); assert.match(fine.say.en, /Nothing is wrong: 4 posts are booked, the next one for .*31 Dec.*12:00/); assert.deepEqual(fine.go, ["posting"]);
  assert.match((await help({ review: 1 }).helpFor(WHY[0])).say.en, /^1 video waits for your yes/);
  assert.deepEqual((await help({ make: 3, now: [{ id: "ready", page: "posting", en: "2 finished videos have no day yet.", ja: "日がありません。" }] }).helpFor(WHY[0])).go, ["posting"]);
  assert.deepEqual((await help({ footage: 9 }).helpFor(WHY[0])).go, ["reels"]);
  assert.deepEqual((await help().helpFor(WHY[0])).go, ["footage/sources"]);
});

test("what now, and what is wrong", async () => {
  const now = [{ id: "review", page: "review", en: "3 videos wait for your yes.", ja: "3本の動画が承認を待っています。" }];
  for (const w of ["What should I do now?", "I am lost", "help", "what next", "今、何をすればいいですか？", "使い方がわからない", "次は何をする？"]) assert.deepEqual((await help({ now }).helpFor(w))?.go, ["review"], w);
  assert.deepEqual((await help({ here: "make" }).helpFor("what now")).go, ["reels"]);
  assert.match((await help().helpFor("is there an error?")).say.en, /no problem right now/);
  assert.deepEqual((await help({}, [{ level: "amber", title: "Numbers are old", fix: { href: "https://example.com" } }]).helpFor("what is wrong")).go, ["home"], "a link out of the studio is no page of it");
  assert.equal(await help().helpFor("what should I do now?", false), null, "while the studio is still being set up, its state answers nothing");
  assert.equal(await help().helpFor("purple bicycles"), null);
});

test("what people ask is no wish", () => { for (const t of ["How do I post on LinkedIn?", "so where is it", "I can't find my clips", "Hi, where do I start?", "LinkedInはどうやってつなぐの", "動画が見つからない", ...ASKS.flatMap((a) => [a.en, a.ja])]) assert.equal(sortOf(t), "", t); });

test("every answer leads to a page there is, in few words, and its own question finds it", async () => {
  const h = help(), map = h.pageMap(), secs = [...read("server/ui/js/11-settings-accounts.js").matchAll(/\["([a-z]+)", "[a-z-]+", "[a-z_.]+", "(?:everyday|ai|agent)"\]/g)].map((m) => m[1]);
  assert.equal(new Set(ANSWERS.answers.map((a) => a.id)).size, ANSWERS.answers.length);
  for (const a of ANSWERS.answers) {
    for (const to of a.to) { assert.ok(map[to], `${a.id}: ${to}`); if (to.startsWith("keys/")) assert.ok(secs.includes(to.slice(5)), to); }
    for (const l of ["en", "ja"]) { assert.ok(a[l].a.length < 240, `${a.id} ${l} is long`); assert.deepEqual((await h.helpFor(a[l].q)).go, a.to, a[l].q); }
  }
  assert.ok(NOT_SURE.go.every((x) => map[x]));
  assert.deepEqual(h.known(["#/posting", "nowhere", "javascript:alert(1)", "/reels", "home"]), ["posting", "reels"], "an agent's address is taken only when it is there, two at most");
});

test("an agent is told the pages, the answers and how the project stands, only where the studio is set up", () => {
  const v = (about) => ({ settings: [{ id: "project.about", type: "text", now: about, does: "What it is" }] }), map = help().pageMap();
  const full = chatBrief(v("a bakery"), "en", map), fresh = chatBrief(v(""), "en", map);
  assert.match(full, /footage\/sources: Where your videos come from/); assert.match(full, /Where do I approve videos\?.*\[review\]/); assert.doesNotMatch(fresh, /Pages \(address/);
  assert.match(chatBrief(v(""), "ja", map, true), /Pages \(address/, "asked from the \"?\" of a page");
  const now = JSON.parse(help({ review: 2, post: 1, now: [{ page: "review", en: "2 wait" }] }, [{ level: "red", title: "It broke", fix: { href: "#/log/activity" } }]).nowLine({ steps: steps({ review: 2, post: 1 }), now: [{ page: "review", en: "2 wait" }] }));
  assert.equal(now.waiting_for_yes, 2); assert.deepEqual(now.problems, [{ what: "It broke", bad: true, page: "log/activity" }]);
});
