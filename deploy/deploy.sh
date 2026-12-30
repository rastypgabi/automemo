#!/bin/bash
# Installed as /srv/automemo/deploy.sh and run every 2 minutes: when `main` has a new commit, builds it,
# saves the database, starts it, and goes back to the previous version if the new one is not healthy.
set -euo pipefail
cd "${AUTOMEMO_ROOT:-/srv/automemo}"
umask 077
exec 9>.lock
flock -n 9 || exit 0

git -C repo fetch -q origin main
new=$(git -C repo rev-parse FETCH_HEAD)
old=$(cat .deployed 2>/dev/null || true)
[ "$new" = "$old" ] && exit 0
[ "$new" = "$(cat .failed 2>/dev/null || true)" ] && exit 0

fail() { echo "$new" > .failed; echo "FAILED: $1 ($new)"; exit 1; }
start() { TAG=$1 docker compose up -d --wait --wait-timeout 120 </dev/null; }

echo "deploying $new"
git -C repo checkout -q --detach "$new"
docker build -q -t "automemo:$new" repo </dev/null || fail "the image was not built, nothing changed"

if [ -n "$old" ]; then
  mkdir -p backup
  docker compose exec -T db pg_dump -U automemo -Fc automemo </dev/null > "backup/before-${new:0:12}.dump" || fail "no database copy, nothing changed"
fi

if ! start "$new"; then
  [ -n "$old" ] || fail "the first version did not start"
  start "$old" || fail "the new version did not start AND the previous one did not come back"
  fail "the new version did not start, the previous one is back"
fi

echo "$new" > .deployed
rm -f .failed
echo "live: $new"
docker images automemo --format '{{.Tag}}' | { grep -vxF -e "$new" -e "${old:-$new}" || true; } | while read -r tag; do docker rmi -f "automemo:$tag" >/dev/null || true; done
