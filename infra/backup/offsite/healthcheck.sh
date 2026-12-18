#!/bin/sh
# Sonde de la machine hors site (A 5.14, B.6.3, D 4.4) : P5-T011. Lancée chaque minute par aziz-offsite-health.timer.
# Usage : healthcheck.sh <cellId>
# Variables : CELL_HOST (hôte de la cellule), ALERT_EMAIL (destinataire), OFFSITE_ROOT (défaut /srv/aziz-offsite).
# Écrit state/health.json (une règle par ligne, compteur d'échecs consécutifs) ; courriel par le sendmail de la machine :
# premier envoi au 3e échec consécutif, rappel toutes les 30 minutes, un message au rétablissement. Jamais de contenu.
set -eu

cell=${1:-}
case $cell in '' | *[!a-z0-9]*) echo "usage : healthcheck.sh <cellId>" >&2; exit 2 ;; esac
: "${CELL_HOST:?healthcheck.sh : CELL_HOST manquant}" "${ALERT_EMAIL:?healthcheck.sh : ALERT_EMAIL manquant}"

root=${OFFSITE_ROOT:-/srv/aziz-offsite}/$cell
state=$root/state
mkdir -p "$state"
health=$state/health.json
now=$(date -u +%s)

# Une seule sonde à la fois : une minute trop lente ne double pas les courriels.
exec 9>"$state/health.lock"
flock -n 9 || exit 0

http() { # code HTTP d'une adresse ; 000 si injoignable
  curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$1" || true
}

age_min() { # âge en minutes du fichier $1, vide s'il est absent
  [ -f "$1" ] || return 0
  echo $(((now - $(stat -c %Y "$1")) / 60))
}

# Mesure d'une règle : positionne ok, value, threshold.
measure() {
  ok=1
  case $1 in
    healthz | oidc | office)
      case $1 in
        healthz) url=https://$CELL_HOST/healthz ;;
        oidc) url=https://id.$CELL_HOST/realms/aziz/.well-known/openid-configuration ;;
        office) url=https://office.$CELL_HOST/hosting/discovery ;;
      esac
      value=$(http "$url"); threshold=2xx
      case $value in 2??) ;; *) ok=0 ;; esac ;;
    pull-pg | pull-files | pull-anchors)
      limit=60; [ "$1" = pull-files ] && limit=720
      threshold="$limit min"
      a=$(age_min "$state/${1#pull-}.last-ok.json")
      if [ -z "$a" ]; then value=absent; ok=0; else value="$a min"; [ "$a" -le "$limit" ] || ok=0; fi ;;
    receipt) # reçu de la veille, exigé après 04:00 UTC
      day=$(date -u -d "@$((now - 86400))" +%Y-%m-%d)
      threshold="reçu $day après 04:00 UTC"
      if [ -f "$root/anchors/receipts/$(echo "$day" | sed 's|-|/|;s|-.*||')/$day.json" ]; then value=présent
      elif [ "$(date -u -d "@$now" +%H)" -lt 4 ]; then value="absent avant 04:00"
      else value=absent; ok=0; fi ;;
    base-backup) # fichier le plus récent sous pg/*/base/ (disposition du greffon barman-cloud)
      threshold="26 h"
      # piggy: disposition <serveur>/base/<sauvegarde>/ supposée, à confirmer à l'installation (B.6.1) ; voie de montée : lire backup.info
      t=$(find "$root/pg" -type f -path '*/base/*' -exec stat -c %Y {} + 2>/dev/null | sort -n | tail -n 1)
      if [ -z "$t" ]; then value=absent; ok=0
      else value="$(((now - t) / 3600)) h"; [ $((now - t)) -lt $((26 * 3600)) ] || ok=0; fi ;;
    disk)
      threshold="15 %"
      used=$(df -P "$root" | awk 'NR == 2 { sub(/%/, "", $5); print $5 }')
      value="$((100 - used)) %"; [ $((100 - used)) -ge 15 ] || ok=0 ;;
  esac
}

field() { # valeur numérique du champ $2 de la règle $1 dans l'ancien health.json, 0 sinon
  [ -f "$health" ] || { echo 0; return; }
  v=$(grep "\"rule\":\"$1\"" "$health" | sed -n "s/.*\"$2\":\([0-9][0-9]*\).*/\1/p")
  echo "${v:-0}"
}

mail() { # $1 règle, $2 échec|rétabli
  # piggy: objet UTF-8 brut (8BITMIME de l'envoyeur) ; voie de montée : encodage RFC 2047 si un relais le refuse
  printf 'To: %s\nSubject: [aziz][%s][%s] %s\nMIME-Version: 1.0\nContent-Type: text/plain; charset=UTF-8\nContent-Transfer-Encoding: 8bit\n\nrègle : %s\nmesure : %s\nseuil : %s\n' \
    "$ALERT_EMAIL" "$cell" "$1" "$2" "$1" "$value" "$threshold" | sendmail -i -- "$ALERT_EMAIL"
}

tmp=$health.tmp
printf '{"cellId":"%s","checkedAt":"%s","rules":[\n' "$cell" "$(date -u -d "@$now" +%Y-%m-%dT%H:%M:%SZ)" >"$tmp"
sep=''
for rule in healthz oidc office pull-pg pull-files pull-anchors receipt base-backup disk; do
  measure "$rule"
  failures=$(field "$rule" failures)
  notified=$(field "$rule" notifiedAt)
  if [ "$ok" = 1 ]; then
    # Un message au rétablissement, seulement si l'échec avait été annoncé.
    if [ "$notified" -ne 0 ]; then mail "$rule" rétabli || true; fi
    failures=0; notified=0
  else
    failures=$((failures + 1))
    if [ "$failures" -ge 3 ] && [ $((now - notified)) -ge 1800 ]; then
      # Envoi raté : notifiedAt inchangé, on réessaie à la minute suivante.
      if mail "$rule" échec; then notified=$now; fi
    fi
  fi
  printf '%s{"rule":"%s","ok":%s,"value":"%s","threshold":"%s","failures":%d,"notifiedAt":%d}' \
    "$sep" "$rule" "$([ "$ok" = 1 ] && echo true || echo false)" "$value" "$threshold" "$failures" "$notified" >>"$tmp"
  sep=$(printf ',\n_'); sep=${sep%_}
done
printf '\n]}\n' >>"$tmp"
mv "$tmp" "$health"
