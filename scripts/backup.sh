#!/usr/bin/env sh
# Backup Postgres în ./backups/donorcrm-AAAA-LL-ZZ_HHMM.sql.gz
# Zilnic: adăugați în cron / Task Scheduler, ex. `0 2 * * * cd /cale/proiect && ./scripts/backup.sh`
set -e
mkdir -p backups
FILE="backups/donorcrm-$(date +%Y-%m-%d_%H%M).sql.gz"
docker compose exec -T postgres pg_dump -U donorcrm --clean --if-exists donorcrm | gzip > "$FILE"
# păstrează ultimele 30 de backup-uri
ls -1t backups/donorcrm-*.sql.gz | tail -n +31 | xargs -r rm --
echo "Backup salvat: $FILE"
