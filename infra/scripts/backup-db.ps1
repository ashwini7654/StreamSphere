param(
    [string]$Container = "streamsphere-postgres",
    [string]$Database = "streamsphere",
    [string]$User = "streamsphere",
    [string]$OutputDir = "infra/backups"
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir | Out-Null
}

$Timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$BackupFile = Join-Path $OutputDir "streamsphere-$Timestamp.sql"

Write-Host "Creating PostgreSQL backup at $BackupFile..."
docker exec $Container pg_dump -U $User -d $Database --clean --if-exists > $BackupFile
Write-Host "Backup complete: $BackupFile"
