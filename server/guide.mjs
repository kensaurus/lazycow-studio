/**
 * FILE: server/guide.mjs
 * PURPOSE: What the cow says, for GET /api/guide and the MCP tool studio_guide: what each page is for, where the project
 *          is on the way from a clip to a post people watch, what to do now, and tips.
 * OVERVIEW: shared/guide.json holds the texts and the tips with their sources. guideOf() adds what is true of this
 *           project: the five steps with what is in each, and `now`, the advice its own numbers ask for.
 * DEPENDENCIES: contents.mjs (its answer), counts.mjs, chat-help.mjs (what people ask)
 * USAGE: import { guideOf } from "./guide.mjs"
 * NOTES: `now` never judges a video and never promises views: each line names a number the project has.
 */
import { ANSWERS } from "./chat-help.mjs";
import { stillToGo, wentOut } from "./counts.mjs";

/** What people ask and the page where it is done, for the search box (shared/answers.json; the patterns stay here). */
const ASKED = ANSWERS.answers.map((/** @type {any} */ { words: _w, last: _l, ...a }) => a);

const DAY = 864e5;
/** @param {{guide: any, contents: any, posts?: any[] | null, networks?: {id: string, name: string}[], now?: number}} from */
export function guideOf({ guide, contents, posts, networks = [], now = Date.now() }) {
  const P = contents?.places || {}, n = (/** @type {string} */ id) => P[id]?.n || 0, next = contents?.next || null;
  const films = n("reels") + n("videos") + n("product") + n("photos"), log = (posts || []).filter((p) => p.network !== "all");
  const held = { footage: n("footage/library"), make: films, review: n("review"), post: n("posting"), learn: n("posting/sent") };
  // A step is behind you when there is something after it. App videos and explainers need no footage: that step is then "skip".
  const out = held.post + held.learn, done = { footage: held.footage > 0, make: films > 0, review: !held.review && (contents?.ready || 0) + out > 0, post: out > 0, learn: false };
  const AT = /** @type {Record<string, string>} */ ({ add: "footage", make: "make", review: "review", book: "post", wait: "post", learn: "learn" });
  const steps = guide.steps.map((/** @type {any} */ s) => ({ ...s, n: contents ? /** @type {any} */ (held)[s.id] : null, done: /** @type {any} */ (done)[s.id], here: AT[next?.do] === s.id,
    ...(s.id === "footage" && !held.footage && films ? { skip: true } : {}) }));
  /** @type {{id: string, for: string, n: number, page: string, en: string, ja: string}[]} */
  const say = [], add = (/** @type {string} */ id, /** @type {string} */ what, /** @type {number} */ k, /** @type {string} */ page, /** @type {string} */ en, /** @type {string} */ ja) => say.push({ id, for: what, n: k, page, en, ja });
  const ready = contents?.ready || 0, open = P.comments?.open || 0;
  if (held.review) add("review", "video", held.review, "review", held.review === 1 ? "1 video waits for your yes." : `${held.review} videos wait for your yes.`, `${held.review}本の動画が承認を待っています。`);
  if (open) add("comments", "reach", open, "comments", open === 1 ? "1 person waits for an answer." : `${open} people wait for an answer.`, `${open}件のコメントが返事を待っています。`);
  const week = log.filter((p) => stillToGo(p, now) && Date.parse(p.at) < now + 7 * DAY).length;
  if (ready && posts && !week) add("ready", "reach", ready, "posting", ready === 1 ? "1 finished video has no day yet." : `${ready} finished videos have no day yet.`, `完成した${ready}本の動画に、まだ投稿日がありません。`);
  if (posts) {
    // Only somebody who posts from here hears of a quiet week, and Post has nothing to book then: the way on is a new video.
    if (!week && !ready && !held.review && out) add("quiet-week", "reach", 0, "reels", "Nothing goes out in the next 7 days. A new video can.", "これから7日間、出る投稿がありません。新しい動画を作れます。");
    const lately = new Set(log.filter((p) => (stillToGo(p, now) || wentOut(p, now)) && Date.parse(p.at) > now - 60 * DAY).map((p) => p.network));
    const others = networks.filter((x) => !lately.has(x.id));
    if (lately.size === 1 && others.length) add("one-network", "reach", others.length, "posting", `All your posts go to one network. ${others.slice(0, 3).map((x) => x.name).join(", ")} can take the same video.`, `投稿先がひとつだけです。同じ動画を${others.slice(0, 3).map((x) => x.name).join("、")}にも出せます。`);
  }
  return { next, nextPost: P.posting?.next || null, steps, now: say, pages: guide.pages, tips: guide.tips, films: guide.films, answers: ASKED };
}
