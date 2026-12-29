#!/usr/bin/env bash
set -euo pipefail

CONTAINER="${1:-streamsphere-postgres}"
DATABASE="${2:-streamsphere}"
USER="${3:-streamsphere}"
OUTPUT_DIR="${4:-infra/backups}"

mkdir -p "$OUTPUT_DIR"
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="${OUTPUT_DIR}/streamsphere-${TIMESTAMP}.sql"

echo "Creating PostgreSQL backup at ${BACKUP_FILE}..."
docker exec "$CONTAINER" pg_dump -U "$USER" -d "$DATABASE" --clean --if-exists > "$BACKUP_FILE"
echo "Backup complete: ${BACKUP_FILE}"
