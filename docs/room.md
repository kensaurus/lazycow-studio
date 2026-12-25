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
- **Today is a poster:** one sentence, the one key it asks for, the next video on a phone, and the cow with your videos for patches.

## The videos fill the room

> "thanks for the design enhancement but the uiux is not immersive anymore?" (25 Dec 2026, about Post › List)

It was a list: white cards, pictures the size of stamps, half the window empty. A page about videos is made of videos.

- **The wall** (Post › List and Sent): covers at full height, cut to the window, one tile for a video at one time however many networks it goes to. The days stand between them like the leaves of a calendar. Point at a cover and it plays; a network's mark opens the post there.
- **The stage** (`stageHtml`, a page that has nothing to list, or starts something): one sentence in front of your own videos, and the one key it asks for. A studio without videos has the cow there. Never a small white box in the middle of a colour.
- **A choice is as large as what it does:** Assistant and Research are posters in the colours of the steps.
- **The floor:** every room has the cow's patches on it, a little darker than the room, so the space under a short page belongs to it.

The looks are `24-showing.css`, the words and the cutting into pages `55-showing.js`.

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

## Kept on purpose

- **The setup wizard and About** keep their 1997 windows and their square corners.
- The rule of square corners everywhere (10 Nov 2026) ends here for the rest.

## Where it is

`server/ui/css/21-room.css` and `server/ui/js/53-room.js`: the rooms, Today, the cow. `server/ui/css/22-alive.css` and `server/ui/js/54-alive.js`: what answers. `test/room.test.mjs` holds the rules above that a test can hold.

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
