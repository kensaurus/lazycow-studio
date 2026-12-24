# A button shows what kind of action it is

Decided 2026-12-07. The owner:

> "add proper color or graphics or animations to each button to differentiate for easier readability... every button
> is in same color and same style"

They approved the same change in yen-yen and asked for it here. That day the page had about 720 buttons. Every main one
was the same black block with a green arrow, and every other one the same grey frame.

## What changes

| Earlier rule | Now |
|:--|:--|
| Console grammar (`server/ui/css/02-retro.css`): one primary, an ink block with an arrow | Still one per view. Its fill is its kind's colour, and only a button that opens something has the arrow |
| One job per colour (same file, "Monokai accents") | Kept. The kinds use hues no state, video type or track had |
| Anti-slop V3: icons only where they carry information | The icon on an action button now says its kind. Tabs, segments and headings stay text |
| Anti-slop V1: no sparkle or wand | Kept. AI is a speech bubble |

## The kinds

A button carries `data-kind`. `.primary` is filled, a framed button is second, `.linkbtn` and `.linkish` are third.

| Kind | Means | Block, light / dark | Icon | On press |
|:--|:--|:--|:--|:--|
| `do` | saves or confirms | ink `#1d1e19` / `#ecebdf` | check | a stamp |
| `make` | the studio makes or renders | fireweed `#b51c79` / `#e85fb4` | clapper | the clapper claps |
| `send` | goes out: post, book, download, copy | lake `#0d6277` / `#2a96a3` | plane, calendar, copy | moves out |
| `ai` | an AI service answers | lupin `#b9a6fb` | speech bubble, eye | turns over |
| `bring` | comes in: footage, accounts, a fresh read | spring water `#55dfe6` | plus, link, refresh | drops in |
| `drop` | deletes, rejects, stops, disconnects | the app's red `#b3261e` / `#ff8070` | x, trash | shakes |
| `open` | only takes you somewhere | none | an arrow after the words | the arrow leans |
| `quiet` | the way out: Cancel, Close, Not now | none | none | none |

1. **The icon carries the kind** (24 Dec 2026, `docs/one-look.md`; until then a square block beside the words). A button
   that does something has a coloured icon. `open` and `quiet` have none, so the two groups differ with no colour at all.
   Only `make`, `send`, `do` and `drop` fill a main button with their colour; a main `bring` or `ai` button is ink.
2. **Dark goes out, bright comes in** (light theme). Labels stay ink, so every label reads the same.
3. **Beside the picture nothing large is coloured.** In the editor, Review and on a reel's card the main button is ink
   and only its icon has the hue, so it cannot change how the film looks.
4. **Tools and picks have no kind.** Player and timeline tools, tabs, filters, chips and rows stay neutral; a picked one
   is the ink cell with the yellow line.
5. **Motion:** one move of 160 to 200 ms per press, transforms only, off with the studio's motion switch.
6. **Touch:** at least 44 px on a touch screen. With a mouse the sizes are as before.

## Checked

`test/button-kinds.test.mjs` fails when an action button has no kind. It also measures, in both themes: words on a fill
(4.5:1), edges (3:1), every two kinds apart in OKLab (0.12, and 0.05 as protan and deutan eyes see them), and every kind
apart from each state and video type (0.085). Delete is the exception: it keeps the app's red.

## Rejected

- **The ranch colours** (sky, larch, meadow, ember, fire). Each already means a state, so an ember Render button would
  read as "being made".
- **Violet for making.** Long cuts and long videos are violet.
