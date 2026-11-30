/**
 * FILE: test/pace-ai.test.mjs
 * PURPOSE: 30 Nov 2026: the per-reel AI record reaches Review. AI music now needs the platform's AI label (YouTube's
 *          help page lists AI generated music), the review server says so with the same rule as py/studio/ai.py
 *          needs_label, and the Review row shows "Made with AI: …" with whether YouTube's altered-content box is ticked.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("AI music needs the label in the registry, the server rule matches studio.ai, and Review shows the record", () => {
  const reg = JSON.parse(read("../shared/ai-providers.json"));
  const caps = reg.capabilities || reg.caps || Object.values(reg).find((v) => v && typeof v === "object" && v.music && v.voice);
  assert.equal(caps.music.labelRequired, true);
  assert.equal(caps.voice.labelRequired, true);
  assert.equal(caps.slowmo.labelRequired, false);
  const server = read("../server/review.mjs"), py = read("../py/studio/ai.py");
  const js = /const AI_LABEL_TOOLS = \[([^\]]*)\]/.exec(server), pyt = /LABEL_TOOLS = \(([^)]*)\)/.exec(py);
  assert.ok(js && pyt);
  assert.deepEqual(JSON.parse(`[${js[1]}]`), JSON.parse(`[${pyt[1].replace(/,\s*$/, "")}]`), "one rule in both places");
  assert.match(server, /aiLabel: notes\.some\(\(n\) => n && \(n\.label_required === true \|\| AI_LABEL_TOOLS\.includes\(n\.tool\)\)\)/);
  const rows = read("../server/ui/js/09-ideas-words.js"), pace = read("../server/ui/js/24-pace.js");
  assert.match(rows, /\$\{paceAiHtml\(ready \? m : null\)\}/, "the Review row shows the AI line");
  assert.match(pace, /function paceAiHtml\(m\)/);
  for (const k of ["pace_ai.line", "pace_ai.yt", "pace_ai.ytno", "pace_ai.t.living", "pace_ai.t.voice", "pace_ai.t.music"]) {
    assert.equal(pace.split(`"${k}":`).length - 1, 2, `${k} in English and Japanese`);
  }
});
