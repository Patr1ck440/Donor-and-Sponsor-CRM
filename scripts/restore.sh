#!/usr/bin/env sh
# Restaurare: ./scripts/restore.sh backups/donorcrm-2026-12-19_0200.sql.gz
# ATENȚIE: înlocuiește datele curente din baza de date.
set -e
[ -f "$1" ] || { echo "Folosire: $0 <fișier .sql.gz>"; exit 1; }
printf "Sigur înlocuiești baza de date cu %s? (da/nu) " "$1"
read -r ok
[ "$ok" = "da" ] || exit 1
gunzip -c "$1" | docker compose exec -T postgres psql -U donorcrm -d donorcrm -v ON_ERROR_STOP=1
echo "Restaurat din $1"
