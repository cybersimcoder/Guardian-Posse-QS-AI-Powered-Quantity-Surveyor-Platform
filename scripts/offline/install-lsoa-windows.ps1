#Requires -Version 5.1
<#
  Install or verify the separately packaged Windows x86_64 LSOA desktop client.
  This script is offline-only and never starts the GUI or claims model readiness.
#>
[CmdletBinding()]
param([switch]$VerifyInstall)
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Fail([string]$Message) { throw "LSOA Windows installer: $Message" }
$root = if ($env:SOVEREIGN_REPO_ROOT) { $env:SOVEREIGN_REPO_ROOT } else { (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path }
$archive = Join-Path $root "desktop\lsoa-agent\release\GuardianPosse-LSOA-0.1.0-win-x64.zip"
$installRoot = if ($env:LSOA_WINDOWS_INSTALL_ROOT) { $env:LSOA_WINDOWS_INSTALL_ROOT } else { Join-Path $env:LOCALAPPDATA "GuardianPosse\LSOA\0.1.0" }
$exe = Join-Path $installRoot "Guardian Posse LSOA.exe"
$startMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Guardian Posse LSOA.lnk"
$desktop = Join-Path ([Environment]::GetFolderPath("Desktop")) "Guardian Posse LSOA.lnk"

function Test-PeX64([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { Fail "installed executable is missing." }
  [byte[]]$bytes = [IO.File]::ReadAllBytes($Path)
  if ($bytes.Length -lt 0x40 -or $bytes[0] -ne 0x4d -or $bytes[1] -ne 0x5a) { Fail "launcher is not a PE executable." }
  $pe = [BitConverter]::ToInt32($bytes, 0x3c)
  if ($pe -lt 0 -or $pe + 6 -gt $bytes.Length -or [Text.Encoding]::ASCII.GetString($bytes, $pe, 4) -ne "PE`0`0") { Fail "invalid PE header." }
  if ([BitConverter]::ToUInt16($bytes, $pe + 4) -ne 0x8664) { Fail "launcher is not Windows x86_64." }
}
function Test-Shortcut([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { Fail "launcher shortcut is missing: $Path" }
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut($Path)
  if ([IO.Path]::GetFullPath($shortcut.TargetPath) -ne [IO.Path]::GetFullPath($exe)) { Fail "shortcut points to an unexpected executable." }
}
function Verify-Install {
  Test-PeX64 $exe
  Test-Shortcut $startMenu
  Test-Shortcut $desktop
  Write-Output "LSOA_DESKTOP_READY: verified Windows x86_64 package, executable, Start Menu, and desktop launchers."
}

if ($VerifyInstall) { Verify-Install; exit 0 }
if (-not (Test-Path -LiteralPath $archive)) { Fail "verified release archive is missing: $archive" }
$staging = Join-Path ([IO.Path]::GetTempPath()) ("lsoa-win-install-" + [Guid]::NewGuid().ToString("N"))
try {
  Expand-Archive -LiteralPath $archive -DestinationPath $staging -Force
  $candidate = Get-ChildItem -LiteralPath $staging -Filter "*.exe" -Recurse | Where-Object { $_.Name -eq "Guardian Posse LSOA.exe" } | Select-Object -First 1
  if (-not $candidate) { Fail "archive does not contain the expected Windows executable." }
  Test-PeX64 $candidate.FullName
  New-Item -ItemType Directory -Force -Path $installRoot, (Split-Path $startMenu), (Split-Path $desktop) | Out-Null
  if (Test-Path $installRoot) { Remove-Item -LiteralPath $installRoot -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $installRoot | Out-Null
  Copy-Item -Path (Join-Path $candidate.Directory.FullName "*") -Destination $installRoot -Recurse -Force
  Test-PeX64 $exe
  $shell = New-Object -ComObject WScript.Shell
  foreach ($link in @($startMenu, $desktop)) {
    $shortcut = $shell.CreateShortcut($link)
    $shortcut.TargetPath = $exe
    $shortcut.WorkingDirectory = $installRoot
    $shortcut.Description = "Guardian Posse Local Sovereign Operator Agent"
    $shortcut.Save()
  }
  Verify-Install
} finally {
  if (Test-Path $staging) { Remove-Item $staging -Recurse -Force -ErrorAction SilentlyContinue }
}