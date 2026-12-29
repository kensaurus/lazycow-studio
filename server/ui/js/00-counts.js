/* ---------- what counts as what: one rule each, for every page (BL-270, 20 Dec 2026) ----------
   The server's numbers use the same rules (server/counts.mjs); test/counts.test.mjs fails when one changes alone. A page
   that needs a number takes it from here: a list of states written into a page is how two pages came to disagree. */
const GOING = ["planned", "scheduled", "queued"];
/* Still to go: a reminder, a booking on the site, or one the studio sends itself. */
const stillToGo = (p, now = Date.now()) => p.network !== "all" && GOING.includes(p.status) && !!p.at && Date.parse(p.at) > now;
/* Booked: it goes out by itself (a reminder is for a person to post). */
const isBooked = (p, now = Date.now()) => stillToGo(p, now) && p.status !== "planned";
/* Out: posted, or booked on a site whose time has passed (until a check says otherwise). */
const wentOut = (p, now = Date.now()) => p.status === "posted" || (p.status === "scheduled" && !!p.at && Date.parse(p.at) <= now);
/* Don't post, and nothing booked ahead: a marked reel with a booking still needs its yes. `posts`: the reel's own. */
const isShelved = (posts, now = Date.now()) => posts.some((p) => p.status === "skipped") && !posts.some((p) => stillToGo(p, now));
/* Waits for a person's yes or no. */
const waitsForReview = (r, { busy, shelved } = {}) => !!r.rendered && r.status === "rendered" && !r.house && !busy && !r.wordsPending && !r.picturesPending && !shelved;
/* The one thing to do next (server/contents.mjs has the same rule; test/contents.test.mjs runs both). */
const nextUp = ({ clips = 0, made = 0, review = 0, ready = 0, booked = 0, sent = 0 } = {}) =>
  review ? "review" : ready && !booked ? "book" : !made ? (clips ? "make" : "add") : booked ? "wait" : sent ? "learn" : "make";
/* Approved, with nowhere to go yet. */
const readyToPost = (r) => !r.house && r.status === "approved" && reelState(r) === "topost";
/* The networks this project uses: Accounts' "Ready" and "Needs one step" together, and the number on Settings. */
const netsInUse = () => POST_NETS.filter((n) => chanOf(n) && !chanOf(n).off);  // "off": true in channels.json = not used here
