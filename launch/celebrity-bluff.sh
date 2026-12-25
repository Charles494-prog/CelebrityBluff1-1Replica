#!/usr/bin/env bash
set -u
here="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
port=4180
address="http://127.0.0.1:$port/show.html"
state="${XDG_RUNTIME_DIR:-/tmp}/celebrity-bluff-$(id -u)"
log="$state/log.txt"
pid_file="$state/pid"
mkdir -p "$state" && chmod 700 "$state"

tell() {
  echo "$1"
  if command -v notify-send >/dev/null; then notify-send -a "Celebrity Bluff" "Celebrity Bluff" "$1" || true; fi
}

fail() {
  echo "$1" >&2
  if [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ] && command -v zenity >/dev/null; then zenity --error --no-markup --title="Celebrity Bluff" --text="$1" || true; fi
  exit 1
}

is_ours() {
  [ -n "${1:-}" ] && [ -r "/proc/$1/cmdline" ] && tr '\0' '\n' < "/proc/$1/cmdline" | grep -qxF "$here/server/show.js"
}

running_pid() {
  local pid
  pid="$(cat "$pid_file" 2>/dev/null || true)"
  if is_ours "$pid"; then echo "$pid"; fi
}

find_node() {
  local one
  for one in "$here/node/bin/node" "$(command -v node || true)" "$HOME"/.nvm/versions/node/*/bin/node /usr/local/bin/node /usr/bin/node; do
    if [ -x "$one" ] && "$one" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' 2>/dev/null; then echo "$one"; return; fi
  done
}

open_page() {
  if [ -z "${CELEBRITY_BLUFF_NO_BROWSER:-}" ]; then xdg-open "$address" >/dev/null 2>&1 || tell "Open this address in a browser: $address"; fi
}

need_node() {
  node="$(find_node)"
  if [ -z "$node" ]; then
    tell "Installing Node.js for the game. This takes a minute and happens only once."
    bash "$here/launch/get-node.sh" || true
    node="$(find_node)"
  fi
  [ -n "$node" ] || fail "Node.js could not be installed. Connect this computer to the internet and try again, or install it from https://nodejs.org."
  "$node" "$here/server/update.js" || true
}

start() {
  if [ -n "$(running_pid)" ]; then open_page; return; fi
  [ -f "$here/dist/show.html" ] || fail "The game files are missing (dist/show.html). Download the game again."
  local node pid
  need_node
  nohup "$node" "$here/server/show.js" --port "$port" --no-open > "$log" 2>&1 < /dev/null &
  pid=$!
  echo "$pid" > "$pid_file"
  for _ in $(seq 50); do
    if grep -q "is ready" "$log"; then open_page; tell "The show is running. To stop it: right-click the Celebrity Bluff icon and choose Stop the show."; return; fi
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.1
  done
  rm -f "$pid_file"
  fail "The show could not start. $(tail -n 4 "$log")"
}

stop() {
  local pid
  pid="$(running_pid)"
  if [ -z "$pid" ]; then tell "The show is not running."; return; fi
  kill "$pid"
  rm -f "$pid_file"
  tell "The show is stopped."
}

install() {
  local node
  need_node
  local apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$apps"
  cat > "$apps/celebrity-bluff.desktop" <<END
[Desktop Entry]
Type=Application
Name=Celebrity Bluff
Comment=Start the game show
Exec="$here/launch/celebrity-bluff.sh" start
Icon=$here/launch/icon.png
Terminal=false
Categories=Game;
Actions=stop;

[Desktop Action stop]
Name=Stop the show
Exec="$here/launch/celebrity-bluff.sh" stop
END
  tell "Celebrity Bluff is installed and is now in your apps. From now on it works without internet."
}

main() {
  case "${1:-start}" in
    start) start ;;
    stop) stop ;;
    install) install ;;
    *) echo "Use: celebrity-bluff.sh start, stop or install" >&2; exit 2 ;;
  esac
}

main "$@"; exit
