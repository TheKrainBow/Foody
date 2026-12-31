#!/bin/sh
set -eu

POSTGRES_HOST="${POSTGRES_HOST:-db}"
POSTGRES_PORT="${POSTGRES_PORT:-5432}"
POSTGRES_DB="${POSTGRES_DB:-foody}"
POSTGRES_USER="${POSTGRES_USER:-foody}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-foody}"
BACKUP_DIR="${BACKUP_DIR:-/backups/postgres}"
BACKUP_PREFIX="${BACKUP_PREFIX:-foody}"
BACKUP_INTERVAL_SECONDS="${BACKUP_INTERVAL_SECONDS:-86400}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_ONCE="${BACKUP_ONCE:-0}"

export PGPASSWORD="$POSTGRES_PASSWORD"

backup_once() {
  mkdir -p "$BACKUP_DIR"
  timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
  final_path="$BACKUP_DIR/${BACKUP_PREFIX}_${POSTGRES_DB}_${timestamp}.dump"
  tmp_path="${final_path}.tmp"

  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Starting PostgreSQL backup: $final_path"
  rm -f "$tmp_path"
  pg_dump \
    --host="$POSTGRES_HOST" \
    --port="$POSTGRES_PORT" \
    --username="$POSTGRES_USER" \
    --dbname="$POSTGRES_DB" \
    --format=custom \
    --no-owner \
    --no-privileges \
    --file="$tmp_path" || return 1
  # set -e is off inside `if ! backup_once`: check explicitly so a failed dump never replaces a good one.
  if [ ! -s "$tmp_path" ]; then
    echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Empty dump: $tmp_path" >&2
    return 1
  fi
  mv "$tmp_path" "$final_path"
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Backup completed: $final_path"

  if [ "$BACKUP_RETENTION_DAYS" -gt 0 ]; then
    find "$BACKUP_DIR" -type f -name "${BACKUP_PREFIX}_${POSTGRES_DB}_*.dump" -mtime +"$BACKUP_RETENTION_DAYS" -print -delete
  fi
}

if [ "$BACKUP_ONCE" = "1" ]; then
  backup_once
  exit 0
fi

while true; do
  if ! backup_once; then
    echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Backup failed; removing partial file and retrying after interval" >&2
    find "$BACKUP_DIR" -type f -name "${BACKUP_PREFIX}_${POSTGRES_DB}_*.dump.tmp" -delete 2>/dev/null || true
  fi
  sleep "$BACKUP_INTERVAL_SECONDS"
done
