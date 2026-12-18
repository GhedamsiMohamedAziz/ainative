#!/bin/sh
# Crée infra/compose/secrets/ (jamais commité) ; rejouable : n'écrase aucun fichier existant.
set -eu
dir="$(cd "$(dirname "$0")" && pwd)/secrets"
mkdir -p "$dir" && chmod 700 "$dir"
# Les fichiers restent lisibles par les comptes des conteneurs (postgres, keycloak) ; le dossier 700 les cache aux autres comptes de l'hôte.
for name in postgres_password pg_owner_password pg_app_password keycloak_admin_password portal_client_secret api_client_secret; do
  [ -s "$dir/$name" ] || head -c 24 /dev/urandom | base64 | tr -d '+/=\n' > "$dir/$name"
done
for name in portal_session_key master-1.key; do
  [ -s "$dir/$name" ] || head -c 32 /dev/urandom | base64 | tr -d '\n' > "$dir/$name"
done
chmod 644 "$dir"/*
echo "secrets prêts dans $dir"
