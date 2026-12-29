#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup-file.sql> [container] [database] [user]"
  exit 1
fi

BACKUP_FILE="$1"
CONTAINER="${2:-streamsphere-postgres}"
DATABASE="${3:-streamsphere}"
USER="${4:-streamsphere}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Backup file not found: ${BACKUP_FILE}"
  exit 1
fi

echo "Restoring ${BACKUP_FILE} into ${CONTAINER}/${DATABASE}..."
docker exec -i "$CONTAINER" psql -U "$USER" -d "$DATABASE" < "$BACKUP_FILE"
echo "Restore complete."
