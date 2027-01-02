/**
 * FILE: test/editor-act.test.mjs
 * PURPOSE: Consent, Reject and Approve in the editor: the buttons always come back, and a person who went on to
 *          another reel while the list loaded stays there.
 * OVERVIEW: Runs the page's own act() with stand-ins for the buttons, the address and the studio's answers.
 * USAGE: npm test
 */
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../server/ui/js/18-editor.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const code = src.slice(src.indexOf("const ACT_BUTTONS"), src.indexOf('$("#approve").onclick'));

function page({ loadOverview = async () => {}, api = async () => ({ slug: "a" }), dirty = false } = {}) {
  const buttons = {}, went = [], drafts = [], location = { hash: "#/reel/a" };
  const $ = (id) => (buttons[id] ||= { disabled: false, toggleAttribute() {} });
  const needsReview = () => [{ slug: "a" }, { slug: "b" }];
  const act = new Function("$", "reel", "post", "api", "toast", "ico", "esc", "renderStatus", "loadOverview", "needsReview", "go", "location", "askText", "tr", "edit", "saved", "isDirty", "letGo", "clearDraft",
    `${code}\nreturn act;`)($, { slug: "a" }, async () => "ok", api, () => {}, () => "", String, () => {}, loadOverview, needsReview, (s) => went.push(s), location, async () => "why", (k) => k, { slug: "a" }, "", () => dirty, () => drafts.push("kept"), () => drafts.push("dropped"));
  return { act, went, drafts, location, locked: () => ["consent", "reject", "approve"].some((b) => $("#" + b).disabled) };
}
test("words typed and not saved stay as a draft when the video is rejected; an approved one leaves none", async () => {
  const no = page({ dirty: true }); await no.act("reject"); assert.deepEqual(no.drafts, ["kept"]);
  const yes = page(); await yes.act("approve"); assert.deepEqual(yes.drafts, ["dropped"]);
});

const settle = () => new Promise((r) => setImmediate(r));

test("approve goes on to the next waiting reel, never back to the one just approved", async () => {
  const p = page();
  await p.act("approve");
  assert.deepEqual(p.went, ["b"]);
  assert.equal(p.locked(), false);
});

test("somebody who opened another reel or page while the list loaded stays there", async () => {
  for (const hash of ["#/reel/a-2", "#/reels", "#/posting"]) for (const name of ["approve", "reject"]) {
    const p = page({ loadOverview: async () => { p.location.hash = hash; } });
    await p.act(name);
    assert.deepEqual(p.went, [], `${name} at ${hash}`);
  }
});

test("a read that is never answered, or fails, gives the buttons back", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const never = () => new Promise(() => {});
    for (const name of ["approve", "consent"]) {
      const p = page({ loadOverview: never, api: never }), done = p.act(name);
      await settle();
      assert.equal(p.locked(), true, `${name} waits first`);
      mock.timers.tick(30000);
      await done;
      assert.equal(p.locked(), false, name);
    }
  } finally { mock.timers.reset(); }
  const fails = async () => { throw new Error("500"); };
  for (const name of ["approve", "consent"]) {
    const p = page({ loadOverview: fails, api: fails });
    await p.act(name);
    assert.equal(p.locked(), false, name);
  }
});
