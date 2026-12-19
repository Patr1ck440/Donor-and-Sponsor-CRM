# Restaurare: powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -File backups\donorcrm-2026-12-19_0200.sql.gz
# ATENȚIE: înlocuiește datele curente din baza de date.
param([Parameter(Mandatory = $true)][string]$File)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path $File)) {
  throw "Fișierul nu există: $File"
}
$fullPath = (Resolve-Path $File).Path

$answer = Read-Host "Sigur înlocuiești baza de date cu $File? (da/nu)"
if ($answer -ne "da") {
  Write-Host "Anulat."
  exit 1
}

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = "docker"
$psi.Arguments = "compose exec -T postgres psql -U donorcrm -d donorcrm -v ON_ERROR_STOP=1"
$psi.WorkingDirectory = $root
$psi.UseShellExecute = $false
$psi.RedirectStandardInput = $true

$proc = [System.Diagnostics.Process]::Start($psi)
$fs = [System.IO.File]::OpenRead($fullPath)
$gzip = New-Object System.IO.Compression.GZipStream($fs, [System.IO.Compression.CompressionMode]::Decompress)
try {
  $gzip.CopyTo($proc.StandardInput.BaseStream)
} finally {
  $gzip.Dispose()
  $fs.Dispose()
}
$proc.StandardInput.Close()
$proc.WaitForExit()

if ($proc.ExitCode -ne 0) {
  throw "Restaurarea a eșuat (cod $($proc.ExitCode))"
}
Write-Host "Restaurat din $File"
