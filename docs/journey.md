# The way a video goes

Decided 2026-12-24. The owner asked for a look from outside, because the studio was "hard to understand what is what".

The menu used to name places. Now it is the way itself: five numbered steps, in the order a video goes through them.

| | Step | You do | Its pages |
|:--|:--|:--|:--|
| | **Today** | See where everything stands and press the one filled button | Overview, Comments |
| 1 | **Footage** | Film and add clips | What to film, Library, By subject, By day, Repeats, Add footage |
| 2 | **Make** | Turn clips into videos | Videos, Explainers, Long videos, App videos, Photo posts, Words, Assistant |
| 3 | **Review** | Watch, then approve or reject | To review, Better versions |
| 4 | **Post** | See when and where each video goes out | Schedule, YouTube channel |
| 5 | **Learn** | See what worked and what to try next | Results, Research |
| ⚙ | **Settings** | Connect accounts, choose the AI, link Claude | Accounts, General, AI, Claude & API, History |

## Rules

- **One name each.** A step has the same name and number in the menu, on Today, on What AI does, in the guides and in what the MCP server says.
- **One number each.** The number beside a step is the number its page shows (`jnCount`, `server/ui/js/51-journey.js`). It lights up once when it grows.
- **One filled button.** Today fills the button of the step that waits for you. The others are quiet.
- **Pictures before words.** What to film, Make and Review show frames of the videos themselves. Days, stories and weeks are drawn as small blocks. The explanation is behind the "?".
- **One place for a setting.** Everything about AI is under Settings › AI. Everything about Claude, the MCP server and the API is under Settings › Claude & API.
- **Simple mode** has the same steps and hides pages, never a step.

## Where it is

`server/ui/js/51-journey.js` and `server/ui/css/19-journey.css`. `test/journey.test.mjs` keeps the order, the names and the numbers. How things look is in [one-look.md](one-look.md).
