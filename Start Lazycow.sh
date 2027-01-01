#!/bin/bash
# Lazycow Studio for Linux: right-click me > Run as a Program (GNOME), or double-click me (KDE). In a terminal: bash "Start Lazycow.sh"
# The first time I install everything (scripts/bootstrap/linux.sh), in a terminal window so that you see it work. After that I just
# open the studio; it is in your applications menu then, too.
ME="$(readlink -f "$0")"; cd "$(dirname "$ME")" || exit 1
LC="${XDG_DATA_HOME:-$HOME/.local/share}/Lazycow"; NODE="$LC/node/bin/node"
# installed.json is the last thing the setup writes: without it, a setup that was stopped carries on.
if [ "${1:-}" != --setup ] && [ -x "$NODE" ] && [ -f .env ] && [ -f "$LC/installed.json" ]; then exec "$NODE" scripts/app.mjs; fi
if [ ! -t 1 ] && [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
  for t in "gnome-terminal --" "ptyxis --" "kgx --" "konsole -e" "xfce4-terminal -x" "x-terminal-emulator -e" "xterm -e"; do
    # shellcheck disable=SC2086  # the words of $t are a program and its switch
    command -v "${t%% *}" >/dev/null 2>&1 && exec $t bash "$PWD/scripts/bootstrap/linux.sh"
  done
fi
exec bash scripts/bootstrap/linux.sh
