# The way a video goes

Decided 2026-12-24, and again on 2026-12-25 and 2026-12-27. The owner asked for a look from outside, because the studio was "hard to understand what is what".

The menu used to name places. Now it is the way itself: five numbered steps, in the order a video goes through them.

On 25 December the owner looked at Comments under Today and asked: "rethink logically what the user does first? configuration page?". So the menu started with Settings for two days. On 27 December: "users dont know where to start". A menu that begins with a page a person needs once hides the page they need every day, and an empty studio had three boxes for videos on three pages. So the menu is **Today** and the five steps. **Settings** is no step: it is the gear in the corner, with a number while something is left to set up.

| | Step | You do | Its pages |
|:--|:--|:--|:--|
| | **Today** | See where everything stands and press the one filled button | Overview, The way, The pasture, History |
| 1 | **Footage** | Film and add clips | What to film, Add footage, Library, By day, By subject, Repeats |
| 2 | **Make** | Turn clips into videos | Videos, Explainers, Long videos, App videos, Photo posts, Words, Assistant |
| 3 | **Review** | Watch, then approve or reject | To review, Better versions |
| 4 | **Post** | See when and where each video goes out, and answer the people who write | Schedule, Comments, YouTube channel |
| 5 | **Learn** | See what worked and what to try next | Results, Research |
| ⚙ | **Settings**, in the corner | Set the studio up, once | Overview, Accounts, AI, General, Claude & API |

## What a person does first

1. Open the studio. It opens on **Today**, always. In an empty one Today is one box for the videos, and the map of the way. Every other empty page has one key that leads there (`ctAdd`); only **Footage › Add footage**, whose whole job it is, has a box of its own.
2. Drop the videos in. The first video makes itself.
3. Only then say where it goes. No sign-in stands before the first video.
4. From then on Today says what needs you and shows what goes out next.

The number beside Settings counts what is left to set up, and goes away at none (`paintStartChip`, the `set` steps of `startSteps`). There is no set-up window over the page any more.

## Rules

- **One row of tabs.** The pages of a step and the views of a page stand in one row in the head of the page (`headViews`, `server/ui/js/02-nav-tools.js`). When they do not fit, the views fold behind one key that says which one is open. On a phone the menu is the bar at the foot, where the thumb is.
- **A tick means done.** Settings › Overview ticks the networks when at least one is signed in. A network you post to by hand needs no sign-in: it counts as ready and earns no tick. The project is ticked when it has a time zone and a name. The number on the gear is the number of cards that say **To do**.

- **A page stands where its work happens.** Comments, mentions and posts worth a reply are one page under Post, because people answer what went out. Somebody who waits for an answer is also a line in **What needs you** on Today. History is under Today, because it says what happened, not how the studio is set.
- **An old address keeps working.** `#/ideas/mentions` and `#/ideas/bluesky` open the same lists under Post › Comments.

- **One name each.** A step has the same name and number in the menu, on Today, on What AI does, in the guides and in what the MCP server says.
- **One number each.** The number beside a step is the number its page shows (`jnCount`, `server/ui/js/51-journey.js`). It lights up once when it grows. Settings › Overview counts nothing of its own: whether a network is ready comes from `netState` and the saved keys from `keyCount` (`server/ui/js/11-settings-accounts.js`), as on Accounts and General.
- **One filled button.** Today fills the button of the step that waits for you. The others are quiet.
- **Pictures before words.** What to film, Make and Review show frames of the videos themselves. Days, stories and weeks are drawn as small blocks. The explanation is behind the "?".
- **One place for a setting.** Everything about AI is under Settings › AI. Everything about Claude, the MCP server and the API is under Settings › Claude & API.
- **Simple mode** has the same steps and hides pages, never a step.

## Where it is

`server/ui/js/51-journey.js` and `server/ui/css/19-journey.css`. `test/journey.test.mjs` keeps the order, the names and the numbers. How things look is in [one-look.md](one-look.md).
