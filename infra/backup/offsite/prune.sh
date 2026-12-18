#!/bin/sh
# Purge de la machine hors site (A 7.5, B.6.3) : P5-T010.
# Usage : prune.sh <cellId>
# Supprime sous pg/ et files-deleted/ ce qui a plus de OFFSITE_RETENTION_DAYS (36) jours.
# Ne touche jamais anchors/, files/ ni state/. Refuse de purger pg/ si state/pg.last-ok.json a plus de 24 h.
set -eu

cell=${1:-}
case $cell in '' | *[!a-z0-9]*) echo "usage : prune.sh <cellId>" >&2; exit 2 ;; esac
days=${OFFSITE_RETENTION_DAYS:-36}
case $days in '' | *[!0-9]*) echo "prune.sh : OFFSITE_RETENTION_DAYS invalide" >&2; exit 2 ;; esac
root=${OFFSITE_ROOT:-/srv/aziz-offsite}/$cell

purge() { # fichiers de plus de $days jours, puis dossiers devenus vides
  [ -d "$1" ] || return 0
  find "$1" -type f -mtime +"$days" -exec rm -f {} +
  find "$1" -depth -type d ! -path "$1" -exec rmdir {} + 2>/dev/null || true
}

purge "$root/files-deleted"

ok=$root/state/pg.last-ok.json
if [ -f "$ok" ] && [ -z "$(find "$ok" -mtime +0)" ]; then
  purge "$root/pg"
else
  echo "prune.sh : $ok absent ou de plus de 24 h, pg/ non purgé" >&2
  exit 1
fi
