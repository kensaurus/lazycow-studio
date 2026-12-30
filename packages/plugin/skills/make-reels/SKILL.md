---
name: make-reels
description: Make short vertical reels from the user's own footage with Lazycow Studio, plan their posts, or say what worked. Use when the user wants a reel, short or TikTok from videos they filmed, asks what to post, or asks how their posted reels did.
---

# Make reels with Lazycow Studio

The studio runs on the user's computer. It picks shots, cuts them to free music and adds approved words. A person
approves every video in the studio. There is no tool for approving: never say a reel is approved because you made it.

1. `studio_status` first. If it cannot be reached, ask the user to start Lazycow Studio, or to run
   `npx lazycow doctor --mcp`, and stop.
2. `list_themes`, then `make_reels` for one or two themes the user would like. Few good reels beat many.
3. `job_status` until it is done. A reel takes some minutes: say so.
4. Tell the user which reels wait in Review, one line each, and what to look for. Then wait for their yes in the studio.
5. For an approved reel, `free_days` (run it with `use_read_tool`) shows the empty days and what fits. Say the network and the time,
   get a clear yes, then `publish_reel` with `at`, or `plan_post` for a reminder.
6. For "what worked", use `perf_summary`. Say how many posts a number rests on. A handful proves nothing.

Need something else, such as captions, a long video or footage search? `find_tools` with a plain sentence.
