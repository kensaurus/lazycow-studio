# The room: how the studio looks and moves

Decided 2026-12-25. The owner:

> "honestly speaking they are not really wow … vibrant color and contrast and immersion is what separates lazycow from usual admin console"

> "for example on hover effect, on click event effect, popup, modals, tips, tooltip, search - everything should be more animated … the uiux need to stop being dead"

The day before, [one-look.md](one-look.md) had given every job one shape. The shapes stay. This page is about colour, type and movement.

## Each step is a room

One full colour, edge to edge. The menu step you are in is a tab of that room, so the colour runs up into the bar. Inside, white sheets hold what is read, and a video is always the brightest thing.

| Step | Colour | Name |
|:--|:--|:--|
| Today | `#ffd23f` | `--sun` |
| 1 Footage | `#6fdc8c` | `--grass` |
| 2 Make | `#ff9eb8` | `--nose` |
| 3 Review | `#111` | `--night`: a dark room, like a cinema |
| 4 Post | `#7cc4ff` | `--sky2` |
| 5 Learn | `#c0a8ff` | `--iris` |
| Settings | `#f1dfb4` | `--oat` |

In the dark theme the head of the page keeps the full colour, and the room behind it is the same colour with the light off.

- **Type:** Dela Gothic One for what is said (page names, questions, figures), DM Sans for what is read. Both ship with the studio. The typewriter face is only for code.
- **Words never stand in grey on a colour.** They stand on a sheet, or they are ink.
- **Today is a poster:** one sentence, the one key it asks for, and your next videos beside it, as tall as the window lets them be. The five steps stand whole below, in the same window when it is 900 px high; a lower window scrolls a little, so the videos stay large. A studio with no video yet has the cow there.
- **No words on the bare floor.** What a page says stands on a sheet, on a pill or in a bar, never loose on the colour, and never under 12 px. Headings with the line under them, captions of pictures and small labels may stand on it, in ink.
- **One bar at the foot:** what the studio does now, what the page is for, and the next page. It was two bars and a cow until 27 December 2026.

## The videos fill the room

> "thanks for the design enhancement but the uiux is not immersive anymore?" (25 Dec 2026, about Post › List)

It was a list: white cards, pictures the size of stamps, half the window empty. A page about videos is made of videos.

- **The wall** (Post › List and Sent): covers at full height, cut to the window, one tile for a video at one time however many networks it goes to. The days stand between them like the leaves of a calendar. Point at a cover and it plays; a network's mark opens the post there.
- **The stage** (`stageHtml`, a page that has nothing to list, or starts something): one sentence in front of your own videos, and the one key it asks for. A studio without videos has the cow there. Never a small white box in the middle of a colour.
- **A choice is as large as what it does:** Assistant and Research are posters in the colours of the steps.
- **The floor:** every room has the cow's patches on it, a little darker than the room, so the space under a short page belongs to it.

The looks are `24-showing.css`, the words and the cutting into pages `55-showing.js`.

## A colour means one thing

> "can you make the uiux more visual and color coded" (1 Jan 2027, about Learn, Post › List, Review, Videos and Footage)

They were tables, sentences and bars that all had one colour. Now a number stands on the video it belongs to, and two things have a colour of their own on every page: the network, and where a video is. The colour never says it alone: a logo, a sign or a word stands with it.

| What | Where its colour comes from | Where you see it |
|:--|:--|:--|
| The network | its own brand (`netColor`, in a chart `vzCol`: black brands turn light in the dark theme) | the week on Overview, the strip under a poster in Post › List, the strip on a cover in Post › Week, the squares in Where each video is, the head of a post's panel, the tiles in Where views come from |
| Where a video is | `--st-*`: grey not made, red being made, yellow waits for you, green approved, blue booked, violet out | the band under a poster on Videos, and the tab above it |

- **The kind of video is a sign on ink, with no colour.** It had eight, and five of them could not be told from a state on the same poster (measured 1 Jan 2027).
- **A chart adds up to the number above it.** Same posts, same days, same readings. When two weeks are compared, the earlier one stands as it stood at this point.
- **Nought is 0, not known is –, and a network that never says is named so.**
- **Good is green, a problem is red, and waiting is yellow**, in Review's marks and in Footage too.

> "what about these pages then?" (the same evening, about Add footage, Library, By day, By subject, Repeats, Assistant, Headlines and Better versions)

Those eight follow it too (`82-pictured.js`, `52-pictured.css`). What they add:

- **How much a clip was used has one code everywhere:** green never used (`u-unused`), grey used (`u-used`), red used a lot (`u-over`). An album, a day, a group on the map and a single clip all carry it, as a bar, a ring or an edge.
- **Booked is striped, out is solid**, in the network's colour or in the colour of the verdict.
- **A bar and its colour come from the same number.** Repeats drew one and judged by another.
- **The page is as tall as the window** (`--fill`): lists scroll inside, and nothing ends half-way down. Look at 1280×1208 too, not only at a laptop's height.
- **Before a page is called done, walk every tab of its step.** The first round left these eight out.
- **A bar starts at nought and has one scale.** The number stands beside it in ink, not in the colour.
- **Every picture has its table.** *Pictures | Table* on Learn is one choice for all its pages.
- **While a picture is on its way**, its place shows a blurred cover or a turning ring, never an empty box.

The looks are `51-visual.css`, the drawing `81-visual.js`.

The rest of the console followed the same evening (`85-rounds.js`, `55-rounds.css`, the settings in `83-dials.js`). What they add:

- **Not read yet is not "none".** `postsLogIn`, `postsLoaded`, `yt.unread` say whether an answer is there. Until then a page shows that it is reading, never a 0, "Nothing booked" or "Set up".
- **Money is an area** (`rdCost`): a column for each step, a block for each job. Its colour is the step's colour.
- **A page that only shows the library's pictures asks for them once** (`rdLib`), and draws without them until they come.
- **What YouTube does not show yet has our own cover** (`rdYtPic`): a video that is not public has a grey square there.

The Make pages (New script, Long videos, Being made, Words, Photo posts, the script page) follow it with `84-samples.js` and `54-samples.css`:

- **A form stands beside what it makes.** The preview fills in with the words as they are typed; a line that is still empty shows an example, and says that it is one.
- **A format is shown, not named:** a small 9:16 scene, drawn from the same recipe that writes the script.
- **A scene shows its own picture**, taken from the finished video.

**Lists, steps and windows are drawn too** (`js/86-*.js`, `css/56-drawn.css`, prefix `hx-`). A job is a card with its video's picture, quiet checks fold into one card, and the details open in one window (`hxOpen`). A step at Google, Facebook or X is a small drawing of the page it happens on (`hxWay`), its whole sentence behind "?". A picture that is missing shimmers while it is read and is striped once it is really gone (`hxPic`). A button that is a picture needs `hx-b`, or the flat key style wins.

Words, Make, Footage, the reel editor and the explainer script are in `87-words.js`, `87-make.js`, `87-footage.js`, `87-cut.js`, `87-script.js` and `87-windows.js`, each with its `57-` style file; their classes and labels start with `mw-`. A headline or a theme is the cover that carries it, a shot to film is a viewfinder, a choice of layout is four small screens, and a window shows the result beside the form.

## The cow is the studio

Asleep in the corner: nothing to do. Chewing: something is being made. Grey: the studio is off. It looks over the edge of the search box and of every question, it chews while a page loads, and what the studio says comes out of its corner in a speech bubble.

## It answers

Motion answers a hand. Nothing moves by itself except the cow and a job at work.

| You | It |
|:--|:--|
| change step | the next room's colour floods in from the step you pressed |
| change tab | the black tab slides to its new place |
| point at a key | it lifts, and its icon does what the key does: the arrow goes, the refresh turns, the bin tips |
| press anything | a cow's patch in the colour of the button's kind; the big keys throw a few more |
| press Approve | the video flies to Post, and Post catches it |
| point at a tile or a card | it leans to the pointer |
| open a window, a menu, a tip | it springs up from where it was asked for, and leaves faster than it came |
| leave Today open | after half a minute the cow lies still, so the page costs nothing; point at it and it breathes again |
| open a room | its sheets are dealt once and its figures count up once, never at a repaint |

**Questions are the studio's own.** `askYes(text)` and `askText(text)` (`54-alive.js`) replace the browser's `confirm()` and `prompt()`. The yes key carries the words and the colour of the key that was pressed, so *Remove* is answered with *Remove*; `opt.yes` and `opt.kind` say it for a key without words. Esc, a click outside, *Cancel*, or going to another page is no. `askDrop(text, yes)` is for what would be removed or stopped: a red key, and *Cancel* has the focus. While a question is open the page behind stands still: no shortcut works, there is one question at a time, and a key held down answers nothing.

**Still, when asked.** With Settings › General › Motion on Reduced, or the system asking for less motion, all of it stops and every page shows its last frame. Rules in `22-alive.css` that move something stand under `html:not(.mo-calm)`; the script asks `moCalm()`.

## For everyone

A page is finished when it works without a mouse, with a screen reader and with weak eyes, in both themes.

| Rule | Where it is |
|:--|:--|
| Words are 4.5:1 on what is behind them; 3:1 from 24 px, or 18.7 px bold | the tokens in `21-room.css` |
| **One ring for the keyboard**, a light line and a dark one, so one of them is seen on every colour | `--focus` in `02-retro.css`, one rule in `31-dense.css` |
| In a high contrast theme of Windows the ring is a line: shadows are not painted there | `:focus-visible` in `02-retro.css` |
| Each page has one name (`h1`) and one main part | `crumbs()` in `02-nav-tools.js`, `#home` |
| A control has a name in words, also when it shows only a sign | the page's own script |
| What stands still still says it: a rule that fades something in must not start from nothing under `html.mo-calm` | next to the rule that moves |

A component writes no ring of its own, unless its edge is cut off (`clip-path`, a picture to the edge); then it is an `outline` that lies inside.
`test/access.test.mjs` opens the main pages in a browser, light and dark, and fails with the line of what fell back.

## The cow knows the way

The owner, 26 December 2026: "think of lazycow studio like a retro cow game, and use it like an end user who has never used it before."

- **A guide on every page.** It speaks in the bar at the foot: on the first visit what the page is for, later what the project's own numbers ask for ("3 finished videos have no day yet"), or a tip. **Another tip** turns to the next one.
- **Always a way on.** Beside the words are a related page with its number, and **Next**: what waits for you if that is somewhere else, else the next page on the way. It never sends you to a Review with nothing in it, and says nothing about a next page while a studio is empty: there the box is the one thing to press.
- **The way** (`#/guide`) is the map: five lands in the colours of the five steps, with the cow at the step you are on. A stop says its goal, three things to do, and tips for that step. A new project sees the map on Today, beside the box for its videos.
- **Advice has a source.** A tip about a network says only what that network says on its own page, with a link and the day it was read (`shared/guide.json`). A tip without one is marked as Lazycow's own. No tip promises views.
- **It can go.** The x hides the tips until you press **Tips**, and the choice is kept. The words are there at once for a screen reader; letter by letter is only how they look, and not with animations off.
- **Pixels are hers.** The cow, the pixel letters and the stepped corners are for the map, the pasture and the small scenes of an empty page. On a page with work on it she was one thing too many (27 December 2026). The rest of the studio keeps its own type.

The same words go to an assistant: `GET /api/guide`, and the MCP tool `studio_guide`.

## Where things are

- **A number on every tab.** A tab that holds something says how much; one that holds nothing shows a bare 0; yellow means it waits for you. Not known shows nothing, never 0.
- **The menu shows what is behind it.** Point at a step, or press the down arrow on it, to see its pages with their numbers and newest pictures.
- **An empty page is a first lesson.** It says in one line what the page is for, shows it as a drawing, and has the one thing to do. Words can be used right there: type a line and see it on a video. The drawing uses the project's own covers when there are enough.

The numbers are `GET /api/contents` (`server/contents.mjs`), one rule each, tested against what the page shows.

## The pasture

Weekly goals, a filming day and a place that grows: [pasture.md](pasture.md). It uses the pixels of the guide.

## Kept on purpose

- **About** keeps its 1997 window and its square corners.
- Everything else has one corner of 3 px (`--r`). A key is a flat fill without a line round it, and keys that belong together touch (`31-dense.css`, 27 December 2026).
- **More tools** and **All projects** are fields of colour from the head to the foot, never white boxes on the floor: a step's field has its number as large as a sign, a project's has the colour the person gave it. That colour keeps its hue and gets our lightness (`oklch(from …)`), so words on it are readable whatever was picked.

## Where it is

`server/ui/css/21-room.css` and `server/ui/js/53-room.js`: the rooms, Today, the cow. `server/ui/css/30-one-room.css`: one menu, one row of tabs, one bar, Today's poster. `server/ui/css/22-alive.css` and `server/ui/js/54-alive.js`: what answers. `server/ui/css/31-dense.css`: flat keys and the keyboard's ring; its layer is named first in `00-base.css`, so its `!important` wins over every other file. `server/ui/css/28-guide.css`, `server/ui/js/58-guide.js`, `server/guide.mjs` and `shared/guide.json`: the guide and the map. `server/ui/css/27-places.css`, `server/ui/js/57-places.js` and `server/contents.mjs`: the numbers, the menu and the empty pages. `test/room.test.mjs` and `test/access.test.mjs` hold the rules above that a test can hold.

## The cutting room

The reel editor (`css/23-cutting-room.css`). The picture and the timeline sit on black in both themes, so the only colours there are the footage's and
the tracks'. The library and the properties are sheets beside it, in the theme you picked.

| Track | Colour |
|---|---|
| Text | yellow; the headline and the end card white |
| V2, pictures on top | orange |
| Video | the pictures themselves; the sign is pink |
| Music | green |
| Effects | blue |
| Mix | violet |

The clip that is playing wears a pink ring, the chosen one a yellow ring. One big key plays, one yellow key saves and renders. A clip you move lands in its new place.
