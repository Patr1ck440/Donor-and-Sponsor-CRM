# Backup Postgres în ./backups/donorcrm-AAAA-LL-ZZ_HHMM.sql.gz
# Windows Task Scheduler: program zilnic 02:00,
#   Program: powershell.exe
#   Argumente: -NoProfile -ExecutionPolicy Bypass -File "D:\cale\proiect\scripts\backup.ps1"
#   Pornește în: D:\cale\proiect
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$backups = Join-Path $root "backups"
New-Item -ItemType Directory -Force -Path $backups | Out-Null
$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$file = Join-Path $backups "donorcrm-$stamp.sql.gz"

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = "docker"
$psi.Arguments = "compose exec -T postgres pg_dump -U donorcrm --clean --if-exists donorcrm"
$psi.WorkingDirectory = $root
$psi.UseShellExecute = $false
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError = $true

$proc = [System.Diagnostics.Process]::Start($psi)
$fs = [System.IO.File]::Create($file)
$gzip = New-Object System.IO.Compression.GZipStream($fs, [System.IO.Compression.CompressionMode]::Compress)
try {
  $proc.StandardOutput.BaseStream.CopyTo($gzip)
} finally {
  $gzip.Dispose()
  $fs.Dispose()
}
$err = $proc.StandardError.ReadToEnd()
$proc.WaitForExit()

if ($proc.ExitCode -ne 0) {
  Remove-Item $file -ErrorAction SilentlyContinue
  throw "pg_dump a eșuat (cod $($proc.ExitCode)): $err"
}

# păstrează ultimele 30 de backup-uri
Get-ChildItem $backups -Filter "donorcrm-*.sql.gz" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip 30 |
  Remove-Item -Force

Write-Host "Backup salvat: $file"
