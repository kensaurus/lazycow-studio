/**
 * FILE: server/contents.mjs
 * PURPOSE: What a project holds, place by place, for GET /api/contents and the MCP tool studio_status.
 * OVERVIEW: contentsOf() counts by the rules of counts.mjs and puts the numbers under the address of the page that shows
 *           them ("product", "footage/library"), so a tab, a script and an assistant say the same. nextUp() is the one
 *           thing to do next. The page has the same nextUp in server/ui/js/00-counts.js; test/contents.test.mjs runs both.
 * DEPENDENCIES: counts.mjs (pure)
 * USAGE: import { contentsOf, nextUp } from "./contents.mjs"
 * NOTES: `n: null` means not known now; it is never shown as 0.
 */
import { isShelved, stillToGo, waitsForReview, wentOut } from "./counts.mjs";

/** The one thing to do next. `made`: every kind of video or photo post there is.
 *  @param {{clips?: number, made?: number, review?: number, ready?: number, booked?: number, sent?: number}} c */
export const nextUp = ({ clips = 0, made = 0, review = 0, ready = 0, booked = 0, sent = 0 } = {}) =>
  review ? "review" : ready && !booked ? "book" : !made ? (clips ? "make" : "add") : booked ? "wait" : sent ? "learn" : "make";
export const NEXT_AT = { review: "review", book: "posting", make: "reels", add: "footage/sources", wait: "posting", learn: "results" };

const iso = (/** @type {number | null | undefined} */ s) => (s ? new Date(s * 1000).toISOString() : null);
const max = (/** @type {any[]} */ xs) => xs.filter(Boolean).sort().pop() || null;

/** @param {{overview: any, posts: any[], vlogs: any[], files: any, busy?: (slug: string) => boolean, now?: number}} from */
/** Has somebody worked in this project? A reel, a long video, a photo post, an app film, or a post that is booked or out. */
export const inUseBy = (/** @type {Record<string, any>|null|undefined} */ places) => ["reels", "videos", "photos", "product", "posting", "posting/sent"].some((k) => places?.[k]?.n > 0);

export function contentsOf({ overview, posts, vlogs, files, busy = () => false, now = Date.now() }) {
  const reels = (overview?.reels || []).filter((/** @type {any} */ r) => !r.house), log = (posts || []).filter((p) => p.network !== "all");
  // "Don't post" is kept under the network "all" (py/studio/posting.py), so it is read from every row, not from `log`.
  const off = new Set((posts || []).filter((p) => p.status === "skipped").map((p) => p.slug)), out = new Set(log.filter((p) => ["planned", "scheduled", "queued", "posted"].includes(p.status)).map((p) => p.slug));
  const newest = (/** @type {any[]} */ xs) => iso(Math.max(0, ...xs.map((r) => r.updated || 0)));
  const review = reels.filter((/** @type {any} */ r) => waitsForReview(r, { busy: busy(r.slug), shelved: off.has(r.slug) && isShelved(posts.filter((p) => p.slug === r.slug), now) }));
  const ready = reels.filter((/** @type {any} */ r) => r.status === "approved" && r.rendered && !off.has(r.slug) && !out.has(r.slug));
  const ahead = log.filter((p) => stillToGo(p, now)).map((p) => p.at).sort((a, b) => Date.parse(a) - Date.parse(b));
  // The same rows as Post › Sent: every post that is not history, on a network its video is out on.
  const at = (/** @type {any} */ p) => `${p.slug} ${p.network}`, live = new Set(log.filter((p) => wentOut(p, now)).map(at));
  const sent = log.filter((p) => !["replaced", "dropped", "failed"].includes(p.status) && live.has(at(p)));
  const explain = reels.filter((/** @type {any} */ r) => r.type === "explainer"), built = (vlogs || []).filter((p) => p.built), lib = overview?.library || {};
  const apps = files?.apps || null, films = apps ? apps.reduce((/** @type {number} */ a, /** @type {any} */ k) => a + k.videos, 0) : null;
  const known = (/** @type {any} */ x) => x || { n: null };
  const places = {
    "footage/library": { n: overview ? lib.ranch || lib.total || 0 : null },
    reels: { n: overview ? reels.length : null, made: overview ? reels.filter((/** @type {any} */ r) => r.rendered).length : null, newest: newest(reels) },  // made: the ones with a video to watch
    explainer: { n: overview ? explain.length : null, newest: newest(explain) },
    videos: { n: built.length, planned: (vlogs || []).length, newest: max(built.map((p) => p.built.made)) },
    product: { n: films, apps: apps?.length ?? null, newest: max((apps || []).map((/** @type {any} */ k) => k.newest)) },
    photos: known(files?.photos), words: known(files?.words),
    review: { n: overview ? review.length : null }, versions: known(files?.versions),
    posting: { n: posts ? ahead.length : null, next: ahead[0] || null }, "posting/sent": { n: posts ? sent.length : null, newest: max(sent.map((p) => p.at)) },
    comments: known(files?.comments),
  };
  const next = nextUp({ clips: places["footage/library"].n || 0, made: reels.length + built.length + (films || 0) + (files?.photos?.n || 0), review: review.length, ready: ready.length, booked: ahead.length, sent: sent.length });
  return { places, apps, ready: ready.length, next: { do: next, page: /** @type {any} */ (NEXT_AT)[next] } };
}
