# The HTTP API, in five calls

The studio page, the MCP server and your own scripts all use the same local API. This page is the short way in. Every
route, field and answer is in [openapi.yaml](openapi.yaml). With the studio running, `http://127.0.0.1:4317/api` shows the
same five calls ready to copy, and every route with a search box.

**Before you start:** the studio must be running. It answers at `http://127.0.0.1:4317`, on this computer only. Build on
the `/api/v1/` paths: a change that would break your script gets a new number.

## From a folder to a reel

**1. Is it running?**

```
curl http://127.0.0.1:4317/api/v1/health
```

`ok: true`, and `queue` says what is rendering now.

**2. Add a folder of videos.** The files stay where they are. Leave this out if the studio already has your footage.

```
curl -X POST http://127.0.0.1:4317/api/v1/sources/add -H "Content-Type: application/json" -d '{"path":"/home/me/Videos","mode":"trusted"}'
```

**3. Which themes are there?** The keys of the answer are what you ask for. A new project has none until you pick a story
on the page.

```
curl http://127.0.0.1:4317/api/v1/themes
```

**4. Make one reel per theme.** Leave `themes` out for all of them. `"render": false` plans the reel without making it.

```
curl -X POST http://127.0.0.1:4317/api/v1/autopilot -H "Content-Type: application/json" -d '{"themes":["morning"]}'
```

`made` holds each new reel's `slug`. `failed` holds one line for each theme that made nothing, with the reason.

**5. Wait for it.** Ask every few seconds until `status` is `done` or `error`.

```
curl "http://127.0.0.1:4317/api/v1/job?slug=morning-1222"
```

`pct` is how far it is, and `label` says what it is doing. To be told instead of asking, listen to
`GET /api/v1/events` (Server-Sent Events, event `job`).

Then **a person** opens the studio, watches the reel and presses Approve. A script should not. After that,
`POST /api/v1/publish` with `{"slug", "network"}` posts it; before that, it answers 409.

## When something is wrong

Every error has the same shape:

```json
{ "error": "one plain sentence for a person", "code": "bad_input" }
```

Branch on `code`. The sentence may change.

| Answer | Code | Usual cause |
|:--|:--|:--|
| 400 | `bad_json`, `bad_input` | The body is not JSON, or a value is wrong. The sentence says which |
| 401 | `no_token` | A token is set (below) and the call did not carry it, or carried another one. The sentence says which |
| 403 | `forbidden` | The call came from another website or another computer |
| 404 | `not_found` | No such reel or no such route |
| 405 | `wrong_method` | The route is right, the method is not. The sentence and the `Allow` header name the right one |
| 409 | `conflict` | The reel is not approved yet |

**What did my script send?** Settings › Claude & API › **Last calls** lists the last 200 calls: time, program, address, answer
and code, never what was sent. The same list is `GET /api/v1/agent/calls` (`?errors=1` for the failed ones).

**From a terminal**, without writing a script: `npx lazycow api GET /api/health`. In Git Bash leave out the first slash
(`api/health`) or not, both work.

## A token, if you want one

Any program on your computer can call the API. To change that, set `STUDIO_API_TOKEN` in the studio's `.env`, restart the
studio, and send `Authorization: Bearer <token>`.

## From JavaScript

The npm package has a small client. It finds the port and the token by itself:

```js
import { createClient } from "lazycow";

const studio = createClient();
console.log(await studio.health());
const { made, failed } = await studio.post("/api/autopilot", { themes: ["morning"] });
```

Next: [the MCP tools](mcp.md) for AI agents, and the details for [AI tools](ai-api.md), [results](perf-api.md) and
[research](research-api.md).
