# One look for every page

Decided 2026-12-24. The owner:

> "the uiux looks really weird … a little not good enough for production release as open source package"

Each page had been improved alone. Together they had four tab styles, black title strips, grey 1997 windows and buttons in two colours.

Where things are, and what the pages are called, is in [journey.md](journey.md). The colours, the type and the movement are in [room.md](room.md), a day younger; where the two differ, room.md holds.

## Each job has one shape

| Job | Shape |
|:--|:--|
| Where you are | The gold cell in the bar, then the page's tabs: words, the open one underlined |
| A part of a page | One soft bar; the open part is a paper cell on it |
| A filter | Separate chips with their counts; the picked one is ink |
| A picked row | A soft wash with a line at its left side |
| A panel | Paper, a hairline, a plain heading |
| A button | A quiet frame; its kind is in the icon (`docs/button-kinds.md`) |
| A state in a table | A word with its colour |
| A message, a wait | A dark slip under the bar; one line and a thin bar |

Headings are words in the page's own typeface. Capitals and the typewriter face are for figures and the status bar. An explanation's "?" stands in the heading it explains, never on a line of its own.

## Kept on purpose

- **The setup wizard and About** keep their 1997 windows. The owner asked for that look (16 Nov 2026), and each is one moment, not a page people work in.
- Square corners (10 Nov 2026) stay in those two windows only, since [room.md](room.md).

## Where it is

`server/ui/css/17-one-look.css`; the last stylesheets are those of [room.md](room.md). A new page uses these shapes and adds no tab, panel or chip of its own.
