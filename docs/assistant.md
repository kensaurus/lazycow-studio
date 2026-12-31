# The assistant: your Claude Code makes drafts

**Make › Assistant** hands a job to the Claude Code on your computer. It looks at your pictures, plans reels, writes lines or checks
drafts, and leaves everything for you to approve. It uses the Claude plan you are signed in with, or your own API key.

| Job | What you get | At most |
|:--|:--|:--|
| **Make reels** | It goes through a day of your footage, looks at the pictures, and makes a draft that tells what happened | 5 at once, 60 minutes |
| **Picture ideas** | A film that one picture idea carries (a toy machine, a small museum, torn paper), with new words to your pictures | 3 at once, 40 minutes |
| **Write lines** | New on-screen lines, each resting on a sentence you approved | 12 at once, 20 minutes |
| **Look at drafts** | For each draft that waits: keep, mend (what exactly) or leave out (why) | 8 at once, 30 minutes |

## Set it up

1. [Install Claude Code](https://code.claude.com/docs/en/setup) on the computer the studio runs on.
2. Sign in once in a terminal: `claude auth login`.
3. Open **Make › Assistant**. It says **Signed in**. Choose a job, then **Start**.

The page shows each step as it happens, then a report with a way to each draft. **Stop** ends the job; what it made stays.

**Two accounts on one computer?** Claude Code keeps each account in a folder of its own
([CLAUDE_CONFIG_DIR](https://code.claude.com/docs/en/settings)). Under **Model and account**, write the folder of the one the studio should
use. The page shows how much of that plan's week is used, once a job has run. When a limit is reached the job stops and says
when it ends. The studio never changes to another account by itself.

**In Docker** the studio cannot start programs of the computer around it. Connect Claude Code to the studio instead:
**Settings › Claude & API** ([mcp.md](mcp.md)).

**Not found?** Set `CLAUDE_CODE_BIN` in `.env` to the program's full path.

## What it may do

It works through the studio's MCP tools, and each job has a short list of them. A tool that is not on the list cannot be called.

| It can | It cannot |
|:--|:--|
| Look at your library's pictures and at finished reels | Approve, book, post, move or stop anything |
| Plan a reel, or plan again one that was never rendered, and send it to render | Change a reel that is approved, booked or out |
| Save lines as suggestions | Use a line before you approve it |
| | Run commands, open files or the web, or delete anything |

Pictures it looks at go to Claude, as when you show it a picture yourself. It is told to leave out library files with people in them, unless your wish asks for people.

## Whose sign-in, whose plan

The studio starts the unchanged `claude` program (`claude -p`) and lets it sign in its own way. It asks the program whether it is signed in
(`claude auth status`) and never opens, copies or stores a sign-in, a token or a key of it. The program does not get the studio's own keys.
Each person uses their own account, under
[Anthropic's terms](https://code.claude.com/docs/en/legal-and-compliance).

## For scripts and other agents

`GET /api/assistant` is the state, `POST /api/assistant` starts (`{"action":"start","job":"reels","n":2,"where":"2026-10-31"}`), stops or
sets it up ([openapi.yaml](openapi.yaml)). Over MCP: `assistant_status` and `ask_assistant`. An agent that already talks to the studio can
do the same work itself with `find_happenings`, `look_at_pictures`, `make_happening`, `word_bank` and `add_lines`.

Code: `server/assistant.mjs`, `server/routes/assistant.mjs`, `server/ui/js/52-assistant.js`, `py/studio/look_at.py`.
Tests: `test/assistant.test.mjs`, `py/tests/test_look_at.py`.
