/** The chat of a project that is set up already, without Claude, through the whole chat (30 Dec 2026): a question, a complaint
 *  and small talk change nothing, a wish changes what it names, a second wish goes on from the first, and what is said about a
 *  network is true. (server/chat-wish.mjs, server/chat-help.mjs, server/setup-chat.mjs) */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { after, test } from "node:test";
import { createHelp, NOT_SURE } from "../server/chat-help.mjs";
import { parts, sortOf } from "../server/chat-wish.mjs";
import { inUseBy } from "../server/contents.mjs";
import { createSetup, SETTINGS } from "../server/setup.mjs";
import { createSetupChat } from "../server/setup-chat.mjs";

const S = (f) => JSON.parse(readFileSync(new URL(`../shared/${f}.json`, import.meta.url), "utf8")), G = S("guide"), CH = S("channels").channels.map((c) => ({ id: c.id, name: c.name, short: c.short })), K = S("video-kinds").kinds;
const P = S("starter-stories").stories.map((p) => ({ id: p.id, what: p.about.en, name: p.theme.title, hook: p.theme.hook, own: p.kind })), dir = mkdtempSync(join(tmpdir(), "chat-existing-")); let made = 0;
after(() => rmSync(dir, { recursive: true, force: true }));
const HAS = { "project.name": "Slow Yoga", "project.about": "I teach yoga in Lisbon", networks: ["youtube-shorts", "instagram"], "drafts.kinds": ["fitness"], "goals.make": 2, "goals.post": 2, "project.timezone": "Europe/Lisbon" };
/** A studio that is set up. `state`: how its networks stand (YouTube is not connected, Instagram cannot be seen from here). */
async function studio(state = { "youtube-shorts": { used: true, ok: false }, instagram: { used: true, ok: null } }, problems = [], has = HAS, more = {}) {
  const store = structuredClone(has), facts = async () => ({ now: structuredClone(store), fixed: [], networks: CH, presets: P, themes: {}, folders: [], kinds: K, others: [], ...more });
  const setup = createSetup({ file: join(dir, `${++made}.json`), facts, write: async () => {}, remove: async () => {}, changed: () => {}, check: async (_s, t) => t });
  const steps = G.steps.map((s) => ({ ...s, n: { footage: 9, make: 5, post: 4 }[s.id] || 0, here: s.id === "review" }));
  const help = createHelp({ pages: G.pages, problems: () => problems, zone: () => "Europe/Lisbon", guide: async () => ({ steps, now: [], nextPost: "2026-12-31T11:00:00Z" }), nets: async () => CH.map((c) => ({ id: c.id, name: c.short || c.name, used: false, ok: null, ...(state[c.id] || {}) })) });
  const chat = createSetupChat({ setup, help, launch: () => { throw new Error("no Claude here"); } });
  const lang = (/** @type {string} */ t) => (/[ぁ-んァ-ン一-龥]/.test(t) ? "ja" : "en");
  return async (/** @type {string} */ t) => {
    await chat.open(lang(t), has === HAS); if (more.look) more.look(chat.state(), setup, facts); await chat.hear(t, lang(t)); const w = setup.state().waiting, i = w.talk.findLastIndex((x) => x.who === "you"), said = w.talk.slice(i + 1);
    return { set: Object.fromEntries(w.rows.map((r) => [r.set, r.to])), say: said.map((x) => x.say).join(" "), go: said[0]?.go || [] };
  };
}

test("a question, a complaint, small talk and an order change nothing, whatever they name", async () => {
  for (const t of [
    "Is TikTok free?", "Does TikTok work?", "TikTok doesn't work", "Is YouTube connected?", "YouTube rejected my video", "Will you post to Facebook without asking me?", "Do you make travel videos?", "My yoga video looks bad", "My Instagram got banned", "How do I add TikTok?",
    "How do I stop posting to YouTube?", "Can I add TikTok?", "I never use Facebook", "I don't have a TikTok account", "sign out of TikTok", "I am 45 years old", "I'm not happy", "We are closed in January", "About page please", "I hate the song it picked", "Is it posting in London time?",
    "Do prices show up?", "The price is wrong in the video", "I like the travel videos better", "I want to post a recipe", "I deleted a video by mistake, can I get it back?", "Post the video now", "Delete my project", "Uninstall this", "How many videos a week should I post?", "blue potatoes", "thanks", "hello",
    "英語にして", "字幕を英語にして", "日本語でお願いします", "Japanese", "I want English captions", "I am a beginner", "I run out of ideas", "I am the owner", "I am an old man", "We are a small team", "I am the best", "It is about time you posted something", "We are about to close the shop", "We sell nothing", "動画を作っています", "YouTube rejected my video", "Twice a week is too much", "Do travel videos work?",
    "turn off the music", "turn down the volume", "we are in Tokyo this week", "My video is called Sunset and it looks wrong", "Is our name Moon Yoga?", "our name is wrong", "delete my YouTube videos", "Never post on Sundays", "don't post anything today", "I only get 3 views a week", "We work 3 days a week", "I run into errors", "We make mistakes", "We make no progress", "switch to Japanese", "TikTok?", "音楽を変えて", "字幕を消して", "今日は投稿しないで", "YouTubeの動画を消して", "名前が違います",
    "動画の名前を夕日に変えて", "名前を動画に入れてください", "Put the name in the video", "名前を確認したいです", "店の名前を知りたいです", "名前を短くしたいです", "お店の名前を入れたいです", "名前を画面に出したいです", "名前を英語にして", "名前を見えるようにしてください", "名前を前のままにしてください", "名前を元に戻して", "名前を別のものに変えたい", "TikTokへの投稿を止めるには？", "YouTubeをやめるには", "TikTokにログインするには？", "Pinterestを追加するには？", "TikTokは無料ですか？", "Instagramは使えますか？", "自分の音楽を使えますか？", "料理の動画は作れますか？", "旅行の動画を見たいです", "画面が真っ白です", "この曲が嫌いです",
    "私は45歳です", "ヨガの動画が暗すぎます", "この動画は使わないでください", "投稿を全部消して", "値段を出さないようにできますか？", "値段が間違っています", "インスタにログインできない", "週に何本ですか？", "動画が長すぎます", "ありがとう", "こんにちは",
  ]) { const a = await (await studio())(t); assert.deepEqual(a.set, {}, t); assert.ok(a.say, t); assert.doesNotMatch(a.say, /set that way already|もう、そうなって/, t); }
});

test("a wish changes what it names, and only that", async () => {
  const nets = (...n) => ({ networks: n }), YT = "youtube-shorts", IG = "instagram";
  for (const [t, want] of [
    ["Post on LinkedIn too", nets(YT, IG, "linkedin")], ["Can you also put my stuff on Pinterest?", nets(YT, IG, "pinterest")], ["Could you add TikTok please?", nets(YT, IG, "tiktok")], ["TikTokを追加してもらえますか？", nets(YT, IG, "tiktok")], ["LinkedInにも投稿したい", nets(YT, IG, "linkedin")],
    ["take Instagram out", nets(YT)], ["disconnect Instagram", nets(YT)], ["Remove Instagram", nets(YT)], ["turn off YouTube", nets(IG)], ["Instagramはなしで", nets(YT)], ["Instagramを消して", nets(YT)], ["Instagramをやめたい", nets(YT)],
    ["add Pinterest and remove Instagram", nets(YT, "pinterest")], ["Everything but Instagram", nets(YT)], ["Stop everything except YouTube", nets(YT)], ["YouTubeにだけ投稿したい", nets(YT)], ["Only TikTok and YouTube", nets(YT, "tiktok")],
    ["More cooking videos please", { "drafts.kinds": ["fitness", "recipe"] }], ["Make travel videos instead", { "drafts.kinds": ["travel"] }], ["five a week", { "goals.make": 5, "goals.post": 5 }], ["毎日投稿したい", { "goals.make": 7, "goals.post": 7 }],
    ["I don't want prices in my videos", { "project.noPrices": true }], ["Set the clock to Tokyo", { "project.timezone": "Asia/Tokyo" }], ["ニューヨーク時間にして", { "project.timezone": "America/New_York" }], ["I moved to Berlin", { "project.timezone": "Europe/Berlin" }], ["ベルリンに引っ越しました", { "project.timezone": "Europe/Berlin" }],
    ["rename the project to Moon Yoga", { "project.name": "Moon Yoga" }], ["名前を「月ヨガ」に変えて", { "project.name": "月ヨガ" }], ["Rename it to Moon Yoga and post on LinkedIn too", { "project.name": "Moon Yoga", networks: ["youtube-shorts", "instagram", "linkedin"] }], ["Rename it to Sun and Moon", { "project.name": "Sun and Moon" }], ["Rename it to Grab and Go", { "project.name": "Grab and Go" }], ["rename it to stop and show", { "project.name": "stop and show" }], ['Rename it to "Stop and Show Me" and add TikTok', { "project.name": "Stop and Show Me", networks: ["youtube-shorts", "instagram", "tiktok"] }], ["名前をムーンヨガに変えて", { "project.name": "ムーンヨガ" }], ["お店の名前を月の料理教室にしてください", { "project.name": "月の料理教室" }], ["I sell mats now", { "project.about": "I sell mats now" }], ["We also teach pilates now", { "project.about": "I teach yoga in Lisbon. We also teach pilates now" }], ["ピラティスも教えています", { "project.about": "I teach yoga in Lisbon. ピラティスも教えています" }], ["I'm a pottery teacher", { "project.about": "A pottery teacher" }], ["パン屋です", { "project.about": "パン屋" }], ["Thai lessons too", { "drafts.kinds": ["fitness", "language"] }], ["英語のレッスンも作りたい", { "drafts.kinds": ["fitness", "language"] }], ["Do travel videos instead", { "drafts.kinds": ["travel"] }], ["週1本で十分です", { "goals.make": 1, "goals.post": 1 }], ["やっぱりInstagramはやめておきます", nets(YT)],
    ["Please remove LinkedIn and add Threads", nets(YT, IG, "threads")], ["we don't use Instagram anymore", nets(YT)], ["let's try TikTok", nets(YT, IG, "tiktok")], ["I can only manage one video a week", { "goals.make": 1, "goals.post": 1 }], ["our name is Moon Yoga now", { "project.name": "Moon Yoga" }], ["プロジェクト名を月ヨガにして", { "project.name": "月ヨガ" }], ["月ヨガという名前にして", { "project.name": "月ヨガ" }], ["I live in Paris", { "project.timezone": "Europe/Paris" }], ["音楽の動画も作りたい", { "drafts.kinds": ["fitness", "music"] }], ["We run a bakery now", { "project.about": "A bakery" }],
    ["カフェをやっています", { "project.about": "カフェをやっています" }],
  ]) assert.deepEqual((await (await studio())(t)).set, want, t);
});

test("a second wish goes on from the first, and one can be taken back", async () => {
  const a = await studio(); await a("add LinkedIn"); assert.deepEqual((await a("Pinterest too")).set, { networks: ["youtube-shorts", "instagram", "linkedin", "pinterest"] });
  assert.deepEqual((await a("not LinkedIn")).set, { networks: ["youtube-shorts", "instagram", "pinterest"] });
  const back = await a("remove Pinterest"); assert.deepEqual(back.set, {}); assert.match(back.say, /out of the plan again/);
  const b = await studio(); await b("Add cooking videos"); assert.deepEqual((await b("and travel videos")).set, { "drafts.kinds": ["fitness", "recipe", "travel"] });
  const long = await (await studio(undefined, [], { ...HAS, "project.about": "I teach yoga in Lisbon ".repeat(6) }))("We also teach pilates now"); assert.deepEqual(long.set, {}); assert.match(long.say, /160 letters/);
  const d = await studio(); await d("five a week"); assert.deepEqual((await d("actually four")).set, { "goals.make": 4, "goals.post": 4 }); assert.match((await d("never mind")).say, /Nothing has changed yet/);
  const c = await studio(); await c("LinkedInにも投稿したい"); assert.deepEqual((await c("How do I add TikTok?")).set, { networks: ["youtube-shorts", "instagram", "linkedin"] }, "a question keeps what waits");
  assert.match((await (await studio())("two videos a week")).say, /set that way already/); const last = await (await studio())("Stop making fitness videos"); assert.deepEqual(last.set, {}); assert.match(last.say, /One has to stay/);
});

test("what is said about a network is how it stands", async () => {
  const off = await studio(); assert.match((await off("Is YouTube connected?")).say, /YouTube is not connected yet/); assert.match((await off("YouTubeはつながっていますか？")).say, /まだつながっていない/); assert.match((await off("why did my post not go out yesterday?")).say, /YouTube is not connected yet/);
  const seen = await off("Is Instagram on?"); assert.match(seen.say, /cannot see from here/); assert.deepEqual(seen.go, ["accounts", "posting"]); assert.match((await off("Does TikTok work?")).say, /not in use in this project/);
  const on = await studio({ "youtube-shorts": { used: true, ok: true }, instagram: { used: true, ok: true } }); assert.match((await on("Is YouTube connected?")).say, /YouTube is connected, and I see no problem/);
  const bad = await studio({ "youtube-shorts": { used: true, ok: true } }, [{ level: "red", title: "The YouTube sign-in has ended", ja: { title: "YouTubeのサインインが切れています" }, fix: { href: "#/accounts" }, alert: { network: "youtube-shorts" } }]);
  assert.match((await bad("YouTube is broken")).say, /The YouTube sign-in has ended/);
});

test("an agent is told which networks are connected", () => {
  const h = createHelp({ pages: G.pages }), now = JSON.parse(h.nowLine({ steps: [] }, [{ name: "YouTube", used: true, ok: false }, { name: "TikTok", used: true, ok: null }, { name: "X", used: false, ok: true }]));
  assert.equal(now.networks_in_use.YouTube, "not connected yet"); assert.match(now.networks_in_use.TikTok, /cannot be seen/); assert.equal(now.networks_in_use.X, undefined);
});

test("common questions get their own answer", async () => {
  for (const [t, page] of [
    ["is it safe to close the browser?", "posting"], ["パソコンを閉じても投稿されますか？", "posting"], ["Does my computer have to stay on?", "posting"], ["What time will the next video be posted?", "posting"], ["次の投稿はいつ？", "posting"], ["why did my video go out twice?", "posting/sent"], ["Why does nobody watch my videos?", "results"],
    ["Will you post without asking me?", "guide"], ["勝手に投稿されませんか？", "guide"], ["My reel has no sound", "review"], ["動画に音が入っていません", "review"], ["my clips are not uploading", "footage/sources"], ["間違えて動画を消してしまいました", "reels"], ["How do I rename the project?", "keys/brand"], ["画面が真っ白です", "log"],
    ["Which networks do you post to?", "accounts"], ["How do I log out of TikTok?", "accounts"], ["TikTokをやめるには？", "accounts"], ["Nothing works!", "accounts"], ["これは何ですか？", "guide"], ["delete my YouTube videos", "posting/sent"], ["turn off the music", "review"], ["switch to Japanese", "keys/general"], ["字幕を英語にして", "keys/general"], ["YouTube rejected my video", "posting/sent"], ["名前が違います", "keys/brand"], ["Never post on Sundays", "posting"],
  ]) { const a = await (await studio())(t); assert.equal(a.go[0], page, `${t} -> ${a.go} ${a.say}`); }
  assert.deepEqual((await (await studio())("my clips are all sideways")).go, NOT_SURE.go, "what is not known is said to be so");
  assert.match((await (await studio())("hello")).say, /^Hello!/); assert.match((await (await studio())("ありがとう")).say, /どういたしまして/);
});

test("a sentence is sorted before anything reads it", () => {
  for (const t of ["Can you stop posting to X?", "please add captions", "We'd like more vlogs", "投稿を増やしたい", "毎日にしてください"]) assert.equal(sortOf(t), "wish", t);
  for (const t of ["", "?", "Can I stop it?", "why not", "I want to see my videos", "I want to know the price", "this video please", "どこで変えますか"]) assert.equal(sortOf(t), "", t);
  assert.deepEqual(parts("add Pinterest, drop X and only TikTok").map((p) => p.does), ["add", "take", "only"]);
});

test("the example sentences of the README fill in all they say, without Claude", async () => {
  for (const [file, name, zone] of [["README.md", "Petit Four", "Europe/Paris"], ["README.ja.md", "こむぎ", "Asia/Tokyo"]]) {
    const say = /^> (?!\[|<|!)(.+)$/m.exec(readFileSync(new URL(`../${file}`, import.meta.url), "utf8").slice(0, 9000))?.[1].replace(/[*"]/g, "").trim() || "", r = (await (await studio({}, [], { networks: [] }))(say)).set;
    assert.deepEqual([r["project.name"], [...(r.networks || [])].sort(), r["goals.make"], r["goals.post"], r["project.noPrices"], r["project.timezone"]], [name, ["instagram", "tiktok"], 2, 2, true, zone], say);
  }
});

test("a project that has made videos is no newcomer, whatever its settings leave empty", async () => {
  // As in a studio that is older than the chat: nobody ever wrote what it is, nor which kinds of video, and the name comes from its own file.
  const bare = { ...HAS, "project.about": "", "drafts.kinds": [], "goals.make": null, "goals.post": null }, fixed = ["project.name", "project.about", "project.noPrices"]; let seen = null;
  const look = (/** @type {any} */ st) => { seen ??= st; }, old = () => studio(undefined, [], bare, { used: true, fixed, look });
  for (const t of ["Where do I add videos?", "動画はどこで足しますか？", "blue potatoes", "Rename the project to Moon Yoga", "We are a yoga studio in Porto", "Never show prices"]) {
    seen = null; const a = await (await old())(t); assert.equal(seen.helps, true, t); assert.doesNotMatch(JSON.stringify(seen.hello), /What kind of videos|どんな動画/, "the first question of a new studio"); assert.ok(a.say, t); assert.doesNotMatch(a.say, /What kind of videos|どんな動画を/, t); for (const f of fixed) assert.ok(!(f in a.set), `${t}: ${f} is fixed`);
  }
  assert.deepEqual((await (await old())("Post on LinkedIn too")).set, { networks: ["youtube-shorts", "instagram", "linkedin"] }); assert.deepEqual((await (await old())("three a week")).set, { "goals.make": 3, "goals.post": 3 });
  // A new one still gets its questions, also when its first video gets ready in the middle of them.
  const more = { used: false, look }; seen = null; const c = await studio(undefined, [], { ...bare, "project.name": "", networks: [] }, more); await c("Vlogs"); assert.equal(seen.helps, false); assert.match(JSON.stringify(seen.hello), /What kind of videos/);
  more.used = true; seen = null; await c("My pottery studio in Porto"); assert.equal(seen.helps, false, "the first setup goes on"); assert.deepEqual(seen.has, [], "and the page keeps its words: they follow `has`");
});

test("a first setup that was left half done asks a studio in use nothing, and one that goes on survives a restart", async () => {
  const bare = { "project.name": "Slow Yoga", "project.about": "", networks: ["instagram"], "drafts.kinds": [], "project.timezone": "Europe/Lisbon" };
  let used = false, t = Date.UTC(2026, 11, 30, 9); const file = join(dir, "half.json"), facts = async () => ({ now: structuredClone(bare), used, fixed: [], networks: CH, presets: P, themes: {}, folders: [], kinds: K, others: [] });
  /** The studio starts: everything it knows about the chat comes from the file. */
  const start = () => { const setup = createSetup({ file, facts, write: async () => {}, remove: async () => {}, now: () => t }); return { setup, chat: createSetupChat({ setup, launch: () => { throw new Error("no Claude here"); } }), q: () => setup.state().waiting.questions[0]?.ask }; };
  let s = start(); await s.chat.open("en"); await s.chat.hear("Vlogs", "en"); assert.equal(s.q(), "What are they about?");
  used = true; t += 60_000; s = start(); await s.chat.open("en"); assert.equal(s.chat.state().helps, false, "a minute later, after a restart"); assert.equal(s.q(), "What are they about?"); assert.deepEqual((await s.setup.options()).has, []);
  // The next day, and a plan of an older version, which never wrote down whether it was a first setup.
  for (const old of [true, false]) {
    s.setup.drop(s.setup.state().waiting.id); used = false; s = start(); await s.chat.open("en"); await s.chat.hear("Vlogs", "en"); used = true;
    if (old) { const v = JSON.parse(readFileSync(file, "utf8")); delete v.waiting.used; writeFileSync(file, JSON.stringify(v)); } else t += 24 * 3600_000;
    s = start(); await s.chat.open("en"); assert.equal(s.chat.state().helps, true); assert.equal(s.q(), "What can I do for you?"); assert.deepEqual(s.setup.state().waiting.rows.map((r) => r.set), ["drafts.kinds"], "what they had said stays");
    await s.chat.hear("Where do I add videos?", "en"); assert.notEqual(s.q(), "What are they about?");
    await s.chat.open("ja"); assert.match(s.q(), /[ぁ-ん]/, "the page is in Japanese now"); await s.chat.open("en"); assert.equal(s.q(), "What can I do for you?");
    await s.chat.ask("name", "en"); await s.chat.open("en"); assert.equal(s.q(), "What is it called?", "a question they pressed themselves stays open");
  }
});

test("how often, said before it is asked, is kept, and is no name and no subject", async () => {
  const bare = { "project.name": "", "project.about": "", networks: ["instagram"], "drafts.kinds": [], "project.timezone": "Europe/Lisbon" };
  for (const [ts, about] of [[["Vlogs", "twice a week", "My garden"], "My garden"], [["Vlogs", "庭のこと", "月", "週2本"], "庭のこと"]]) {
    const c = await studio(undefined, [], bare, { used: false }); let a = null; for (const t of ts) { a = await c(t); assert.doesNotMatch(a.say, /did not get that|分かりませんでした/, t); }
    assert.equal(a.set["project.about"], about); assert.equal(a.set["goals.make"], 2); assert.equal(a.set["goals.post"], 2);
  }
  const c = await studio(undefined, [], bare, { used: false }); await c("Vlogs"); await c("My garden"); assert.equal((await c("Daily")).set["project.name"], "Daily", "a name, when the name is asked");
});

test("a wish for something this project's own files decide gets a true answer", async () => {
  const more = { used: true, fixed: ["project.name", "project.about"] }, old = () => studio(undefined, [], { ...HAS, "project.about": "" }, more);
  for (const [t, says] of [["Rename it to Moon Yoga", /cannot change it here: Name/], ["The name", /cannot change it here: Name/], ["We are a bakery now", /cannot change it here: What it is/], ["名前をムーンヨガに変えて", /変えられません：名前/]]) { const a = await (await old())(t); assert.deepEqual(a.set, {}, t); assert.match(a.say, says, t); assert.doesNotMatch(a.say, /set that way already|もう、そうなって/); }
});

test("a second studio for looking only answers, and says where settings are changed", async () => {
  const more = { used: true, viewOnly: true, fixed: Object.keys(SETTINGS) }; const old = () => studio(undefined, [], HAS, more), ask = async (/** @type {string} */ t) => (await old())(t);
  for (const t of ["Post on LinkedIn too", "Rename it to Moon Yoga", "three a week", "The kinds of video"]) { const a = await ask(t); assert.deepEqual(a.set, {}, t); assert.match(a.say, /second studio, for looking only/, t); }
  assert.match((await ask("TikTokにも出して")).say, /もとのスタジオ/); assert.deepEqual((await ask("Where do I add videos?")).go, ["footage/sources"]);
});

test("a project is in use by any kind of work, not only by reels", () => {
  for (const k of ["reels", "videos", "photos", "product", "posting", "posting/sent"]) assert.equal(inUseBy({ [k]: { n: 1 } }), true, k);
  assert.equal(inUseBy({ reels: { n: 0 }, "footage/library": { n: 40 }, words: { n: 3 }, photos: { n: null } }), false, "footage alone is a beginning"); assert.equal(inUseBy(null), false);
});

test("tabs that open the chat in the same moment share one program, and it is closed at the end", async () => {
  let started = 0, alive = 0;
  const facts = async () => { await new Promise((r) => setTimeout(r, 5 + Math.random() * 20)); return { now: structuredClone(HAS), used: true, fixed: [], networks: CH, presets: P, themes: {}, folders: [], kinds: K, others: [] }; };
  const launch = () => { started++; alive++; const on = () => {}; return { stdin: { on, write: on }, stdout: new PassThrough(), stderr: { on }, on, kill: () => { alive--; } }; };
  const setup = createSetup({ file: join(dir, "tabs.json"), facts, write: async () => {}, remove: async () => {} }), chat = createSetupChat({ setup, launch: /** @type {any} */ (launch) });
  await Promise.all(["en", "ja", "en", "en", "ja"].map((l, i) => new Promise((r) => setTimeout(r, i * 7)).then(() => chat.open(l, true))));
  assert.ok(started >= 1); assert.equal(alive, 1, `${started} started`); chat.close(); assert.equal(alive, 0);
});
