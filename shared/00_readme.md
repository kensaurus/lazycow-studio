# shared

- `spec.json`: frame sizes, safe zones, the ranch point (2 km radius), loudness target, tag-model prices, banned phrases.
- `channels.json`: which file goes to which network (size, frame rate, length limit, cover, who posts). Read by the packager and the editor's Exports tab.
- `layout.mjs`: which format a canvas is, and its safe box.
- `guard.mjs`: the fact guard for the tests, which check the shipped words with it (the studio itself uses `py/studio/guard.py`, the same rules).
- `story-layout.mjs`: where Story puts the hook, the lines and the end card, in four text styles (`column`, `centre`, `lower`, `split`); `lineBox(L, side)` places one caption on the left or right. Every box is checked against the safe zone by `test/story.test.mjs`.
- `looks.json`, `looks.mjs`: the picture looks and word recipes Story can layer (read by `py/studio/staging.py` and `src/looks.tsx`); `story-layout.mjs` also places their kicker, countdown number, rail, meter and season marks.
- `reels.json`: the reels' on-screen words, written by `python -m studio reels --plan` and checked by `test/story.test.mjs`.
- `looks.json` also lists the 25 cut styles (`whip`, `glitch`, `letters` …) with a plain `what` line each; `mirror` is never drawn at random because it folds people in two.
- `film-language.json`: what an app video can look and sound like (lettering, colours' patterns, cuts, openings, songs), each with its character. `py/studio/film.py` picks from it, `src/Film.tsx` draws it; `py/studio/score.py` plays the songs.
- `answers.json`: what people ask about the studio, with the words that point to each question, the answer in English and Japanese, and its page. Read by `server/chat-help.mjs`, checked by `test/chat-help.test.mjs`.
- `story-boxes/`: the story boxes that come with the studio, each a file as anybody could write it (`docs/story-boxes.md`). Read by `py/studio/storybox.py`, checked by `py/tests/test_storybox.py`.
- `playbooks.json`: per-network rules (format, caption length, hashtags, links, best time, comments), from `docs/research/2026-11-09-channel-playbooks.md`. Shown on Accounts and in the post panel.
- `profiles/`: the profile kit (`profiles.json`: name, bio and link per network) with its avatar and X header images, checked by `test/profiles.test.mjs`.
- `workflows/`: the Workflow page's templates (one JSON each: `id`, `name`/`summary`/`who` in en and ja, `blocks` per AI capability: `{on: false}`, a registered `{provider, model}`, or `@default` / `@cheapest` / `@own`). Read and checked by `py/studio/workflow.py` (never text-to-video, registered models only) and `py/tests/test_workflow.py`.
