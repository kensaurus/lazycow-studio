#!/bin/bash
# Lazycow Studio: double-click me. The first time macOS stops me, because I was downloaded: close its message, then within an hour
# open System Settings > Privacy & Security, scroll down, and press Open Anyway.
# The first time I install everything (scripts/bootstrap/mac.sh); after that I just open the studio.
ME="$0"; [ -L "$ME" ] && ME="$(readlink "$ME")"   # the Desktop has a link to this file
cd "$(dirname "$ME")" || exit 1
LC="$HOME/Library/Application Support/Lazycow"; NODE="$LC/node/bin/node"
# installed.json is the last thing the setup writes: without it, a setup that was stopped carries on.
if [ -x "$NODE" ] && [ -f .env ] && [ -f "$LC/installed.json" ]; then exec "$NODE" scripts/app.mjs; fi
exec bash scripts/bootstrap/mac.sh
