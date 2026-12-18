#!/bin/sh
# Tirage d'un jeu de sauvegarde vers la machine hors site (A 7.5, B.6.3) : P5-T010.
# Usage : pull.sh <cellId> <pg|files|anchors>
# Source : distant rclone nommé <cellId> (rclone.conf de la machine), seau aziz-<cellId>-<jeu>.
# Variables : OFFSITE_ROOT (défaut /srv/aziz-offsite) ; OFFSITE_BWLIMIT (option --bwlimit de rclone).
set -eu

cell=${1:-}
set_name=${2:-}
case $cell in '' | *[!a-z0-9]*) echo "usage : pull.sh <cellId> <pg|files|anchors>" >&2; exit 2 ;; esac
case $set_name in pg | files | anchors) ;; *) echo "usage : pull.sh <cellId> <pg|files|anchors>" >&2; exit 2 ;; esac

root=${OFFSITE_ROOT:-/srv/aziz-offsite}/$cell
state=$root/state
mkdir -p "$state"

# Un seul tirage par jeu : un second appel sort avec 0 sans rien faire.
exec 9>"$state/$set_name.lock"
flock -n 9 || exit 0

now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
started=$(now)
log=$state/$set_name.log
src=$cell:aziz-$cell-$set_name
# piggy: débit fixé par OFFSITE_BWLIMIT (défaut 10M = 80 % d'une liaison de 100 Mbit/s) ; voie de montée : mesure de la liaison
opts="--bwlimit=${OFFSITE_BWLIMIT:-10M} --use-json-log --stats=1m --stats-log-level=NOTICE"

code=0
if [ "$set_name" = files ]; then
  # shellcheck disable=SC2086 # opts est découpé exprès
  rclone sync "$src" "$root/files" --backup-dir="$root/files-deleted/$(date -u +%Y-%m-%d)" $opts 2>"$log" || code=$?
else
  # shellcheck disable=SC2086
  rclone copy "$src" "$root/$set_name" --immutable $opts 2>"$log" || code=$?
fi

# piggy: compteurs lus dans la dernière ligne de statistiques du journal JSON de rclone ; voie de montée : rclone rc core/stats
stats=$(grep '"stats"' "$log" | tail -n 1 || true)
num() { n=$(printf '%s' "$stats" | sed -n "s/.*\"$1\":\([0-9][0-9]*\).*/\1/p"); echo "${n:-0}"; }

tmp=$state/$set_name.json.tmp
printf '{"set":"%s","cellId":"%s","startedAt":"%s","finishedAt":"%s","exitCode":%d,"transferred":%d,"bytes":%d,"errors":%d}\n' \
  "$set_name" "$cell" "$started" "$(now)" "$code" "$(num transfers)" "$(num bytes)" "$(num errors)" >"$tmp"
if [ "$code" -eq 0 ]; then cp "$tmp" "$state/$set_name.last-ok.json.tmp" && mv "$state/$set_name.last-ok.json.tmp" "$state/$set_name.last-ok.json"; fi
mv "$tmp" "$state/$set_name.json"
exit "$code"
