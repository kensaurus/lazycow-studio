/**
 * FILE: test/render-line.test.mjs
 * PURPOSE: Which waiting video is made next (server/render-line.mjs): the one that goes out first, a person's own choice
 *          above that, nothing waiting for ever, and a reason a page can show for every place.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { firstBooking, inOrder, LATE_MS, placeOf, UNBOOKED_MS } from "../server/render-line.mjs";
import { serverSource } from "./fixtures/server-source.mjs";

const NOW = Date.parse("2026-12-30T00:00:00Z"), DAY = 86400e3, at = (days) => new Date(NOW + days * DAY).toISOString();
const post = (slug, days, status = "scheduled", network = "youtube") => ({ slug, network, status, at: at(days) });
const job = (slug, minute, more = {}) => ({ slug, kind: "build", queued: NOW + minute * 60e3, ...more });
const names = (line, booked) => inOrder(line, booked).map((j) => j.slug);

test("a film that goes out in three days is made before films booked in two months", () => {
  const booked = firstBooking([post("spring", 60), post("snow", 3), post("snow", 1, "dropped"), post("story-lake", 30, "queued", "facebook")], NOW);
  assert.deepEqual(names([job("spring", 0), job("lake", 1), job("snow", 2)], booked), ["snow", "lake", "spring"]);
});

test("the first day counts: what the studio still holds back is the most urgent, what is out is not", () => {
  const b = firstBooking([post("a", 9), post("a", 4, "queued", "facebook"), post("b", -1, "queued", "x"), post("c", -1), post("d", -1, "posted"), post("e", 5, "skipped", "all"),
    post("f", 2, "planned", "instagram"), { slug: "g", network: "x", status: "queued", at: null }, { slug: "h", network: "x", status: "queued", at: at(-20) }], NOW);
  assert.deepEqual([...b.keys()].sort(), ["a", "b", "f"]);
  assert.equal(b.get("a").network, "facebook"); assert.ok(LATE_MS < 20 * DAY);
  assert.equal(firstBooking({ error: "no list" }).size, 0, "a log that cannot be read changes nothing");
});

test("a video nobody booked keeps its turn and never waits for ever", () => {
  const booked = firstBooking([post("soon", 2), post("late", 40)], NOW);
  assert.deepEqual(names([job("late", 0), job("mine", 1), job("other", 2), job("soon", 3)], booked), ["soon", "mine", "other", "late"]);
  // Eight days later it goes before a film that is booked for the next days.
  const next = firstBooking([{ slug: "new", network: "youtube", status: "scheduled", at: at(8.5) }], NOW + 7.9 * DAY);
  assert.deepEqual(names([{ ...job("new", 0), queued: NOW + 7.9 * DAY }, job("mine", 1)], next), ["mine", "new"]);
  assert.equal(UNBOOKED_MS, 7 * DAY);
});

test("equal ones keep their order, and sorting twice changes nothing", () => {
  const booked = firstBooking([post("a", 3), post("b", 3)], NOW), line = [job("b", 5), job("a", 1), job("x", 2), job("y", 2)];
  const once = inOrder(line, booked);
  assert.deepEqual(once.map((j) => j.slug), ["b", "a", "x", "y"]);
  assert.deepEqual(inOrder(once, booked), once);
  assert.deepEqual(line.map((j) => j.slug), ["b", "a", "x", "y"], "the list given is left alone");
});

test("a person's choice goes before everything, the last press on top; then what was being made already", () => {
  const booked = firstBooking([post("soon", 0.1)], NOW);
  const line = [job("soon", 0), job("back", 1, { resumed: true }), job("again", 2, { tries: 1 }), job("one", 3, { front: NOW + 1 }), job("two", 4, { front: NOW + 2 })];
  assert.deepEqual(names(line, booked), ["two", "one", "back", "again", "soon"]);
});

test("other kinds: the sound of a booked film has its day, a comparison of openings and a product video have their turn", () => {
  const booked = firstBooking([post("film", 2), post("cafe-app", 1)], NOW);
  const line = [job("openings-film", 0, { kind: "openings" }), job("cafe-app", 1, { kind: "product" }), job("film", 2, { kind: "remix" })];
  assert.deepEqual(names(line, booked), ["film", "openings-film", "cafe-app"]);
  assert.equal(placeOf(line[0], booked).why, "line"); assert.equal(placeOf(line[1], booked).why, "line");
});

test("every place has its reason, in both languages", () => {
  const booked = firstBooking([post("film", 2)], NOW), p = placeOf(job("film", 0), booked, "Asia/Tokyo");
  assert.deepEqual([p.why, p.at, p.network], ["booked", at(2), "youtube"]);
  assert.match(p.says[0], /^Goes out .*1 Jan.* on YouTube/); assert.match(p.says[1], /1月1日.*YouTube.*で公開/);
  assert.equal(placeOf(job("x", 0, { front: 1, tries: 1 }), booked).why, "asked");
  assert.equal(placeOf(job("x", 0, { tries: 1 }), booked).why, "again"); assert.equal(placeOf(job("x", 0, { resumed: true }), booked).why, "resumed");
  for (const j of [job("x", 0), job("x", 0, { front: 1 }), job("x", 0, { tries: 1 }), job("x", 0, { resumed: true })]) assert.ok(placeOf(j, booked).says.every((s) => s.length > 2));
});

test("the server: a plan saved while its old version is being made is made too, and a restart starts nothing on its way out", () => {
  const src = serverSource();
  assert.match(src, /if \(b\.render\) startRender\(b\.project\.slug, "build", \{ fresh: true \}\)/);
  assert.match(src, /if \(running \|\| queueFrozen \|\| /, "the render stopped for a restart must not start the next one");
});
