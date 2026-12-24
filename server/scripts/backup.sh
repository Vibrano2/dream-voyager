#!/usr/bin/env bash
# Dream Voyager backup (checklist 10): MySQL dump + site files tarball,
# timestamped, checksummed, pruned after RETENTION_DAYS (default 14).
# Credentials come from the environment only — never hardcode them here
# and never pass the password on the command line (visible in `ps`).
#
# Required env: DB_HOST DB_USER DB_PASSWORD DB_NAME
# Optional env: DB_PORT (3306), BACKUP_DIR (~/backups/dreamvoyager),
#               DOCROOT (~/public_html), API_DIR (~/dreamvoyager-api),
#               RETENTION_DAYS (14)
# See server/database/BACKUP-RESTORE.md for the cPanel cron line and
# restore steps. This script is not scheduled automatically.
set -euo pipefail
umask 077

: "${DB_HOST:?DB_HOST is required}"
: "${DB_USER:?DB_USER is required}"
: "${DB_PASSWORD:?DB_PASSWORD is required}"
: "${DB_NAME:?DB_NAME is required}"
DB_PORT="${DB_PORT:-3306}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/dreamvoyager}"
DOCROOT="${DOCROOT:-$HOME/public_html}"
API_DIR="${API_DIR:-$HOME/dreamvoyager-api}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DB_FILE="$BACKUP_DIR/db-$STAMP.sql.gz"
FILES_FILE="$BACKUP_DIR/files-$STAMP.tar.gz"

# --single-transaction: consistent InnoDB snapshot without locking the site.
MYSQL_PWD="$DB_PASSWORD" mysqldump \
    --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" \
    --single-transaction --routines --triggers --events \
    "$DB_NAME" | gzip -9 > "$DB_FILE.tmp"
mv "$DB_FILE.tmp" "$DB_FILE"

# Site files: docroot (built client) + API dir, minus dependencies/VCS.
TAR_PATHS=()
[ -d "$DOCROOT" ] && TAR_PATHS+=("$DOCROOT")
[ -d "$API_DIR" ] && TAR_PATHS+=("$API_DIR")
if [ "${#TAR_PATHS[@]}" -gt 0 ]; then
    tar --exclude='node_modules' --exclude='.git' --exclude='*.log' \
        -czf "$FILES_FILE.tmp" "${TAR_PATHS[@]}"
    mv "$FILES_FILE.tmp" "$FILES_FILE"
else
    echo "WARN: neither DOCROOT ($DOCROOT) nor API_DIR ($API_DIR) exists — DB dump only" >&2
fi

# Checksums so a corrupted/truncated backup is detectable before restore.
( cd "$BACKUP_DIR" && sha256sum db-"$STAMP".sql.gz files-"$STAMP".tar.gz 2>/dev/null \
    > "checksums-$STAMP.sha256" ) || true

# Retention: prune backups older than RETENTION_DAYS.
find "$BACKUP_DIR" -maxdepth 1 -type f \
    \( -name 'db-*.sql.gz' -o -name 'files-*.tar.gz' -o -name 'checksums-*.sha256' \) \
    -mtime +"$RETENTION_DAYS" -delete

echo "Backup complete: $DB_FILE ${FILES_FILE:+$FILES_FILE}"
ls -lh "$BACKUP_DIR" | tail -n +2
