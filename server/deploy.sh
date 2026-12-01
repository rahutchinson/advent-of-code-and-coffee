#!/usr/bin/env bash
# Deploy the private owner site to the Optiplex: clone/pull there, install the user unit, restart.
# Tailscale SSH check mode prints its approval URL only to a tty; run under `script -qfec` if headless.
set -euo pipefail
HOST="${AOCC_HOST:-ryan@ryan-optiplex-3080}"
ssh "$HOST" bash -s <<'REMOTE'
set -euo pipefail
cd ~/code
if [ ! -d advent-of-code-and-coffee/.git ]; then
  git clone -q https://github.com/rahutchinson/advent-of-code-and-coffee.git
fi
cd advent-of-code-and-coffee
git config credential.helper '!gh auth git-credential'   # push with the existing gh login, this repo only
git pull -q --rebase
mkdir -p ~/.config/systemd/user
cp server/aocc.service server/aoc-track.service server/aoc-track.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable -q aocc.service
systemctl --user enable -q --now aoc-track.timer
systemctl --user restart aocc.service
sleep 1
systemctl --user start aoc-track.service || true   # first run clones the solutions repo
journalctl --user -u aoc-track.service -n 2 --no-pager -o cat
systemctl --user list-timers aoc-track.timer --no-pager | sed -n 1,2p
systemctl --user --no-pager --lines=3 status aocc.service | sed -n '1,3p;$p'
curl -fsS localhost:8794/config.js
REMOTE
