# The pasture

**Today › The pasture** (`#/pasture`) turns the work into a small game: three goals a week, a place that grows, a day to film next, and things for the
cow to wear. Switch it off on the page or in **Settings › General**.

![The pasture: flowers for clips, a barn and a windmill for videos, letters in the sky for posts, and three goals for the week](img/pages/pasture.gif)

## What grows

| In the pasture | What it is |
|---|---|
| A flower | a clip in Footage |
| The shed, the barn, the silo, the windmill | 1, 10, 50 and 250 videos |
| A letter in the air | a post that went out |
| A tree | a week with something filmed, made or posted |
| Something to wear, a friend | a number of clips, videos, posts or weeks; the box says how many |

With large numbers the picture stops adding one flower for each clip, so that you can still see the grass. The signs at the top have the exact numbers.

## The rules, and why

The studies were read on 26 December 2026 as abstracts and summaries, not as full papers. They were mostly about other habits (sport, language lessons,
shopping), so they are reasons for a design and no proof that it works for videos.

| Rule | Why |
|---|---|
| Weeks, not days. Nothing breaks and nothing is lost | People who see a broken streak are less likely to go on ([Silverman and Barasch, 2023](https://www.insead.edu/faculty-research/publications/journal-articles/or-track-how-broken-streaks-affect-consumer)) |
| Coming back after a quiet time gets a warm word | In a study with 61,000 members of a gym, a small reward for coming back after a missed visit did best ([Milkman and others, 2021](https://ideas.repec.org/a/nat/nature/v600y2021i7889d10.1038_s41586-021-04128-4.html)) |
| What you made before counts | People finish more often when they have already begun ([Nunes and Drèze, 2006](https://ideas.repec.org/a/oup/jconrs/v32y2006i4p504-512.html)) |
| You choose a day, a time and what to film | Plans that say when and where helped in 94 studies ([Gollwitzer and Sheeran, in a review by the US National Cancer Institute](https://cancercontrol.cancer.gov/brp/research/constructs/implementation-intentions)) |
| A new week starts from nothing done | A new week makes it easier to begin ([Dai, Milkman and Riis, 2014](https://econpapers.repec.org/RePEc:inm:ormnsc:v:60:y:2014:i:10:p:2563-2582)) |
| A story and a place, not points | Game fiction helped behaviour more than plain points ([Sailer and Homner, 2020](https://link.springer.com/article/10.1007/s10648-019-09498-w)) |
| No prizes with a value, and it can be switched off | Rewards can take away the joy in the thing itself ([Deci, Koestner and Ryan, 1999](https://pubmed.ncbi.nlm.nih.gov/10589297/)) |
| **Approve never counts** | A yes that earns something is not a judgement any more. This one is the studio's own rule |
| No ranking and no promise of views | The studio cannot know them. This one is the studio's own rule, too |

## The goals

They start at 3 clips, 1 video and 1 post. When you have worked in more than one week, each goal follows your own pace: the middle of your last eight
active weeks, at most 10 clips, 3 videos and 5 posts. After two weeks without any, it is small again. A size you set yourself stays until you change it.
A post counts in the week it goes out, also when it is still booked.

## Where it is

`server/game.mjs` counts, `shared/game.json` has the words and what the cow can wear, `server/ui/js/60-pasture.js` and `server/ui/css/29-pasture.css`
are the page. Your choices are in `game.json` in the studio's data folder. An assistant uses the MCP tool `weekly_goals`; a script uses `/api/game`
([docs/openapi.yaml](openapi.yaml)).
