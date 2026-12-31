# scripts

Each file starts with what it does and how to run it.

| File | What it is for |
|:--|:--|
| `setup.mjs` (`npm run setup`) | From a fresh clone to a studio that starts: checks Node, Python, ffmpeg and disk, writes `.env` |
| `bootstrap/` | The one-click installers' steps on Windows, Mac and Linux, and the versions they install |
| `backup.mjs` (`npm run backup`) | Backups from a terminal: status, now, restore a zip (runs `py/studio/backup.py` with the studio's own Python) |
| `launch.mjs`, `autostart.mjs`, `app.mjs` (`npm run app`) | Start the studio in the background, at sign-in, or in its own window |
| `post-stills.mjs` | Draws photo posts; called by `py/studio/stills.py` |
| `film-web.mjs` | Photographs an app's website at phone size for an app video; called by `py/studio/product.py` |
| `holidays.py` (`npm run holidays`) | Refreshes the public-holiday table the planner reads |
| `geo-crop.mjs`, `geo-world.mjs` | Rebuild the map outlines in `public/geo` and `shared/geo` (the output is committed) |
| `brand-icons.mjs`, `docs-gifs.mjs` | Redraw the app icons and the docs' page GIFs |
| `build-packages.mjs`, `build-mcpb.mjs`, `release-zip.mjs` | Build the npm package, the Claude Desktop extension and the release zip |
| `store/` (`node scripts/store/build.mjs`) | The Microsoft Store package: its rules (`manifest.mjs`), whose app it is (`identity.json`), its start (`Launcher.cs`, `start.mjs`) and the build |
| `public-export.mjs` | Makes the public repository's files, without the owner's own workspace |
