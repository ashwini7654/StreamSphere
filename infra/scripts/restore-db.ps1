param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile,
    [string]$Container = "streamsphere-postgres",
    [string]$Database = "streamsphere",
    [string]$User = "streamsphere"
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $BackupFile)) {
    throw "Backup file not found: $BackupFile"
}

Write-Host "Restoring $BackupFile into $Container/$Database..."
Get-Content -Raw $BackupFile | docker exec -i $Container psql -U $User -d $Database
Write-Host "Restore complete."
