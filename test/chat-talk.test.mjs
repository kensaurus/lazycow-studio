/**
 * FILE: test/chat-talk.test.mjs
 * PURPOSE: Whole conversations with the setup chat as people hold them, without Claude: vague wishes, typing slips, two things in one
 *          breath, a link, anger, "go back", an answer to another question, and two tabs in two languages (30 Dec 2026).
 * OVERVIEW: Each line of a talk is what is said, and what the plan or the next question has to be after it.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createHelp } from "../server/chat-help.mjs";
import { aimOf, aside, asking, linkIn, subject, tidy } from "../server/chat-wish.mjs";
import { setupRoutes } from "../server/routes/setup.mjs";
import { createSetup } from "../server/setup.mjs";
import { createSetupChat, placeZone, pricesOut, WORDS } from "../server/setup-chat.mjs";

const S = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../shared/${f}.json`, import.meta.url), "utf8")), G = S("guide"), CH = S("channels").channels.map((/** @type {any} */ c) => ({ id: c.id, name: c.name, short: c.short })), K = S("video-kinds").kinds;
const P = S("starter-stories").stories.map((/** @type {any} */ p) => ({ id: p.id, what: p.about.en, name: p.theme.title, hook: p.theme.hook, own: p.kind })), dir = mkdtempSync(join(tmpdir(), "chat-talk-")); let made = 0;
after(() => rmSync(dir, { recursive: true, force: true }));
const NEW = { "project.name": "", "project.about": "", "project.link": "", "project.handle": "", "project.hashtags": [], "project.banned": [], "project.noPrices": false, networks: ["instagram", "facebook", "tiktok"], "drafts.kinds": [], "goals.make": null, "goals.post": null, "project.timezone": "Asia/Singapore", "plan.on": false, "drafts.on": false, "page.level": "simple" };
const OLD = { ...NEW, "project.name": "Slow Bread", "project.about": "A bakery", networks: ["youtube-shorts", "instagram"], "drafts.kinds": ["recipe"], "goals.make": 3, "goals.post": 3 };
const story = (/** @type {string} */ t) => WORDS.find(([, w]) => new RegExp(w, "i").test(t))?.[0];
function studio(old = false, lang = "en", fixed = /** @type {string[]} */ ([])) {
  let read = 0; const store = structuredClone(old ? OLD : NEW), facts = async () => (read++, { now: structuredClone(store), used: old, fixed, networks: CH, presets: P, themes: {}, folders: [], kinds: K, others: [], today: "2026-12-30" });
  const setup = createSetup({ file: join(dir, `${++made}.json`), facts, write: async (id, to) => { /** @type {any} */ (store)[id] = to; }, remove: async () => {} });
  const help = createHelp({ pages: G.pages, guide: async () => ({ steps: G.steps.map((/** @type {any} */ s) => ({ ...s, n: 0, here: s.id === "review" })), now: [], nextPost: null }), nets: async () => CH.map((/** @type {any} */ c) => ({ id: c.id, name: c.short || c.name, used: /** @type {any} */ (store).networks.includes(c.id), ok: null })) });
  const chat = createSetupChat({ setup, help, zone: "Asia/Singapore", launch: () => { throw new Error("no Claude here"); } });
  const say = async (/** @type {string} */ t, l = lang) => { await chat.open(l, old || undefined); await chat.hear(t, l); return now(); };
  const now = () => { const w = setup.state().waiting, i = w.talk.findLastIndex((/** @type {any} */ x) => x.who === "you"), all = w.talk.slice(i + 1); return { set: Object.fromEntries(w.rows.map((/** @type {any} */ r) => [r.set, r.to])), says: all.map((/** @type {any} */ x) => x.say).join(" "), go: all[0]?.go || [], asks: w.questions[0]?.sets || "", ready: w.ready }; };
  return { say, now, setup, chat, store, reads: () => read };
}

test("a hope, a greeting, anger and a question back are no answer: nothing of them ends up in the settings", async () => {
  for (const [t, lang, says] of /** @type {[string, string, RegExp][]} */ ([
    ["make my shop famous", "en", /what these videos are for.*about/i], ["i want more customers", "en", /what these videos are for/i], ["お店を有名にしたい", "ja", /そのための動画/], ["hello", "en", /Hello!/], ["こんにちは", "ja", /こんにちは/], ["this is stupid", "en", /Sorry.*Choose for me/], ["うざい", "ja", /すみません.*おまかせ/], ["使いにくい", "ja", /すみません/],
    ["?", "en", /Pick up to three/], ["why do you ask?", "en", /For example/], ["なんで聞くの？", "ja", /例：/], ["what kinds are there?", "en", /Two dozen/], ["無料？", "ja", /無料です/], ["...", "en", /closest one/],
  ])) { const s = studio(false, lang), a = await s.say(t); assert.deepEqual(a.set, {}, t); assert.match(a.says, says, t); assert.ok(a.asks, `${t}: a question stays open`); }
});

test("typing slips and other spellings are understood", async () => {
  const a = await studio().say("i hav a bakry in lyon caled Petit Four, on instagarm and tik tok, tree videos a week");
  assert.deepEqual([a.set["project.name"], a.set.networks, a.set["goals.make"], a.set["project.timezone"], a.set["theme.preset"]], ["Petit Four", ["instagram", "tiktok"], 3, "Europe/Paris", "cafe"]);
  const j = await studio(false, "ja").say("パン屋の動画をつくりたいです。名前はこむぎです。いんすたにだしたい"); assert.deepEqual([j.set["project.about"], j.set["project.name"], j.set.networks], ["パン屋", "こむぎ", ["instagram"]]);
  for (const [t, to] of [["ユーチューブとティックトック", "YouTubeとTikTok"], ["post on yutube", "post on YouTube"], ["linked in", "LinkedIn"], ["pintrest", "Pinterest"], ["ad tiktok", "add TikTok"]]) assert.equal(tidy(t), to);
  for (const t of ["An interesting notebook", "a youthful cook", "Restaurant Kumo", "blue sky over the lake", "instagram@example.com", "linked rings"]) assert.equal(tidy(t), t, "left as it is");
});

test("a link is the link, and never what the videos are about", async () => {
  const s = studio(); let a = await s.say("https://example.com/my-shop"); assert.deepEqual(a.set, { "project.link": "https://example.com/my-shop" }); assert.match(a.says, /cannot open pages.*about/i); a = await s.say("handmade soap"); assert.equal(a.set["project.about"], "handmade soap");
  a = await studio().say("Check out www.example.com we sell bikes"); assert.deepEqual([a.set["project.link"], a.set["project.about"]], ["https://www.example.com", "we sell bikes"]);
  const n = studio(); await n.say("Travel"); await n.say("trips by train"); a = await n.say("Rail Tales. Link: rail.example.org #trains"); assert.deepEqual([a.set["project.name"], a.set["project.link"], a.set["project.hashtags"]], ["Rail Tales", "https://rail.example.org", ["#trains"]], "a name with a link behind it");
  a = await studio(true).say("our link is https://example.com/new"); assert.deepEqual(a.set, { "project.link": "https://example.com/new" }); assert.equal(a.ready, true);
  a = await studio(true).say("https://www.instagram.com/some.account"); assert.deepEqual(a.set, { "project.handle": "@some.account" });
  a = await studio(true, "en", ["project.link"]).say("our link is https://example.com/new"); assert.deepEqual(a.set, {}); assert.match(a.says, /cannot change it here: Link/);
  for (const t of ["We bake e.g. rye bread", "St. Ives, 3.5 km", "me@example.com"]) assert.equal(linkIn(t), null, t);
});

test("go back, start over, and a mistake that is mended one question later", async () => {
  const s = studio(); await s.say("Vlogs"); await s.say("my dog"); let a = await s.say("Rex");
  a = await s.say("go back"); assert.equal(a.set["project.name"], undefined); assert.equal(a.asks, "project.name"); assert.equal(a.set["project.about"], "my dog", "the rest stays");
  a = await s.say("back"); assert.equal(a.asks, "project.about"); assert.deepEqual(a.set, { "drafts.kinds": ["vlog"] }); a = await s.say("my cat"); assert.equal(a.asks, "project.name", "the questions go on from there"); a = await s.say("Mia"); assert.equal(a.asks, "networks");
  a = await s.say("wait, I meant Miau"); assert.equal(a.set["project.name"], "Miau"); assert.equal(a.asks, "networks");
  a = await s.say("start over"); assert.deepEqual(a.set, {}); assert.equal(a.asks, "drafts.kinds"); a = await s.say("Travel"); assert.equal(a.asks, "project.about");
  const j = studio(false, "ja"); await j.say("Vlog"); await j.say("犬との暮らし"); a = await j.say("一つ前に戻りたい"); assert.deepEqual([a.asks, a.set], ["project.about", { "drafts.kinds": ["vlog"] }]); a = await j.say("最初からやり直したい"); assert.deepEqual([a.asks, a.set], ["drafts.kinds", {}]);
  const o = studio(true); await o.say("add tiktok"); await o.say("add linkedin"); a = await o.say("undo that"); assert.deepEqual(a.set, { networks: ["youtube-shorts", "instagram", "tiktok"] }); a = await o.say("start over"); assert.deepEqual(a.set, {});
});

test("an answer to another question counts, and nobody is asked the same thing for ever", async () => {
  const s = studio(); await s.say("Vlogs"); await s.say("my garden"); let a = await s.say("insta and tiktok"); assert.deepEqual([a.set.networks, a.set["project.name"], a.asks], [["instagram", "tiktok"], undefined, "project.name"]);
  await s.say("Green"); a = await s.say("blah"); assert.match(a.says, /closest one, or take the one marked “Suggested”/); assert.equal(a.asks, "goals.make"); await s.say("blah"); a = await s.say("blah"); assert.match(a.says, /took the suggestion for now/); assert.equal(a.set["goals.make"], 2); assert.equal(a.asks, "project.noPrices");
  for (const t of ["idk", "whatever", "どちらでもいい", "👍"]) { const q = studio(); const b = await q.say(t); assert.ok(b.set["drafts.kinds"]?.length, t); }
  const h = studio(); await h.say("hello"); a = await h.say("A noodle place"); assert.equal(a.asks, "drafts.kinds", "a greeting does not use the question up");
});

test("a studio in use: more wishes are kept, two things in one breath, and a question on the page is no trap", async () => {
  for (const [t, set] of /** @type {[string, any][]} */ ([
    ["change the hashtags to #bread #oven", { "project.hashtags": ["#bread", "#oven"] }], ["ハッシュタグを #パン にして", { "project.hashtags": ["#パン"] }], ["never say the word cheap", { "project.banned": ["cheap"] }], ["「激安」という言葉は使わないで", { "project.banned": ["激安"] }],
    ["book my approved videos by themselves", { "plan.on": true }], ["自動で予約してほしい", { "plan.on": true }], ["make drafts from new footage automatically", { "drafts.on": true }], ["下書きを自動で作って", { "drafts.on": true }], ["show me all the tools", { "page.level": "full" }],
    ["my shop moved to Kyoto", { "project.timezone": "Asia/Tokyo" }], ["remove instagarm", { networks: ["youtube-shorts"] }], ["TikTokも使って", { networks: ["youtube-shorts", "instagram", "tiktok"] }], ["インスタやめて、フェイスブックにして", { networks: ["youtube-shorts", "facebook"] }], ["週に2回くらい", { "goals.make": 2, "goals.post": 2 }],
    ["Does it book by itself?", {}], ["予約は自動ですか？", {}], ["never mention my address", {}], ["We are the #1 bakery in town", { "project.about": "We are the #1 bakery in town" }],
  ])) { const a = await studio(true, /[ぁ-ん]/.test(t) ? "ja" : "en").say(t); if (/#1/.test(t)) assert.ok(!a.set["project.hashtags"], t); else assert.deepEqual(a.set, set, t); }
  let a = await studio(true).say("add linkedin and why is nothing posted?"); assert.ok(a.set.networks.includes("linkedin")); assert.match(a.says, /nothing to make a video from/); assert.equal(a.go[0], "footage/sources");
  const s = studio(true); a = await s.say("post less on instagram"); assert.equal(a.asks, "goals.make"); a = await s.say("add tiktok"); assert.deepEqual(a.set, { networks: ["youtube-shorts", "instagram", "tiktok"] }, "not an answer to it, but understood");
  a = await studio(true).say("make the videos shorter"); assert.equal(a.asks, "drafts.kinds"); assert.match(a.says, /follow the kind of video/);
  a = await studio(true).say("this app is garbage"); assert.match(a.says, /^Sorry about that\. This is the next step/); assert.ok(a.go.length);
  a = await studio(true).say("find my snow videos"); assert.match(a.says, /“snow”/); assert.deepEqual(a.go, ["reels"]); a = await studio(true, "ja").say("雪の動画を探して"); assert.match(a.says, /「雪」/);
});

test("two tabs in two languages each read the chat in their own", async () => {
  const s = studio(); await s.say("Vlogs", "en"); await s.say("asdf", "en"); await s.say("go back", "en");
  const en = s.chat.view(s.setup.state(), "en").waiting, ja = s.chat.view(s.setup.state(), "ja").waiting;
  assert.equal(en.questions[0].ask, "What are they about?"); assert.equal(ja.questions[0].ask, "何についての動画ですか？"); assert.match(ja.questions[0].choices.join(), /[ぁ-ん]/); assert.equal(ja.questions[0].sets, en.questions[0].sets);
  assert.ok(ja.talk.filter((/** @type {any} */ t) => t.who === "agent").every((/** @type {any} */ t) => /[ぁ-ん一-龠]/.test(t.say)), JSON.stringify(ja.talk)); assert.ok(ja.talk.some((/** @type {any} */ t) => t.say === "Vlogs"), "their own words stay");
  await s.chat.open("ja"); assert.equal(s.chat.view(s.setup.state(), "en").waiting.questions[0].ask, "What are they about?", "the first tab keeps its language when the second opens");
  assert.equal(s.chat.state("ja").quick.skip, "とばす"); assert.equal(s.chat.state("en").quick.skip, "Skip this");
  // Through the route, as the page asks.
  const got = async (/** @type {string} */ l) => { let v = /** @type {any} */ (null); await setupRoutes({ setup: s.setup, chat: s.chat, body: async () => ({}), send: (_r, _c, d) => { v = d; } })({ method: "GET", headers: {} }, {}, new URL(`http://x/api/setup?plan=1${l}`)); return v; };
  assert.equal((await got("&lang=en")).waiting.questions[0].ask, "What are they about?"); assert.equal((await got("&lang=ja")).waiting.questions[0].ask, "何についての動画ですか？"); assert.ok((await got("")).waiting.questions[0].ask);
});

test("what a newcomer says before anything is set is no description, and gets a real answer (30 Dec 2026)", async () => {
  for (const [t, lang, says] of /** @type {[string, string, RegExp][]} */ ([
    ["I don't have any videos yet", "en", /need no footage/], ["まだ動画がありません", "ja", /素材も要りません/], ["my videos are boring, help", "en", /kind of video is the place to start/], ["What do you suggest?", "en", /I would take .+ and .+Choose for me/], ["おすすめは何ですか？", "ja", /おすすめは.+おまかせ/], ["何から始めればいい？", "ja", /おすすめは/],
    ["how many do I need?", "en", /Pick up to three/], ["can I do more than one kind?", "en", /Pick up to three/], ["is this going to post without me?", "en", /nothing goes out without your yes/], ["子どもの顔は出したくない", "ja", /顔をぼかす/],
  ])) { const a = await studio(false, lang).say(t); assert.deepEqual(a.set, {}, t); assert.match(a.says, says, t); assert.equal(a.asks, "drafts.kinds", t); }
  let a = await studio().say("I'm not sure what I want, I just bought a camera"); assert.ok(a.set["drafts.kinds"].length); assert.equal(a.set["project.about"], undefined);
  a = await studio().say("kids football club, but don't show the kids faces"); assert.equal(a.set["project.about"], "kids football club"); assert.match(a.says, /Blur faces/);
  a = await studio().say("I'm a potter and I don't have any videos yet"); assert.match(a.set["project.about"], /potter/, "more than that in it is a description");
});

test("names, trades and places as they are said, in both languages", async () => {
  let a = await studio(false, "ja").say("DJの「ロータイド」です"); assert.deepEqual([a.set["project.about"], a.set["project.name"]], ["DJ", "ロータイド"]); a = await studio(false, "ja").say("夫婦でやっているパン屋の「こむぎ」です"); assert.equal(a.set["project.about"], "夫婦でやっているパン屋");
  a = await studio(false, "ja").say("うちの店は「みなと食堂」といいます。鳥取で定食を出しています"); assert.deepEqual([a.set["project.about"], a.set["project.name"], a.set["project.timezone"]], ["鳥取で定食を出しています", "みなと食堂", "Asia/Tokyo"]);
  const g = studio(); await g.say("Guitar lessons"); await g.say("for beginners"); await g.say("Six Strings Slowly"); a = await g.say("tiktok and youtube but not instagram"); assert.deepEqual([...a.set.networks].sort(), ["tiktok", "youtube-shorts"]);
  a = await studio().say("honestly I have no idea what I'm doing"); assert.equal(a.set["project.about"], undefined); assert.ok(a.set["drafts.kinds"].length);
  a = await studio(false, "ja").say("タイ語を教えています"); assert.deepEqual([a.set["drafts.kinds"], a.set["project.about"], a.asks], [["language"], "タイ語を教えています", "project.name"]);
  const s = studio(); await s.say("I have a flower shop in Morioka"); a = await s.say("Bloom and Stem"); assert.equal(a.set["project.name"], "Bloom and Stem"); assert.match(a.says, /as the name.*kind of videos/); assert.equal(a.set["project.timezone"], "Asia/Tokyo");
  a = await s.say("Travel"); a = await s.say("hmm call it Slow Van instead"); assert.equal(a.set["project.name"], "Slow Van");
  const j = studio(false, "ja"); await j.say("料理"); a = await j.say("やっぱり旅行にします"); assert.deepEqual(a.set, { "drafts.kinds": ["travel"] });
  a = await studio(false, "ja").say("三鷹市で喫茶店をやっています。値段は出したくないです。"); assert.deepEqual([a.set["project.timezone"], a.set["project.noPrices"]], ["Asia/Tokyo", true]); assert.equal(pricesOut("出したくないです"), true); assert.equal(pricesOut("出したいです"), false);
  for (const [t, z] of [["盛岡で花屋", "Asia/Tokyo"], ["a bakery in Takamatsu", "Asia/Tokyo"], ["台中市でカフェ", "Asia/Taipei"], ["大連市で食堂", "Asia/Shanghai"], ["朝市で野菜を売る", ""], ["都市で暮らす", ""], ["自宅でヨガ", ""]]) assert.equal(placeZone(t), z, t);
  assert.equal(story("I make travel vlogs"), "come-visit"); assert.equal(story("I make candles"), "how-made"); assert.equal(story("陶器を作っています"), "how-made");
});

test("somebody who uses the studio and is stuck: the answer fits, sets nothing, and what it tells them to write works", async () => {
  for (const [t, go, says] of /** @type {[string, string, RegExp][]} */ ([
    ["my videos look the same", "footage/seen", /same few clips/], ["why does every video use the same clips", "footage/seen", /same few clips/], ["動画がどれも同じに見える", "footage/seen", /見せた映像/], ["同じ素材ばかり使われる", "footage/seen", /見せた映像/], ["nobody watches", "results", /change one thing/], ["誰も見てくれない", "results", /一度にひとつ/],
    ["how do I stop it posting", "posting", /Stop bookings/], ["投稿を止めたい", "posting", /予約を止める/], ["it's posting the same video again", "posting/sent", /there twice/], ["同じ動画がまた投稿された", "posting/sent", /二つある/], ["why did it post at 3am", "keys/general", /time zone/], ["なんで夜中に投稿するの", "keys/general", /時間帯/], ["stop", "posting", /Stop bookings/], ["don't post anything until I say so", "posting", /Stop bookings/], ["I got a copyright warning", "posting/sent", /cannot see what a network decided/], ["my reels all have the same music", "review", /another track/], ["声がロボットみたい", "explainer", /別の声/], ["can you make me a video about our summer sale", "assistant", /you still approve/], ["夏のセールの動画を作って", "assistant", /承認はいつもあなた/], ["it posted twice", "posting/sent", /there twice/], ["2回投稿された", "posting/sent", /二つある/], ["can you approve them for me", "review", /^No\. Each video needs your own yes/], ["I want it to post without me approving", "review", /^No\./], ["代わりに承認して", "review", /^できません/], ["承認なしで投稿して", "review", /^できません/],
    ["the text goes by too fast", "review", /shorten that line/], ["文字が速すぎて読めない", "review", /短くして/], ["nothing happened when I pressed make", "making", /whether it has started/], ["作るを押しても何も起きない", "making", /始まったか/], ["can it post to WhatsApp", "accounts", /Only the networks/], ["投稿の時間を変えたい", "posting", /週/],
  ])) { const a = await studio(true, /[ぁ-ん]/.test(t) ? "ja" : "en").say(t); assert.deepEqual(a.set, {}, t); assert.equal(a.go[0], go, `${t}: ${a.says}`); assert.match(a.says, says, t); }
  for (const [t, set] of /** @type {[string, any][]} */ ([["Book my approved videos by themselves", { "plan.on": true }], ["承認した動画を自動で予約して", { "plan.on": true }], ["Add travel videos", { "drafts.kinds": ["recipe", "travel"] }], ["旅行の動画も作りたい", { "drafts.kinds": ["recipe", "travel"] }], ["週に2回", { "goals.make": 2, "goals.post": 2 }]])) assert.deepEqual((await studio(true, /[ぁ-ん]/.test(t) ? "ja" : "en").say(t)).set, set, t);
  for (const t of ["Do not book by itself", "自動で予約しないで"]) { const s = studio(true, /[ぁ-ん]/.test(t) ? "ja" : "en"); s.store["plan.on"] = true; assert.deepEqual((await s.say(t)).set, { "plan.on": false }, t); }
  const h = createHelp({ pages: G.pages }); assert.equal((await h.helpFor("make the videos shorter"))?.go[0] === "reels", false, "that is no question about making one"); assert.notDeepEqual((await h.helpFor("投稿は週に2回でいい？"))?.go, ["posting/sent"]);
  assert.deepEqual(h.known(["results?q=snow", "nowhere?q=snow"]), ["results?q=snow"]);
});

test("what else is in a sentence is kept: the subject, the main part of the work, who is camera-shy, and that they look for people", async () => {
  for (const [t, lang, about, kinds] of /** @type {[string, string, string, string[] | undefined][]} */ ([["猫の動画", "ja", "猫", ["pets"]], ["cat videos", "en", "Cat videos", ["pets"]], ["we do weddings, mostly photography, based near Kanazawa", "en", "we do weddings, mostly photography", ["event"]], ["I want to make videos for my mum's bakery but she hates being on camera", "en", "My mum's bakery", undefined], ["保育園です。先生の募集をしたいです", "ja", "保育園。先生の募集", undefined], ["I make an app for runners", "en", "I make an app for runners", ["product"]]]))
    { const a = await studio(false, lang).say(t); assert.equal(a.set["project.about"], about, t); assert.deepEqual(a.set["drafts.kinds"], kinds, t); if (/camera/.test(t)) assert.match(a.says, /Blur faces/); if (/募集/.test(t)) assert.match(a.says, /舞台裏/); if (/app/.test(t)) assert.equal(a.set["theme.preset"], "app"); }
  for (const t of ["a pet shop", "my happy kitchen"]) assert.notEqual(story(t), "app", t); assert.equal(story("予約のアプリ"), "app");
  let a = await studio(false, "ja").say("ペット"); assert.equal(a.set["project.about"], undefined, "a kind and no more: what it is about is asked");
  for (const [t, go, says] of /** @type {[string, string, RegExp][]} */ ([["I don't like any of these videos", "review", /Reject/], ["動画が気に入らない", "review", /却下/], ["再生されない", "log", /Ctrl\+R/], ["the video won't play", "log", /Ctrl\+R/], ["change the font", "reels", /Type, colours and motion.*Save & render/], ["フォントを変えたい", "reels", /書体・色・動き.*保存して書き出し/], ["what do I do next", "review", /^Next, watch your newest video/]])) { a = await studio(true, /[ぁ-ん]/.test(t) ? "ja" : "en").say(t); assert.deepEqual(a.set, {}, t); assert.equal(a.go[0], go, `${t}: ${a.says}`); assert.match(a.says, says, t); }
  for (const t of ["Make travel videos instead", "旅行の動画に変えて"]) assert.deepEqual((await studio(true, /[ぁ-ん]/.test(t) ? "ja" : "en").say(t)).set, { "drafts.kinds": ["travel"] }, t);
});

test("the settings are read once for each answer, and an address may carry a search", async () => {
  const s = studio(true); await s.say("add tiktok"); const n = s.reads(); await s.chat.hear("and linkedin", "en"); assert.equal(s.reads() - n, 1);
  const fresh = studio(true); await fresh.chat.hear("add tiktok", "en"); assert.equal(fresh.reads(), 1, "the first answer too");
  await s.setup.propose({ add: true, say: "There", go: ["results?q=snow&x=1", "results?q=\"><b>", "javascript:alert(1)"] }); assert.deepEqual(s.setup.state().waiting?.talk?.at(-1)?.go, ["results?q=snow&x=1"]);
});

test("the small readers of a sentence", () => {
  for (const t of ["次の投稿はいつ？", "名前は何?", "はいからさん", "Back Alley Coffee", "Why Not Bakery", "Start Over Studio", "Stupid Good Pizza videos", "Undone"]) assert.equal(aside(t), "", t);
  assert.ok(aimOf("make my shop famous") && aimOf("集客したい")); assert.ok(!aimOf("I run a famous noodle bar") && !aimOf("集客したい美容室です") && !aimOf("a bakery"));
  assert.equal(subject("Make me a video about my cat"), "My cat"); assert.equal(subject("A flower shop and want to be known"), "A flower shop"); assert.equal(subject("handmade soap"), "handmade soap");
  assert.ok(asking("これって？") && asking("TikTokって")); assert.ok(!asking("TikTokも使って") && !asking("下書きを作って"));
});
