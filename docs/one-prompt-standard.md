# One prompt setup: the pattern

**A blank page, a short chat, one press, one undo.** The app starts empty. With each answer a real piece of it appears. At the end the
person checks every change and presses once, and the app opens. Every kensaurus app follows the same rules, so an
agent that can set up one can set up the next.

## The rules

1. **Any agent.** Two MCP tools, and the same two calls over HTTP. No agent is required, and none is favoured.
2. **Read first.** `setup_options` lists everything an agent may set: its name, its limits, its value now and what it does. What is not
   in the list cannot be set.
3. **Ask little, and help with the answer.** A handful of short questions, one at a time, with answers to press. Mark the best guess as
   *Suggested* and say why in a few words. Say why you ask. Every question can be skipped, or left to the app: *Choose for me*, *Skip this*,
   and after the first answer *Fill in the rest for me*. Give an example where only the person can know. Only ask where a wrong guess would cost the person
   something. Fill all you can from each answer. Always offer a way past the chat: to skip it, and the plain settings page.
4. **Propose, never change.** `propose_setup` checks every value by the same rules as the settings page. One bad value refuses the
   whole plan and names the field. Nothing changes yet.
5. **One press, by a person.** The app shows each change as *before → after* with the reason. Any row can be left out. Agents have no
   tool that presses.
6. **Some things stay with the person.** Signing in, keys and passwords, spending, approving, posting, deleting, and who may see or
   enter. The list says so and gives the page for each.
7. **One undo.** Every value goes back to what it was. What the person changed afterwards is left alone.
8. **Never a blank page.** Draw the whole result as an outline first, with a place and a name for each thing. An answer fills its own place,
   in its own way: the hands of a clock turn, a poster unrolls. A press on a place asks about it. A piece looks like what it will be (a sign, a clock, a poster) and appears the moment it is known. Never
   add a wait for show. What is so already is shown as well, marked as no change.
9. **No agent, no dead end.** Without one, the app asks its own fixed questions and fills the same page.
10. **Say who is asking.** Who answers, where the answers go, and that nothing changes until the press, in sight the whole time.
11. **Nothing gets lost.** A reload comes back to the chat. The start page shows the plan that waits. A plan that was thrown away can be
    brought back. An unclear answer is asked again in an easier way, and the chat never says *ready* while nothing is set.
12. **Tell the truth.** Each row ends as *set*, *not set* with the reason, or *left out*. A plan that half worked says so.

## The two calls

```
setup_options {}
→ { settings: [{ id, group, what, type, now, min?, max?, choices?, adds?, fixed? }],
    yours:    [{ id, what, page }],
    waiting:  the plan that waits for the person, or null,
    last:     the last plan that was set, row by row, or null,
    page:     where the person sees the plan }

propose_setup { wish, changes: [{ set, to, why }], summary?, questions?: [{ ask, why?, choices?, best?, because?, hint?, sets? }], left?: [{ id, why }],
                add?, say?, take_out?, ready? }
→ { plan: { id, rows: [{ set, what, was, to, why }] }, page }
```

With `add: true` the changes join the plan that waits, so it grows answer by answer.

Applying and undoing are calls of the app's own page: `apply { id, only }`, `undo { id }`, `drop { id }`. `only` names the rows the person
saw by their keys: a chat may have changed the plan while they looked, and then the press is refused.

## Who pressed

On a program for one person's own computer, refusing the header of MCP clients stops a mistake. It is not a lock.

**An app on a server needs a real one:** the press only from a signed-in person's browser session, never with an API or MCP key; a
one-time value tied to that session, the plan and its rows; same-site checking; and a record of who pressed. Where a wrong press costs
money or privacy, ask for a passkey or leave the setting out of the list.

## The chat's speed

One program stays open for the whole chat, gets no tools, and writes one JSON object a line: `say`, then each `set`, then `ask` or `done`.
Each finished line is checked and shown at once. A refused line goes back to it once. In Lazycow the first piece shows after 2 to 3
seconds and the next ones a tenth to a third of a second apart; an agent that calls tools for each step needed about 20 seconds.

## The prompt a person copies

> Set up **{app}** for me. Read `setup_options`, then ask me short questions, one at a time, at most four. After each answer
> send what you learned with `propose_setup` and `add: true`: I watch it grow in the app. Do not change anything yourself: I press the button
> there. Here is what I want: …

## Done means

A new app has one prompt setup when tests show all of these:

- [ ] a proposal changes nothing until the press
- [ ] a value outside its limits, an unknown setting, or something that looks like a key refuses the whole plan
- [ ] no MCP tool applies, and the app refuses an agent that tries
- [ ] a row left out stays as it was
- [ ] a setting changed since the plan was made is skipped, and the row says so
- [ ] one row that fails does not stop or hide the others
- [ ] a second value for a setting takes the place of the first
- [ ] a press on a plan that has changed since is refused
- [ ] the chat works without an agent
- [ ] "choose for me", "skip" and "fill in the rest" work with and without an agent
- [ ] an unclear answer never ends the chat with nothing set
- [ ] one sentence that answers several questions is not asked about them again
- [ ] pointing at an answer shows it in its place before anything is pressed
- [ ] "my password is …" is refused, also without an agent
- [ ] a reload in the middle comes back to the same question
- [ ] with motion switched off everything still appears
- [ ] undo restores every row that was set, except what the person changed since
- [ ] the list has no sign-in, key, price, approval, post or deletion in it
- [ ] a server app checks that the person who presses may change that account, and that the plan belongs to it

## Where it is

| App | State |
|:--|:--|
| Lazycow Studio | Built: [one-prompt-setup.md](one-prompt-setup.md) |

In Lazycow the list of settings, the plan, the press and the undo are `server/setup.mjs`, the chat is `server/setup-chat.mjs`, and the page is
`server/ui/js/67-canvas.js` with its drawings in `67-canvas-scenes.js`. The tests are `test/one-prompt.test.mjs` and `test/setup-chat.test.mjs`. Copy the tests first: they are the pattern.
