#Requires -Version 5.1
<#
.SYNOPSIS
    Build, sign, and package Guardian Posse Offline Edition as a Windows NSIS .exe installer.

.DESCRIPTION
    Runs electron-builder --win nsis from the macos-app/ directory (which contains
    the shared Electron main process and electron-builder.json).  The output
    installer lands in dist/windows-app/.

    CODE-SIGNING NOTE
    -----------------
    Windows Defender SmartScreen and enterprise security products flag unsigned
    installers.  Microsoft requires an Extended Validation (EV) code-signing
    certificate issued by a Microsoft-approved CA (DigiCert, Sectigo, GlobalSign,
    etc.) to avoid the "Windows protected your PC" warning on first run and to
    achieve the "Publisher Verified" badge in SmartScreen reputation scoring.

    Standard OV (Organization Validation) certificates are no longer sufficient
    to bypass SmartScreen on first run for new publishers.  An EV certificate
    attached to a hardware security key (USB token) is the recommended path.

    Signing steps (do once before distributing):
      1. Purchase an EV code-signing certificate from a Microsoft-trusted CA.
         Typical providers: DigiCert, Sectigo, GlobalSign, SSL.com.
      2. The CA will courier a USB HSM token (e.g. SafeNet/eToken) pre-loaded
         with your private key and certificate.
      3. Install the token driver on the Windows build host.
      4. Install the Windows SDK (for signtool.exe):
           winget install Microsoft.WindowsSDK.10.0.22621
      5. Export the environment variables below and re-run this script.

    Required environment variables for signed builds:
      $env:WIN_CSC_LINK        — Path to the .pfx file exported from the HSM,
                                  OR the thumbprint of the cert in the Windows
                                  Certificate Store (for HSM-only workflows use
                                  signtool directly — see ADVANCED below).
      $env:WIN_CSC_KEY_PASSWORD — Password protecting the .pfx file.

    Alternative (HSM / hardware-token only, no .pfx export):
      If your CA or security policy prohibits exporting the private key,
      use the WIN_SIGN_CMD override (see ADVANCED section below).

    ADVANCED: Custom signtool command
    ----------------------------------
    Set $env:WIN_SIGN_CMD to a command template that electron-builder invokes
    per file.  The placeholder %FILE% is replaced with the file path:

      $env:WIN_SIGN_CMD = 'signtool.exe sign /tr http://timestamp.digicert.com /td sha256 /fd sha256 /sha1 <THUMBPRINT> "%FILE%"'

    This lets you sign using a certificate in the Windows Certificate Store
    (including HSM-backed ones) without exporting the private key.

    TIMESTAMPING
    ------------
    Always include a timestamp server (/tr or /t) so the signature remains valid
    after the certificate expires.  The example above uses DigiCert's RFC 3161
    timestamp server.  Other options:
      http://timestamp.sectigo.com
      http://timestamp.globalsign.com/scripts/timstamp.dll
      http://tsa.starfieldtech.com

.PARAMETER SkipSign
    Build the installer without signing.  SmartScreen will block launch on
    systems that haven't previously trusted the app.  Use only for local
    smoke-testing.

.PARAMETER OutputDir
    Directory for the built installer.  Defaults to dist/windows-app/ under
    the repo root.

.EXAMPLE
    # Unsigned smoke-test build:
    powershell -ExecutionPolicy Bypass -File scripts\offline\build-windows-app.ps1 -SkipSign

.EXAMPLE
    # Signed production build (with .pfx):
    $env:WIN_CSC_LINK = "C:\certs\kojie-ev.pfx"
    $env:WIN_CSC_KEY_PASSWORD = "correct-battery-horse-staple"
    powershell -ExecutionPolicy Bypass -File scripts\offline\build-windows-app.ps1
#>
[CmdletBinding()]
param(
    [switch]$SkipSign,
    [string]$OutputDir = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ── Helpers ───────────────────────────────────────────────────────────────────
function Write-Header([string]$msg) { Write-Host ""; Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Info([string]$msg)   { Write-Host "  -> $msg" }
function Write-Ok([string]$msg)     { Write-Host "  OK $msg" -ForegroundColor Green }
function Write-Warn([string]$msg)   { Write-Host "  !! $msg" -ForegroundColor Yellow }
function Abort([string]$msg)        { Write-Host "ERROR: $msg" -ForegroundColor Red; exit 1 }

# ── Paths ─────────────────────────────────────────────────────────────────────
$ScriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot    = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$ElectronDir = Join-Path $ScriptDir "macos-app"
$DefaultOut  = Join-Path $RepoRoot "dist\windows-app"
$DistDir     = if ($OutputDir) { $OutputDir } else { $DefaultOut }

# ── Banner ────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "Guardian Posse — Windows App Build" -ForegroundColor Magenta
Write-Host "Repo:     $RepoRoot"
Write-Host "Electron: $ElectronDir"
Write-Host "Output:   $DistDir"
Write-Host "Signed:   $(-not $SkipSign)"
Write-Host ""

# ── Prereq checks ─────────────────────────────────────────────────────────────
Write-Header "Checking prerequisites"

if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
    Abort "Node.js not found. Install Node.js 20+ from https://nodejs.org"
}
$nodeVer = node -e "console.log(process.versions.node.split('.')[0])"
if ([int]$nodeVer -lt 20) {
    Abort "Node.js 20+ required, found $(node -v)"
}
Write-Ok "Node $(node -v)"

if (-not (Get-Command "pnpm" -ErrorAction SilentlyContinue)) {
    Abort "pnpm not found. Run: corepack enable && corepack prepare pnpm@latest --activate"
}
Write-Ok "pnpm $(pnpm -v)"

if (-not (Test-Path $ElectronDir)) {
    Abort "Electron directory not found: $ElectronDir"
}

# ── Signing validation ────────────────────────────────────────────────────────
if (-not $SkipSign) {
    Write-Header "Validating signing configuration"

    $hasCustomCmd  = -not [string]::IsNullOrEmpty($env:WIN_SIGN_CMD)
    $hasCscLink    = -not [string]::IsNullOrEmpty($env:WIN_CSC_LINK)
    $hasCscPass    = -not [string]::IsNullOrEmpty($env:WIN_CSC_KEY_PASSWORD)

    if (-not $hasCustomCmd -and -not $hasCscLink) {
        Write-Warn "Neither WIN_CSC_LINK nor WIN_SIGN_CMD is set."
        Write-Warn "The installer will be built UNSIGNED."
        Write-Warn "Set -SkipSign to suppress this warning for local builds."
        Write-Warn "See the script header for signing instructions."
        $SkipSign = $true
    } elseif ($hasCscLink -and -not $hasCscPass) {
        Abort "WIN_CSC_LINK is set but WIN_CSC_KEY_PASSWORD is not.`nExport WIN_CSC_KEY_PASSWORD with the .pfx password."
    } elseif ($hasCscLink) {
        if (-not (Test-Path $env:WIN_CSC_LINK)) {
            Abort "WIN_CSC_LINK file not found: $env:WIN_CSC_LINK"
        }
        Write-Ok "Signing certificate: $env:WIN_CSC_LINK"
    } elseif ($hasCustomCmd) {
        Write-Ok "Custom sign command: $env:WIN_SIGN_CMD"
    }
}

# ── Step 1: App icon ─────────────────────────────────────────────────────────
Write-Header "1. App icon"

$iconPng = Join-Path $ElectronDir "assets\icon.png"
$iconIco = Join-Path $ElectronDir "assets\icon.ico"

if (-not (Test-Path $iconPng)) {
    Write-Warn "assets\icon.png not found — generating placeholder."
    Write-Warn "Replace scripts\offline\macos-app\assets\icon.png with a 1024×1024"
    Write-Warn "PNG of the Guardian Posse logo before distributing."
    # Generate a minimal placeholder PNG via Node.js
    node -e @"
const fs = require('fs'), path = require('path'), zlib = require('zlib');
function makeGrayPng(w, h) {
  const chunk = (tag, data) => {
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(require('zlib').crc32(Buffer.concat([tag, data])) >>> 0);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    return Buffer.concat([len, tag, data, crc]);
  };
  const ihdr = Buffer.from([0,0,4,0,0,0,4,0,8,2,0,0,0]);
  const raw = Buffer.concat(Array.from({length:h},()=>Buffer.concat([Buffer.from([0]),Buffer.from([30,30,46]).fill(0).map((_,i)=>([30,30,46])[i%3])])));
  const idat = zlib.deflateSync(Buffer.concat(Array.from({length:h},()=>Buffer.concat([Buffer.from([0]),Buffer.alloc(w*3,30)]))));
  fs.mkdirSync(path.dirname('$iconPng'.replace(/\\/g,'/')), {recursive:true});
  fs.writeFileSync('$iconPng'.replace(/\\/g,'/'), Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk(Buffer.from('IHDR'),Buffer.from([0,0,4,0,0,0,4,0,8,2,0,0,0])),chunk(Buffer.from('IDAT'),idat),chunk(Buffer.from('IEND'),Buffer.alloc(0))]));
}
makeGrayPng(1024,1024);
"@
}

if (-not (Test-Path $iconIco)) {
    Write-Warn "assets\icon.ico not found."
    Write-Warn "Provide a multi-resolution .ico file (16/32/48/64/128/256 px) for"
    Write-Warn "best results in Windows taskbar, Explorer, and the installer."
    Write-Warn "Online converters: https://www.icoconverter.com  or use ImageMagick:"
    Write-Warn "  magick convert icon.png -resize 256x256 icon.ico"
    Write-Warn "Continuing without .ico — electron-builder will attempt to generate one."
    # Remove the icon reference from the build command if .ico is absent
    $env:ELECTRON_BUILDER_SKIP_WIN_ICO = "1"
}

Write-Ok "Icon check done"

# ── Step 2: Install Electron deps ─────────────────────────────────────────────
Write-Header "2. Installing Electron dependencies"
Push-Location $ElectronDir
npm install --legacy-peer-deps
Pop-Location
Write-Ok "Dependencies installed"

# ── Step 3: Build NSIS installer ─────────────────────────────────────────────
Write-Header "3. Building NSIS installer (electron-builder)"
Write-Info "Bundling the full repo into the installer — this can take several minutes."

Push-Location $ElectronDir

# Point output to windows-app dist dir by overriding the directories.output
# field at runtime (electron-builder accepts env var EB_DIRECTORIES_OUTPUT).
$env:EB_DIRECTORIES_OUTPUT = $DistDir

if ($SkipSign) {
    Write-Warn "Building UNSIGNED installer (SmartScreen will warn on first run)."
    $env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
    npx electron-builder --win nsis --config electron-builder.json --publish never
} else {
    npx electron-builder --win nsis --config electron-builder.json --publish never
}

Pop-Location

# ── Done ──────────────────────────────────────────────────────────────────────
$exePath = Get-ChildItem -Path $DistDir -Filter "*.exe" -ErrorAction SilentlyContinue | Select-Object -First 1

Write-Host ""
Write-Host "Build complete." -ForegroundColor Green
Write-Host ""
if ($exePath) {
    Write-Host "  Installer: $($exePath.FullName)"
} else {
    Write-Host "  Installer: (check $DistDir for the .exe)"
}
Write-Host ""
Write-Host "Distribute the .exe — users double-click it, choose an install folder,"
Write-Host "and Guardian Posse appears in their Start Menu and on the Desktop."
Write-Host "On first launch the app runs the PowerShell setup wizard in a native"
Write-Host "progress window, then opens the browser automatically."

if ($SkipSign) {
    Write-Host ""
    Write-Warn "This installer is unsigned.  SmartScreen will show 'Windows protected your PC'"
    Write-Warn "on machines that have not previously trusted the app.  For distribution,"
    Write-Warn "re-run with an EV code-signing certificate (see script header for details)."
}
