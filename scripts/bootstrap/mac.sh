#!/bin/bash
# Lazycow Studio Setup for macOS (what "Start Lazycow.command" runs the first time).
# Downloads one pinned copy of Node, uv (which brings Python) and, if you say yes, ffmpeg; checks each against the
# SHA-256 in versions.json; keeps them in ~/Library/Application Support/Lazycow. No admin password, nothing system-wide.
# Apple silicon (M1 or newer) and macOS 14 or newer: torch has no builds for Intel Macs any more.
# Tried on clean Macs (macOS 14, 15 and 26) before each release: .github/workflows/first-install.yml.
# --yes takes every suggestion and asks nothing (npx lazycow install --yes).
# --force (or LAZYCOW_FORCE=1) carries on when the step 1 check (doctor.sh) says BLOCKED.
set -u
YES=0; FORCE=0; [ "${LAZYCOW_FORCE:-}" = 1 ] && FORCE=1
while [ $# -gt 0 ]; do
  case "$1" in
    --yes|-y) YES=1 ;;
    --force) FORCE=1 ;;
    *) printf 'Unknown option: %s\n' "$1" >&2; exit 2 ;;
  esac
  shift
done
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
LC="$HOME/Library/Application Support/Lazycow"
LOG="$LC/setup.log"
STEPS=8
mkdir -p "$LC/download"
: > "$LOG"
V="$ROOT/scripts/bootstrap/versions.json"
# versions.json without jq: plutil reads JSON on every Mac.
val() { plutil -extract "$1" raw -o - "$V"; }

# English, or Japanese on a Mac set to Japanese (LAZYCOW_LANG=en or ja overrides): t "<English>" "<Japanese>".
JA=0; case "${LAZYCOW_LANG:-$(defaults read -g AppleLanguages 2>/dev/null | sed -n '2s/[^a-z]*\([a-z]*\).*/\1/p')}" in ja*) JA=1 ;; esac
t() { if [ "$JA" = 1 ]; then printf '%s' "$2"; else printf '%s' "$1"; fi; }
say() { printf '%b\n' "$1" | tee -a "$LOG"; }
step() { say ""; say "\033[33m[$1/$STEPS] $2\033[0m"; }
ok() { say "\033[32m      OK  $1\033[0m"; }
fail() {
  say ""; say "\033[31m  !!  $1\033[0m"
  [ -n "${2:-}" ] && say "\033[36m      $(t "What to do" "直し方"): $2\033[0m"
  say "      $(t "The whole story is in" "くわしい記録:") $LOG"
  [ "$YES" = 1 ] || [ ! -t 0 ] || read -r -p "$(t "Press Enter to close this window" "Enter を押すと閉じます") " _
  exit 1
}
ask() { local a; [ "$YES" = 1 ] && { printf '%s' "$2"; return; }; read -r -p "      $1 [$2] " a; printf '%s' "${a:-$2}"; }
# Why a step that downloads stopped: a full disk says so itself only deep in the log.
why() {
  local gb; gb=$(df -Pk "$1" 2>/dev/null | awk 'NR==2 {print int($4 / 1048576)}')
  if [ "${gb:-9}" -lt 2 ]; then t "The disk is nearly full ($gb GB left). Free at least 6 GB, then open Start Lazycow again." "ディスクの空きがほとんどありません（残り ${gb} GB）。6GB以上空けてから、Start Lazycow をもう一度開いてください。"
  else t "Check the internet connection, then open Start Lazycow again. It carries on where it stopped." "インターネット接続を確認して、Start Lazycow をもう一度開いてください。続きから始まります。"; fi
}
size() { if [ -f "$1" ]; then wc -c < "$1" | tr -d ' '; else echo 0; fi; }
# The download goes to a .part file named after its fingerprint, so a stopped one carries on where it was: after a dropped line
# here, or when the setup is opened again. Four tries in a row that bring nothing end it. The finished file is checked; a piece that
# turns out to belong to another copy, or that the server will not add to, is thrown away and the download starts again, once.
fetch() {  # url sha name
  local out="$LC/download/$3" part had now code err idle=0 again=0
  part="$out.$(printf '%.12s' "$2").part"
  if [ -f "$out" ] && [ "$(shasum -a 256 "$out" | cut -d' ' -f1)" = "$2" ]; then ok "$3 (already downloaded)"; return; fi
  while :; do
    had=$(size "$part")
    if [ "$had" -gt 0 ]; then say "      $(t "continuing $3 from $((had / 1000000)) MB ..." "$3 の続きを $((had / 1000000)) MB からダウンロードしています…")"; else say "      $(t "downloading $3 ..." "$3 をダウンロードしています…")"; fi
    code=$(curl -L --fail --connect-timeout 30 --speed-limit 1 --speed-time 60 -# -C - -w '%{http_code}' -o "$part" "$1"); err=$?
    if { [ "$err" = 0 ] || [ "$code" = 416 ]; } && [ -f "$part" ]; then  # 416: there is nothing more to send
      mv -f "$part" "$out"
      if [ "$(shasum -a 256 "$out" | cut -d' ' -f1)" = "$2" ]; then ok "$3 (fingerprint checked)"; return; fi
      if [ "$had" -gt 0 ] && [ "$again" = 0 ]; then rm -f "$out"; again=1; continue; fi
      rm -f "$out"; fail "$3 did not match its fingerprint (SHA-256), so it was deleted and not used." "Try again later; if it keeps happening, tell us on GitHub."
    fi
    if [ "$err" = 33 ] && [ "$again" = 0 ]; then rm -f "$part"; again=1; continue; fi  # this server only sends the whole file
    now=$(size "$part")
    if [ "$now" -gt "$had" ]; then idle=0; else idle=$((idle + 1)); fi
    [ "$idle" -lt 4 ] || fail "$(t "Could not download $3." "$3 をダウンロードできませんでした。")" "$(t "Check the internet connection, then open Start Lazycow again. It carries on where it stopped." "インターネットの接続を確認して、もう一度 Start Lazycow を開いてください。続きから始まります。")"
    sleep 2
  done
}

[ "$YES" = 1 ] || clear
say "\033[36m  +------------------------------------------------------------------+"
say "  |    L A Z Y C O W   S T U D I O          S E T U P                |"
say "  |    Your footage. Your Mac. You just say yes.                     |"
say "  +------------------------------------------------------------------+\033[0m"
say "   $(t "Did you read README.TXT first? Good. This takes 10 to 30 minutes (about 1.3 GB)." "10〜30分かかり、約1.3GBをダウンロードします。このウィンドウは閉じずにお待ちください。")"

step 1 "$(t "Looking at this Mac" "このMacを確認しています")"
# The check before anything is downloaded (doctor.sh, the same rules as `npx lazycow doctor`); skipped when
# npx lazycow install has already run it (LAZYCOW_CHECKED).
if [ -z "${LAZYCOW_CHECKED:-}" ]; then
  sh "$ROOT/scripts/bootstrap/doctor.sh" --dir "$HOME" 2>&1 | tee -a "$LOG" | sed 's/^/      /'
  [ "${PIPESTATUS[0]}" = 2 ] && [ "$FORCE" != 1 ] && fail "This Mac cannot run Lazycow Studio yet (BLOCKED, above). Nothing was downloaded." "Fix what it says, then open Start Lazycow again. To install anyway: bash scripts/bootstrap/mac.sh --force"
fi
[ "$(uname -m)" = "arm64" ] || fail "$(t "This Mac has an Intel processor." "このMacはIntelプロセッサです。")" "$(t "Lazycow Studio needs Apple silicon (M1 or newer) for its search model. Sorry!" "Lazycow Studio には Appleシリコン（M1以降）のMacが必要です。")"
major=$(sw_vers -productVersion | cut -d. -f1)
[ "$major" -ge 14 ] || fail "$(t "macOS $major is too old." "macOS $major は古すぎます。")" "$(t "Update to macOS 14 (Sonoma) or newer." "macOS 14（Sonoma）以降に更新してください。")"
ok "Apple silicon, macOS $(sw_vers -productVersion)"

step 2 "$(t "Choosing folders" "フォルダを決めます")"
DATA=$(grep -E '^STUDIO_DATA=' "$ROOT/.env" 2>/dev/null | cut -d= -f2-)
[ -n "$DATA" ] || DATA=$(ask "$(t "Data folder (what the studio makes)" "できたリールの保存先（そのままでよければ Enter）")" "$HOME/Lazycow Studio")
FOOTAGE=""
[ -f "$ROOT/.env" ] || FOOTAGE=$(ask "$(t "Footage folder (only read, never changed)" "写真と動画のフォルダ。読むだけで変更しません（そのままでよければ Enter）")" "$HOME/Movies")
mkdir -p "$DATA"; ok "data: $DATA"; [ -n "$FOOTAGE" ] && ok "footage: $FOOTAGE"

step 3 "Node $(val node.version)"
NODE="$LC/node"
if [ "$("$NODE/bin/node" --version 2>/dev/null)" != "v$(val node.version)" ]; then
  fetch "$(val node.darwin-arm64.url)" "$(val node.darwin-arm64.sha256)" "node.tar.gz"
  rm -rf "$NODE" "$LC/unpack"; mkdir -p "$LC/unpack"; tar -xzf "$LC/download/node.tar.gz" -C "$LC/unpack"
  mv "$LC/unpack/$(val node.darwin-arm64.dir)" "$NODE"; rm -rf "$LC/unpack"
fi
export PATH="$NODE/bin:$PATH"; ok "node $(node --version)"

step 4 "Python $(val python), installed by uv $(val uv.version)"
UV="$LC/uv/uv"
if ! "$UV" --version 2>/dev/null | grep -q "$(val uv.version)"; then
  fetch "$(val uv.darwin-arm64.url)" "$(val uv.darwin-arm64.sha256)" "uv.tar.gz"
  rm -rf "$LC/uv" "$LC/unpack"; mkdir -p "$LC/unpack"; tar -xzf "$LC/download/uv.tar.gz" -C "$LC/unpack"
  mv "$LC/unpack/$(val uv.darwin-arm64.dir)" "$LC/uv"; rm -rf "$LC/unpack"
fi
# A work or school network (and some antivirus) signs the traffic itself: trust what this computer trusts, not only the built-in list.
export UV_SYSTEM_CERTS=1 NODE_USE_SYSTEM_CA=1
export UV_PYTHON_INSTALL_DIR="$LC/python" UV_CACHE_DIR="$LC/uv-cache" UV_NO_MODIFY_PATH=1
PY="$DATA/venv/bin/python"
if [ ! -x "$PY" ]; then
  "$UV" python install "$(val python)" >>"$LOG" 2>&1
  "$UV" venv "$DATA/venv" --python "$(val python)" >>"$LOG" 2>&1 || fail "Could not make the Python environment." "See the log."
fi
say "      $(t "installing the studio's Python packages ..." "Pythonの部品を入れています（数分かかります）…")"
"$UV" pip sync --python "$PY" --require-hashes "$ROOT/py/requirements-mac.lock" >>"$LOG" 2>&1 || fail "The Python packages did not install." "$(why "$DATA")"
ok "python $("$PY" --version | cut -d' ' -f2), packages checked against their hashes"

step 5 "ffmpeg"
BIN="$DATA/bin"; mkdir -p "$BIN"
if [ -x "$BIN/ffmpeg" ] && [ -x "$BIN/ffprobe" ]; then ok "ffmpeg already in $BIN"
else
  say "      ffmpeg is free software under the GPL (this build includes x264), built by Martin Riedl."
  a=$(ask "$(t "Download ffmpeg $(val ffmpeg.version)? (Y/n)" "リールを作るのに必要な ffmpeg をダウンロードしますか？（Enter = はい、n = いいえ）")" "Y")
  if [[ "$a" =~ ^[Nn] ]]; then say "      Skipped. Put ffmpeg and ffprobe in $BIN before making reels."
  else
    for t in ffmpeg ffprobe; do
      fetch "$(val ffmpeg.darwin-arm64.$t.url)" "$(val ffmpeg.darwin-arm64.$t.sha256)" "$t.zip"
      unzip -o -q "$LC/download/$t.zip" -d "$BIN"; chmod +x "$BIN/$t"; xattr -d com.apple.quarantine "$BIN/$t" 2>/dev/null
    done
    printf 'ffmpeg %s. %s\n' "$(val ffmpeg.version)" "$(val ffmpeg.licence)" > "$BIN/ffmpeg-SOURCE.txt"
    ok "ffmpeg $(val ffmpeg.version) in $BIN"
  fi
fi

step 6 "$(t "The studio's packages (npm)" "スタジオの部品（npm）")"
cd "$ROOT" || exit 1
npm ci --omit=dev --no-audit --no-fund --loglevel=error >>"$LOG" 2>&1 || fail "npm could not install the studio's packages." "$(why "$ROOT")"
ok "packages installed"

step 7 "$(t "Settings and the picture-quality model" "設定の用意")"
args=(scripts/setup.mjs --data "$DATA" --music-later); [ -n "$FOOTAGE" ] && args+=(--footage "$FOOTAGE")
STUDIO_PY="$PY" STUDIO_TOOLS="$BIN" node "${args[@]}" 2>&1 | tee -a "$LOG" | sed 's/^/      /'

step 8 "$(t "A shortcut" "ショートカット")"
if ln -sf "$ROOT/Start Lazycow.command" "$HOME/Desktop/Lazycow Studio" 2>>"$LOG"; then ok "$(t "Lazycow Studio on your Desktop" "デスクトップに Lazycow Studio を置きました")"
else say "      $(t "No shortcut: this Mac does not let Terminal write to the Desktop. Next time, open Start Lazycow in this folder: $ROOT" "ショートカットは作れませんでした（ターミナルがデスクトップに書き込めません）。次からは、このフォルダーの Start Lazycow を開いてください: $ROOT")"; fi
VERSION=$(sed -n 's/^  "version": "\([^"]*\)".*/\1/p' "$ROOT/package.json" | head -n 1)
printf '{"root":"%s","version":"%s","data":"%s","node":"%s","uv":"%s"}\n' "$ROOT" "$VERSION" "$DATA" "$(val node.version)" "$(val uv.version)" > "$LC/installed.json"

say ""
say "\033[32m  SETUP COMPLETE. No serial number. No CD key. No crack. It is free. Really.\033[0m"
say "   $(t "Opening the studio... Lazy Kenji will show you around." "セットアップが終わりました。次からは、デスクトップの Lazycow Studio を開いてください。スタジオを開いています…")"
node "$ROOT/scripts/app.mjs"
