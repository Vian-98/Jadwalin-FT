#!/usr/bin/env bash
# Backup PostgreSQL Jadwalin FT dari container Docker.
# Pemakaian:
#   scripts/backup_db.sh [direktori_tujuan]
# Default direktori: ./backups (dibuat otomatis). File lama > 14 hari dihapus.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BACKUP_DIR="${1:-$ROOT_DIR/backups}"
mkdir -p "$BACKUP_DIR"

# Baca kredensial dari container (mengikuti .env Compose).
DB_USER="$(docker compose exec -T postgres printenv POSTGRES_USER | tr -d '\r')"
DB_NAME="$(docker compose exec -T postgres printenv POSTGRES_DB | tr -d '\r')"

STAMP="$(date +%Y%m%d-%H%M%S)"
TARGET="$BACKUP_DIR/jadwalin_ft-$STAMP.sql.gz"

echo "[backup] Menulis $TARGET"
docker compose exec -T postgres pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --clean --if-exists \
  | gzip -9 > "$TARGET.tmp"
mv "$TARGET.tmp" "$TARGET"

# Retensi 14 hari
find "$BACKUP_DIR" -name 'jadwalin_ft-*.sql.gz' -type f -mtime +14 -delete

echo "[backup] Selesai: $(du -h "$TARGET" | cut -f1) -> $TARGET"
