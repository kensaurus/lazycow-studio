# Lazycow for Claude

Turn the phone videos you never edited into short vertical reels, on your own computer. Claude makes the drafts, plans
the posts and reads the results. You watch each video and press Approve. Claude has no way to approve.

## Install

1. Get [Lazycow Studio](https://kensaur.us/lazycow/) and start it. It is free and open source (Windows, Mac, Linux).
2. In Claude Code:

   ```
   /plugin marketplace add kensaurus/lazycow-studio
   /plugin install lazycow@lazycow-studio
   ```

3. Ask: "Is Lazycow Studio ready?"

You need Node 20 or newer for step 2.

## Things to ask

- "Make two reels from what I filmed this week."
- "What is waiting for my yes?"
- "Which reels worked last month, and why?"

## What it can touch

It talks only to the studio on this computer (127.0.0.1, port 4317). Your videos stay where they are. A reel can be
posted only after you approved it in the studio. No account, no tracking.

Something wrong? Run `npx lazycow doctor --mcp`. It checks the way from Claude to the studio step by step and says
which step fails. All tools: [docs/mcp.md](https://github.com/kensaurus/lazycow-studio/blob/main/docs/mcp.md).
