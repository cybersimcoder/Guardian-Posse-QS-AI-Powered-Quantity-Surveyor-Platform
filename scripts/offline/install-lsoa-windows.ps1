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
if ($env:OS -ne "Windows_NT") { Fail "Windows is required." }
$processors = @(Get-CimInstance Win32_Processor)
if ($processors.Count -eq 0 -or @($processors | Where-Object { $_.Architecture -ne 9 }).Count -gt 0) {
  Fail "Windows x86_64 is required; Windows ARM64 is not supported."
}
$root = if ($env:SOVEREIGN_REPO_ROOT) { $env:SOVEREIGN_REPO_ROOT } else { (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path }
$archive = Join-Path $root "desktop\lsoa-agent\release\GuardianPosse-LSOA-0.1.0-win-x64.zip"
$installRoot = if ($env:LSOA_WINDOWS_INSTALL_ROOT) { $env:LSOA_WINDOWS_INSTALL_ROOT } else { Join-Path $env:LOCALAPPDATA "GuardianPosse\LSOA\0.1.0" }
$exe = Join-Path $installRoot "Guardian Posse LSOA.exe"
$programsDir = if ($env:LSOA_WINDOWS_PROGRAMS_HOME) { $env:LSOA_WINDOWS_PROGRAMS_HOME } else { Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs" }
$desktopDir = if ($env:LSOA_WINDOWS_DESKTOP_HOME) { $env:LSOA_WINDOWS_DESKTOP_HOME } else { [Environment]::GetFolderPath("Desktop") }
if (-not $desktopDir) { Fail "desktop folder is unavailable; run from the intended user's Windows profile." }
$startMenu = Join-Path $programsDir "Guardian Posse LSOA.lnk"
$desktop = Join-Path $desktopDir "Guardian Posse LSOA.lnk"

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
  if (-not (Test-Path -LiteralPath (Join-Path $installRoot "resources\app.asar") -PathType Leaf)) { Fail "installed app.asar is missing." }
  Test-Shortcut $startMenu
  Test-Shortcut $desktop
  Write-Output "LSOA_DESKTOP_READY: verified Windows x86_64 package, executable, Start Menu, and desktop launchers."
}

if ($VerifyInstall) { Verify-Install; return }
if (-not (Test-Path -LiteralPath $archive -PathType Leaf)) { Fail "release archive is missing: $archive" }
$manifest = Get-Content -LiteralPath (Join-Path $root "artifacts\api-server\src\data\sovereign-package-manifest.json") -Raw | ConvertFrom-Json
$component = @($manifest.components | Where-Object { $_.id -eq "lsoa" })
if ($component.Count -ne 1) { Fail "trusted release manifest must contain exactly one LSOA component." }
$pin = @($component[0].deliveryIntegrity.artifacts | Where-Object { $_.platform -eq "windows" -and $_.architecture -eq "x86_64" })
if ($pin.Count -ne 1 -or $pin[0].path -ne "desktop/lsoa-agent/release/GuardianPosse-LSOA-0.1.0-win-x64.zip" -or
    $pin[0].sha256 -cnotmatch '^[0-9a-f]{64}$' -or (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ine $pin[0].sha256) {
  Fail "archive did not match the trusted release manifest."
}
$staging = Join-Path ([IO.Path]::GetTempPath()) ("lsoa-win-install-" + [Guid]::NewGuid().ToString("N"))
$lock = Join-Path (Split-Path $installRoot) ".lsoa-install-lock"
$lockHeld = $false
$appCreated = $false
$createdLinks = @()
$completed = $false
try {
  Expand-Archive -LiteralPath $archive -DestinationPath $staging -Force
  $candidate = Get-ChildItem -LiteralPath $staging -Filter "*.exe" -Recurse | Where-Object { $_.Name -eq "Guardian Posse LSOA.exe" } | Select-Object -First 1
  if (-not $candidate) { Fail "archive does not contain the expected Windows executable." }
  Test-PeX64 $candidate.FullName
  $candidateAsar = Join-Path $candidate.Directory.FullName "resources\app.asar"
  if (-not (Test-Path -LiteralPath $candidateAsar -PathType Leaf)) { Fail "archive is missing resources\app.asar." }
  New-Item -ItemType Directory -Force -Path (Split-Path $installRoot), (Split-Path $startMenu), (Split-Path $desktop) | Out-Null
  New-Item -ItemType Directory -Path $lock | Out-Null
  $lockHeld = $true
  if (@(@($installRoot, $startMenu, $desktop) | Where-Object { Test-Path -LiteralPath $_ }).Count -gt 0) {
    Verify-Install | Out-Null
    if ((Get-FileHash -LiteralPath $exe).Hash -ine (Get-FileHash -LiteralPath $candidate.FullName).Hash -or
        (Get-FileHash -LiteralPath (Join-Path $installRoot "resources\app.asar")).Hash -ine (Get-FileHash -LiteralPath $candidateAsar).Hash) {
      Fail "existing app does not match; no existing installation was replaced."
    }
    Verify-Install
    $completed = $true
    return
  }
  $stagedApp = Join-Path $lock "app"
  Copy-Item -LiteralPath $candidate.Directory.FullName -Destination $stagedApp -Recurse
  [IO.Directory]::Move($stagedApp, $installRoot)
  $appCreated = $true
  $shell = New-Object -ComObject WScript.Shell
  foreach ($link in @($startMenu, $desktop)) {
    if (Test-Path -LiteralPath $link) { Fail "shortcut became occupied: $link" }
    $shortcut = $shell.CreateShortcut($link)
    $shortcut.TargetPath = $exe
    $shortcut.WorkingDirectory = $installRoot
    $shortcut.Description = "Guardian Posse Local Sovereign Operator Agent"
    $shortcut.Save()
    $createdLinks += $link
  }
  Verify-Install
  $completed = $true
} finally {
  if (-not $completed) {
    foreach ($link in $createdLinks) { Remove-Item -LiteralPath $link -Force -ErrorAction SilentlyContinue }
    if ($appCreated) { Remove-Item -LiteralPath $installRoot -Recurse -Force -ErrorAction SilentlyContinue }
  }
  if ($lockHeld) { Remove-Item -LiteralPath $lock -Recurse -Force -ErrorAction SilentlyContinue }
  if (Test-Path $staging) { Remove-Item $staging -Recurse -Force -ErrorAction SilentlyContinue }
}