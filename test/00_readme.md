# test

`npm test` runs the safe-zone and fact-guard checks (`story.test.mjs`) and the language check (`i18n.test.mjs`: every English label in the editor has a Japanese one, and every label the page asks for exists). Python tests live in `py/tests`. `mcp.test.mjs` drives the MCP server (`server/mcp.mjs`) against a fake studio on a random port: the handshake, the tool list, a read, the refusal to publish an unapproved reel, and the "studio not running" error.

| File | Checks |
|:--|:--|
| `bring-home.test.mjs` | An older install's first project: its reels, words, drafts and approved films move to the data folder once, and nothing else does |
| `store.test.mjs` | The Microsoft Store package: version number, manifest, what goes inside, and a start that keeps nothing in the program's folder |
| `story.test.mjs`, `guard.test.mjs` | Safe zones, text boxes and the fact guard |
| `looks.test.mjs`, `palette.test.mjs` | Cut styles and colours |
| `i18n.test.mjs` | Every English label has a Japanese one |
| `notify.test.mjs` | Alerts: sent once, signed, and without an address, a key, an e-mail or a path in them (a local receiver, nothing goes out) |
| `helper.test.mjs`, `chrome-bridge.test.mjs` | The Chrome helper and the Chrome link |
| `health.test.mjs` | The machine check and restart rules |
| `agent-connect.test.mjs` | Connecting an agent: the check says which step fails, the last calls hold no token or text, and a wrong method names the right one |
| `journey.test.mjs` | The five steps of the menu: their order, names and numbers (`docs/journey.md`) |
| `mcp.test.mjs`, `perf-mcp.test.mjs` | The MCP server's tools and the results tools |
| `product.test.mjs` | Product videos: one preset list (presets file, MCP enum, OpenAPI), each preset inside its store's spec, the `make_product_video` schema (`py/tests/test_product.py`: the kit check, safe download, timeline and file check) |
| `product-film.test.mjs` | The app film's routes on the real server, with a stand-in for its Python: settings saved before a render, a recorded line, earlier videos (`py/tests/test_film.py`, `test_product_film.py`: the director and the settings) |
| `film-web.test.mjs` | Which addresses a website being filmed may reach, and the app's name from its title; no browser, no network |
| `profiles.test.mjs` | Profile kits |
| `reels-count.test.mjs` | The Reels tab count leaves "…" when `/api/overview` fails, and shows the number once it arrives |
| `footage-load-fail.test.mjs` | Footage › Add footage and Posting show a hard read error, not a drop zone or a Please wait bar |
| `networks.test.mjs`, `plugins.test.mjs` | One source for every list of networks: the same lists as before, new ones off. A plugin's network is there only while its files are the ones a person looked at, and only a person turns one on (`py/tests/test_networks.py`, `test_plugins.py`, `test_connectors_own.py`, `test_plugin_peertube.py`) |
| `ui-dead.test.mjs` | Every label, style class and top-level name of the page is used (`npm run knip` does the same for files, exports and packages) |
| `py-runner.test.mjs` | Each way a Python call can end: answer, refusal, crash, cut off, too slow, Python missing |
| `ws-version.test.mjs` | The installed `ws` is 8.23.0 or newer |
| `few-words.test.mjs` | Long explanations sit behind the ?, not on the page: the number of long fixed paragraphs can only go down |

Run `npm test` (Node) and `cd py && PYTHONPATH=. <venv python> -m pytest -q` (Python). `npm run typecheck` has no errors.
