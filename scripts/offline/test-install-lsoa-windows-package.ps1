#Requires -Version 5.1
# Native Windows smoke using reviewed media and a disposable user install tree.
$ErrorActionPreference = "Stop"
$temp = Join-Path ([IO.Path]::GetTempPath()) ("lsoa smoke " + [Guid]::NewGuid().ToString("N"))
$saved = @{}
$roots = @{
  LSOA_WINDOWS_INSTALL_ROOT = (Join-Path $temp "app")
  LSOA_WINDOWS_PROGRAMS_HOME = (Join-Path $temp "Start Menu")
  LSOA_WINDOWS_DESKTOP_HOME = (Join-Path $temp "Desktop")
}
$installer = Join-Path $PSScriptRoot "install-lsoa-windows.ps1"
try {
  foreach ($name in $roots.Keys) {
    $saved[$name] = [Environment]::GetEnvironmentVariable($name, "Process")
    [Environment]::SetEnvironmentVariable($name, $roots[$name], "Process")
  }
  & $installer
  & $installer -VerifyInstall
  & $installer
  $asar = Join-Path $roots.LSOA_WINDOWS_INSTALL_ROOT "resources\app.asar"
  Add-Content -LiteralPath $asar "do not replace"
  $occupiedHash = (Get-FileHash -LiteralPath $asar).Hash
  $refused = $false
  try { & $installer } catch {
    if ($_ -notlike "*no existing installation was replaced*") { throw }
    $refused = $true
  }
  if (-not $refused -or (Get-FileHash -LiteralPath $asar).Hash -ne $occupiedHash) {
    throw "Occupied install changed or was not refused."
  }
  Write-Output "PASS Windows LSOA isolated desktop install, verification, and occupied path refusal"
} finally {
  foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name, $saved[$name], "Process") }
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
}
