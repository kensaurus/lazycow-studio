# examples

Placeholder content, so a new studio has something to try. Nothing here is a real business.

| Folder | What is in it |
|:--|:--|
| `cafe-kumo/` | A made-up cafe: its brand (name, link, hashtags, copy rules), two themes, a word bank and a profile. Copy the four files into your data folder (default `./data`) before the first `npm run review`, and the studio opens as Cafe Kumo. Delete them, or change them in **Settings › General & AI › This project**, when you start your own. |
| `sample-cafe/` | The cafe behind **Try it with a sample cafe** on Today: ten public-domain photos ([where they come from](sample-cafe/photos/SOURCES.md)), one theme and no networks. The studio turns the photos into slow-moving clips when it makes the project (`server/sample.mjs`). |
| `plugins/peertube/` | An example [plugin](../docs/plugins.md): uploads each video to a channel on a PeerTube server. Copy the folder into your plugins folder to use it, or to start your own. |

The files in `cafe-kumo/` were written by the studio itself (`studio.brand.save_brand`, `studio.assemble.save_theme`, `studio.wording.save_line`), so they have exactly the shape the studio reads.
