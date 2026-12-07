#Requires -Version 5.1
<#
.SYNOPSIS
    One-time setup for the Guardian Posse Offline Local-Model Edition on Windows.

.DESCRIPTION
    Installs and configures PostgreSQL, Ollama, Node.js (if needed), and pnpm,
    then creates the database and writes .env.offline.

    Safe to re-run: every step checks for the thing it is about to create before
    creating it.

    Prerequisites: Windows 10 22H2 / Windows 11 / Windows Server 2019+.
    winget (App Installer) is included by default on those versions; if it is
    missing, Chocolatey is used as a fallback.

.PARAMETER Model
    Ollama model name to pull (default: llama3.1).

.PARAMETER DbName
    PostgreSQL database name to create (default: guardian_posse_local).

.PARAMETER NoModelPull
    Skip the Ollama model pull step (pull it later with: ollama pull <model>).

.PARAMETER UpdateUrl
    Re-detect the PostgreSQL transport (TCP or named pipe) and update only
    DATABASE_URL in .env.offline, then exit.  Nothing else is installed or
    changed.  Useful after a PostgreSQL major-version upgrade or when switching
    from TCP to named-pipe (or vice versa).  Alias: -Repair.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1

.PARAMETER DbUrl
    Override the auto-derived DATABASE_URL (e.g. remote host, non-standard port, second
    local cluster).  When supplied the value is written to .env.offline unconditionally
    and auto-detection is skipped.  If omitted on a re-run, an existing user-customised
    DATABASE_URL in .env.offline is preserved.

.PARAMETER Port
    HTTP port the app listens on (default: 8080).  When supplied the value is written to
    .env.offline unconditionally.  If omitted on a re-run, an existing user-customised
    PORT value is preserved.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 -Model llama3.2:3b

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 -DbUrl "postgresql://dbhost:5433/mydb"

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 -DbUrl "postgresql://dbhost:5433/mydb" -Port 9090

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1 -UpdateUrl
#>
[CmdletBinding()]
param(
    # NOTE: ?? (null-coalescing) requires PowerShell 7+; use if/else for PS 5.1 compat.
    [string]$Model  = $(if ($env:OFFLINE_MODEL)   { $env:OFFLINE_MODEL }   else { "llama3.1" }),
    [string]$DbName = $(if ($env:OFFLINE_DB_NAME) { $env:OFFLINE_DB_NAME } else { "guardian_posse_local" }),
    [string]$DbUrl  = "",
    [string]$Port   = "",
    [switch]$NoModelPull,
    [Alias("Repair")]
    [switch]$UpdateUrl
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ── Locate repo root ──────────────────────────────────────────────────────────
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$EnvFile   = Join-Path $RepoRoot ".env.offline"

$writeProbe = Join-Path $RepoRoot ".gp-write-probe"
try { Set-Content -LiteralPath $writeProbe -Value "ok" -ErrorAction Stop; Remove-Item -LiteralPath $writeProbe -Force }
catch {
    Write-Host "ERROR: Guardian Posse is installed in a folder this account cannot write to ($RepoRoot)." -ForegroundColor Red
    Write-Host "Uninstall it, then reinstall for the current user only (the default location is under AppData\Local\Programs)." -ForegroundColor Red
    exit 1
}

# ── Shared modules ────────────────────────────────────────────────────────────
# Get-DatabaseUrl: single source of truth for DATABASE_URL construction.
# Also dot-sourced by test-install-windows-pure.ps1 so the two never drift.
. (Join-Path $ScriptDir "Get-DatabaseUrl.ps1")
. (Join-Path $ScriptDir "GpToolchainPath.ps1")
Initialize-GpPath

# ── Helpers ───────────────────────────────────────────────────────────────────
function Write-Header([string]$msg) {
    Write-Host ""
    Write-Host "==> $msg" -ForegroundColor Cyan
}
function Write-Info([string]$msg)   { Write-Host "  -> $msg" -ForegroundColor White }
function Write-Ok([string]$msg)     { Write-Host "  OK $msg" -ForegroundColor Green }
function Write-Warn([string]$msg)   { Write-Host "  !! $msg" -ForegroundColor Yellow }
function Abort([string]$msg) {
    Write-Host "ERROR: $msg" -ForegroundColor Red
    exit 1
}

function Test-Command([string]$Name) {
    return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

# Set-EnvVar KEY VALUE
#   If KEY already exists in the file, update its value in place.
#   If KEY is absent, append it.  All other lines are untouched.
#
#   Aborts with a clear error when the file exists but is not writable
#   (read-only attribute set, ACL restriction, etc.) so that the caller
#   never sees a silent no-op followed by a misleading "updated" message.
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — The core env-write logic below (match regex, replace regex,
# Set-Content -NoNewline, Add-Content) MUST stay identical to
# Set-EnvVarInFile in test-install-windows-pure.ps1.
# scripts/post-merge.sh enforces this automatically.
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC-MARKER-BEGIN: set-env-var-win (core: keep in sync with Set-EnvVarInFile in test-install-windows-pure.ps1)
function Set-EnvVar([string]$Key, [string]$Value) {
    if (Test-Path $EnvFile) {
        # Detect read-only / non-writable before attempting any write so the
        # error message names the real cause rather than surfacing a raw
        # IOException from Set-Content / Add-Content.
        $fileInfo = Get-Item $EnvFile
        if ($fileInfo.IsReadOnly) {
            Abort ".env.offline is read-only and cannot be updated.`nClear the read-only attribute and re-run:`n  attrib -R `"$EnvFile`"`nOr right-click the file → Properties → uncheck 'Read-only'."
        }
        $content = Get-Content $EnvFile -Raw
        if ($content -match "(?m)^$([regex]::Escape($Key))=") {
            $content = $content -replace "(?m)^$([regex]::Escape($Key))=.*", "$Key=$Value"
            try {
                Set-Content -Path $EnvFile -Value $content -NoNewline -ErrorAction Stop
            } catch {
                Abort "Failed to write '$Key' to .env.offline: $_`nCheck file permissions and try again."
            }
        } else {
            try {
                Add-Content -Path $EnvFile -Value "$Key=$Value" -ErrorAction Stop
            } catch {
                Abort "Failed to append '$Key' to .env.offline: $_`nCheck file permissions and try again."
            }
        }
    }
}
# SYNC-MARKER-END: set-env-var-win

# Detect-DatabaseUrl
#   Probes TCP and named-pipe transports and returns the appropriate
#   connection string for $DbName.  Prints warnings on failure.
function Detect-DatabaseUrl([string]$DbName) {
    $TcpReachable = $false
    try {
        pg_isready -h localhost -p 5432 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $TcpReachable = $true }
    } catch {}

    $PipeReachable = $false
    if (-not $TcpReachable) {
        try {
            pg_isready -h . 2>$null | Out-Null
            if ($LASTEXITCODE -eq 0) { $PipeReachable = $true }
        } catch {}
    }

    if (-not $TcpReachable -and $PipeReachable) {
        Write-Info "PostgreSQL reachable via Windows named pipe — using pipe connection string."
    } elseif (-not $TcpReachable -and -not $PipeReachable) {
        Write-Warn "Could not confirm PostgreSQL transport (TCP or named pipe) — defaulting to TCP."
        Write-Warn "If the app fails to connect, edit DATABASE_URL in $EnvFile manually."
    }

    # URL building delegated to the shared module so Detect-DatabaseUrl and
    # test-install-windows-pure.ps1 both exercise exactly the same code path.
    return Get-DatabaseUrl -DbName $DbName -TcpReachable $TcpReachable -PipeReachable $PipeReachable
}

# ── Package manager selection ─────────────────────────────────────────────────
# Prefer winget (built in on Windows 10 22H2+); fall back to Chocolatey.
function Get-PkgManager {
    if (Test-Command "winget") { return "winget" }
    if (Test-Command "choco")  { return "choco"  }
    return $null
}

function Install-ViaWinget([string]$Id, [string]$DisplayName) {
    Write-Info "Installing $DisplayName via winget..."
    winget install --id $Id --silent --accept-source-agreements --accept-package-agreements
}

function Install-ViaChoco([string]$Pkg, [string]$DisplayName) {
    Write-Info "Installing $DisplayName via Chocolatey..."
    choco install $Pkg -y --no-progress
}

function Ensure-Chocolatey {
    if (-not (Test-Command "choco")) {
        Write-Info "Installing Chocolatey (winget unavailable)..."
        Set-ExecutionPolicy Bypass -Scope Process -Force
        [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072
        Invoke-Expression ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))
        # Reload PATH so choco is visible
        $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                    [System.Environment]::GetEnvironmentVariable("PATH", "User")
    }
}

# ── Banner ────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "Guardian Posse — Offline Edition installer (Windows)" -ForegroundColor Magenta
Write-Host "Repo: $RepoRoot"
Write-Host "DB:   $DbName"
Write-Host "LLM:  $Model"
if ($DbUrl) { Write-Host "DbUrl override: $DbUrl" }
if ($Port)  { Write-Host "Port override:  $Port"  }
Write-Host ""

# ── -UpdateUrl / -Repair early exit ──────────────────────────────────────────
# Re-detect the PostgreSQL transport and write DATABASE_URL unconditionally,
# then exit.  Nothing else is installed or changed.  Mirrors --update-url in
# install.sh — use after a PostgreSQL major-version upgrade or transport switch.
if ($UpdateUrl) {
    Write-Header "Updating DATABASE_URL (-UpdateUrl)"

    if (-not (Test-Path $EnvFile)) {
        Abort ".env.offline not found at $EnvFile`nRun install-windows.ps1 without -UpdateUrl first to perform the initial setup."
    }

    $NewDatabaseUrl = Detect-DatabaseUrl -DbName $DbName
    Set-EnvVar "DATABASE_URL" "`"$NewDatabaseUrl`""

    $redacted = $NewDatabaseUrl -replace '(?<=://)([^@]+)@', '***@'
    Write-Ok "DATABASE_URL updated to '$redacted' (-UpdateUrl)"
    Write-Host ""
    Write-Host "DATABASE_URL updated. Restart the app to pick up the new value." -ForegroundColor Green
    Write-Host ""
    Write-Host "To start Guardian Posse:"
    Write-Host "  powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1"
    exit 0
}

# ── 1. Node.js + pnpm ─────────────────────────────────────────────────────────
Write-Header "1. Node.js and pnpm"

if (-not (Test-Command "node")) {
    Write-Info "Node.js not found - installing pinned Node.js $($script:GpNodeVersion) for this user ..."
    try { Install-GpNode } catch { Abort "Node.js could not be installed: $($_.Exception.Message)`nCheck the network connection and re-run." }
    Initialize-GpPath
}

$nodeVer = node -e "console.log(process.versions.node.split('.')[0])" 2>$null
if ([int]$nodeVer -lt 20) {
    Abort "Node.js 20+ required, found $(node -v). Upgrade Node.js and re-run."
}
Write-Ok "Node $(node -v)"

$PnpmVersion = "10.26.1"
$pnpmCurrent = if (Test-Command "pnpm") { ((pnpm -v 2>$null) | Out-String).Trim() } else { "" }
if ($pnpmCurrent -ne $PnpmVersion) {
    # Pinned, user-scoped pnpm: no global install, no Corepack activation, no @latest.
    $PnpmToolRoot = Join-Path $env:LOCALAPPDATA "GuardianPosse\toolchains\pnpm-$PnpmVersion"
    $PnpmBin = Join-Path $PnpmToolRoot "node_modules\.bin"
    if (-not (Test-Path (Join-Path $PnpmBin "pnpm.cmd"))) {
        Write-Info "Installing pinned pnpm $PnpmVersion in $PnpmToolRoot ..."
        npm install --prefix $PnpmToolRoot --ignore-scripts --no-audit --no-fund --package-lock=false "pnpm@$PnpmVersion"
        if ($LASTEXITCODE -ne 0) { Abort "Pinned pnpm $PnpmVersion could not be installed. Check the network connection and re-run." }
    }
    $env:PATH = "$PnpmBin;$env:PATH"
}
$pnpmSelected = ((pnpm -v 2>$null) | Out-String).Trim()
if ($pnpmSelected -ne $PnpmVersion) {
    Abort "pnpm $PnpmVersion required (found '$pnpmSelected')."
}
Write-Ok "pnpm $(pnpm -v)"

# ── 2. PostgreSQL ─────────────────────────────────────────────────────────────
Write-Header "2. PostgreSQL"

$pgInstalled = (Test-Command "psql") -and (Test-Command "pg_isready")
$pgUserScoped = $false
if (-not $pgInstalled) {
    Write-Info "PostgreSQL not found - installing pinned PostgreSQL $($script:GpPgVersion) for this user ..."
    try {
        Install-GpPostgres
        Initialize-GpPath
        Start-GpPostgres
    } catch { Abort "PostgreSQL could not be set up: $($_.Exception.Message)" }
    $pgUserScoped = $true
    Write-Ok "PostgreSQL ready ($(psql --version))"
} else {
    if (Test-Path -LiteralPath (Join-Path (Get-GpPgData) "PG_VERSION")) {
        try { Start-GpPostgres } catch { Abort "PostgreSQL could not be started: $($_.Exception.Message)" }
        $pgUserScoped = $true
    }
    Write-Ok "PostgreSQL already installed ($(psql --version))"
}

# Start the Windows service (name varies by installer and version)
$pgServiceNames = @("postgresql-x64-17", "postgresql-x64-16", "postgresql-x64-15", "postgresql-x64-14", "postgresql", "PostgreSQL")
$pgStarted = $pgUserScoped
foreach ($svc in $pgServiceNames) {
    if ($pgUserScoped) { break }
    $svcObj = Get-Service -Name $svc -ErrorAction SilentlyContinue
    if ($svcObj) {
        if ($svcObj.Status -ne "Running") {
            Write-Info "Starting service '$svc'..."
            Start-Service -Name $svc -ErrorAction SilentlyContinue
        }
        $pgStarted = $true
        break
    }
}
if (-not $pgStarted) {
    Write-Warn "Could not find a PostgreSQL Windows service. PostgreSQL may need to be started manually."
}

Write-Info "Waiting for PostgreSQL to accept connections..."
$pgReady = $false
for ($i = 1; $i -le 20; $i++) {
    $out = pg_isready 2>&1
    if ($LASTEXITCODE -eq 0) { $pgReady = $true; break }
    Start-Sleep -Seconds 1
}
if (-not $pgReady) {
    Write-Warn "PostgreSQL did not report ready after 20 s — continuing, but the createdb step below may fail."
}

# Create the database (the Windows installer creates a 'postgres' superuser by
# default; try the current Windows user first, then fall back to -U postgres).
$dbExists = $false
try {
    $dbs = psql -U $env:USERNAME -lqt 2>$null
    if ($dbs -match [regex]::Escape($DbName)) { $dbExists = $true }
} catch {}
if (-not $dbExists) {
    try {
        $dbs = psql -U postgres -lqt 2>$null
        if ($dbs -match [regex]::Escape($DbName)) { $dbExists = $true }
    } catch {}
}

if ($dbExists) {
    Write-Ok "Database '$DbName' already exists"
} else {
    Write-Info "Creating database '$DbName'..."
    $created = $false
    try { createdb -U $env:USERNAME $DbName 2>$null; $created = $true } catch {}
    if (-not $created) {
        try { createdb -U postgres $DbName 2>$null; $created = $true } catch {}
    }
    if (-not $created) {
        Abort "Failed to create database '$DbName'.`nCreate it manually:`n  createdb -U postgres $DbName"
    }
    Write-Ok "Database '$DbName' created"
}

# Derive the correct DATABASE_URL based on how PostgreSQL is reachable.
# Detect-DatabaseUrl (defined in the helpers section above) probes TCP then
# named pipe via Get-DatabaseUrl (shared module) and returns the connection string.
$DatabaseUrl = Detect-DatabaseUrl -DbName $DbName

# If -DbUrl was supplied, it takes precedence over whatever was auto-detected.
if ($DbUrl) {
    Write-Info "-DbUrl supplied — using '$DbUrl' (auto-detection overridden)"
    $DatabaseUrl = $DbUrl
}

# ── 3. Ollama ─────────────────────────────────────────────────────────────────
Write-Header "3. Local model runtime (Ollama)"

if (-not (Test-Command "ollama")) {
    $pm = Get-PkgManager
    if ($pm -eq "winget") {
        Install-ViaWinget "Ollama.Ollama" "Ollama"
    } elseif ($pm -eq "choco") {
        Ensure-Chocolatey
        Install-ViaChoco "ollama" "Ollama"
    } else {
        Write-Info "Downloading Ollama installer from ollama.com..."
        $ollamaInstaller = Join-Path $env:TEMP "OllamaSetup.exe"
        Invoke-WebRequest "https://ollama.com/download/OllamaSetup.exe" -OutFile $ollamaInstaller
        Start-Process -FilePath $ollamaInstaller -ArgumentList "/S" -Wait
        Remove-Item $ollamaInstaller -ErrorAction SilentlyContinue
    }
    $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                [System.Environment]::GetEnvironmentVariable("PATH", "User")
    # Common Ollama install location
    $ollamaPath = "$env:LOCALAPPDATA\Programs\Ollama"
    if (Test-Path $ollamaPath) { $env:PATH = "$ollamaPath;$env:PATH" }
} else {
    Write-Ok "Ollama already installed"
}

# Start Ollama (it registers itself as a background tray app / service on Windows)
Write-Info "Starting Ollama..."
$ollamaRunning = $false
try {
    $resp = Invoke-WebRequest "http://localhost:11434/api/version" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
    $ollamaRunning = $true
} catch {}

if (-not $ollamaRunning) {
    $ollamaExe = Get-Command "ollama" -ErrorAction SilentlyContinue
    if ($ollamaExe) {
        Start-Process -FilePath $ollamaExe.Source -ArgumentList "serve" `
            -WindowStyle Hidden -RedirectStandardOutput "$env:TEMP\ollama-offline-edition.log" `
            -ErrorAction SilentlyContinue
    }
    Write-Info "Waiting for Ollama to come up..."
    for ($i = 1; $i -le 20; $i++) {
        Start-Sleep -Seconds 1
        try {
            Invoke-WebRequest "http://localhost:11434/api/version" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop | Out-Null
            $ollamaRunning = $true; break
        } catch {}
    }
    if (-not $ollamaRunning) {
        Write-Warn "Ollama did not respond after 20 s. You may need to start it manually before launching the app."
    }
}

if (-not $NoModelPull) {
    $modelPresent = $false
    try {
        $list = ollama list 2>$null
        if ($list -match [regex]::Escape($Model.Split(":")[0])) { $modelPresent = $true }
    } catch {}

    if ($modelPresent) {
        Write-Ok "Model '$Model' already pulled"
    } else {
        Write-Info "Pulling model '$Model' (may take several minutes on first run)..."
        Write-Info "See docs/offline-edition/MODEL_GUIDANCE.md for sizing options."
        try {
            ollama pull $Model
            Write-Ok "Model '$Model' pulled"
        } catch {
            Write-Warn "Model pull failed or was interrupted. Pull it later with: ollama pull $Model"
        }
    }
}

# ── 4. .env.offline ───────────────────────────────────────────────────────────
Write-Header "4. Env file"

function Get-EnvVar([string]$Key) {
    if (Test-Path $EnvFile) {
        $content = Get-Content $EnvFile -Raw
        if ($content -match "(?m)^$([regex]::Escape($Key))=`"?([^`"\r\n]*)`"?") {
            return $Matches[1].Trim()
        }
    }
    return $null
}

# Resolve the effective port: flag wins, then default 8080.
$EffectivePort = if ($Port) { $Port } else { "8080" }

if (-not (Test-Path $EnvFile)) {
    $timestamp = (Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ")
    @"
# Created by scripts\offline\install-windows.ps1 on $timestamp.
# Loaded automatically by scripts\offline\start-windows.ps1.
# Hand-edit to customise (e.g. point AI_LOCAL_BASE_URL at LM Studio).
# Re-running install-windows.ps1 will UPDATE the managed keys below but will
# NOT remove SESSION_SECRET or any other key you have added.
DATABASE_URL="$DatabaseUrl"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=$Model
PORT=$EffectivePort
# Set a strong random secret before exposing this instance to a network.
# Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
"@ | ForEach-Object { [System.IO.File]::WriteAllText($EnvFile, $_, (New-Object System.Text.UTF8Encoding($false))) }
    Write-Ok "Created $EnvFile"
} else {
    # DATABASE_URL: always update when -DbUrl was supplied; otherwise only update
    # if the stored value still matches the auto-derived URL (preserve user edits).
    if ($DbUrl) {
        Set-EnvVar "DATABASE_URL" "`"$DatabaseUrl`""
        Write-Ok "DATABASE_URL updated to '$DatabaseUrl' (-DbUrl flag)"
    } else {
        $storedDbUrl = Get-EnvVar "DATABASE_URL"
        # $DatabaseUrl holds the auto-derived value (no -DbUrl flag was given).
        if ($null -eq $storedDbUrl -or $storedDbUrl -eq $DatabaseUrl) {
            Set-EnvVar "DATABASE_URL" "`"$DatabaseUrl`""
        } else {
            # Redact any user:password@ component before printing so credentials
            # are not echoed to the console or captured in terminal history.
            $redactedStored  = $storedDbUrl  -replace '(?<=://)([^@]+)@', '***@'
            $redactedDerived = $DatabaseUrl  -replace '(?<=://)([^@]+)@', '***@'
            Write-Info "DATABASE_URL already customised ('$redactedStored') — keeping your value"
            Write-Info "  (auto-derived default would be '$redactedDerived')"
            Write-Info "  To update to a specific value, re-run with: -DbUrl <url>"
        }
    }
    Set-EnvVar "AI_PROVIDER_DEFAULT" "local"
    # PORT: always update when -Port was supplied; otherwise only update if still
    # at the default (8080) so user customisations are preserved.
    if ($Port) {
        Set-EnvVar "PORT" $EffectivePort
        Write-Info "PORT updated to '$EffectivePort' (-Port flag)"
    } else {
        $storedPort = Get-EnvVar "PORT"
        if ($null -eq $storedPort -or $storedPort -eq "8080") {
            Set-EnvVar "PORT" "8080"
        } else {
            Write-Info "PORT already customised ('$storedPort') — keeping your value"
            Write-Info "  To override, re-run with: -Port <number>"
        }
    }
    Write-Ok "Updated managed keys in existing $EnvFile (user keys preserved)"
}

# ── 5. Install workspace dependencies ─────────────────────────────────────────
Write-Header "5. Installing workspace dependencies"
Push-Location $RepoRoot
pnpm install --frozen-lockfile --ignore-scripts --config.ignore-pnpmfile=true
if ($LASTEXITCODE -ne 0) {
    Pop-Location
    Abort "Dependency install failed against the frozen lockfile. Nothing was changed in the database; do not enable dependency hooks."
}
pnpm --config.ignore-pnpmfile=true --filter "@workspace/api-server" exec esbuild --version
if ($LASTEXITCODE -ne 0) {
    Pop-Location
    Abort "The qualified native esbuild binary is unavailable. Stopping before the database step."
}
Pop-Location

# ── 6. Push database schema ───────────────────────────────────────────────────
Write-Header "6. Applying database schema"
# Load env vars from .env.offline so the db push sees DATABASE_URL
Get-Content $EnvFile | Where-Object { $_ -match "^[A-Z_]+=.+" -and $_ -notmatch "^#" } | ForEach-Object {
    $parts = $_ -split "=", 2
    $k = $parts[0].Trim()
    $v = $parts[1].Trim().Trim('"')
    [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
}

Push-Location $RepoRoot
pnpm --filter "@workspace/db" run push
$pushExit = $LASTEXITCODE
Pop-Location
if ($pushExit -ne 0) {
    Abort "The database schema could not be applied (exit $pushExit). See the output above; setup stopped before writing the readiness receipt."
}

# ── 7. Installation readiness receipt ─────────────────────────────────────────
# Installation configures dependencies but does not start the complete runtime.
# Deliberately record NOT_READY; start-windows.ps1 replaces this only after its
# bounded live readiness gate succeeds.
Write-Header "7. Writing installation readiness receipt"
$ReceiptPath = if ($env:GP_INSTALLATION_RECEIPT_PATH) {
    $env:GP_INSTALLATION_RECEIPT_PATH
} else {
    Join-Path $RepoRoot ".guardian-posse\installation-readiness.json"
}
$ReceiptConfig = Join-Path $env:TEMP ("gp-offline-install-receipt-{0}.json" -f $PID)
try {
    $ReleaseVersion = "source-tree"
    if ((Test-Path -LiteralPath (Join-Path $RepoRoot ".git")) -and (Test-Command "git")) {
        $gitVersion = $null
        try { $gitVersion = git -C $RepoRoot describe --tags --always 2>$null } catch {}
        if ($LASTEXITCODE -eq 0 -and $gitVersion) { $ReleaseVersion = $gitVersion.Trim() }
    }
    $BundleDigest = "unavailable"
    $lockFile = Join-Path $RepoRoot "pnpm-lock.yaml"
    if (Test-Path $lockFile) {
        $BundleDigest = "sha256:" + (Get-FileHash -Path $lockFile -Algorithm SHA256).Hash.ToLowerInvariant()
    }
    $TargetArchitecture = (node -p "process.platform + '/' + process.arch" 2>$null).Trim()
    if (-not $TargetArchitecture) { $TargetArchitecture = "win32/unknown" }
    $PgReady = $false
    try { pg_isready 2>$null | Out-Null; if ($LASTEXITCODE -eq 0) { $PgReady = $true } } catch {}
    $OllamaReady = $false
    try { Invoke-WebRequest "http://localhost:11434/api/version" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop | Out-Null; $OllamaReady = $true } catch {}
    $ModelReady = $false
    try { if ((ollama list 2>$null) -match [regex]::Escape($Model.Split(":")[0])) { $ModelReady = $true } } catch {}
    $GovReady = Test-Path (Join-Path $RepoRoot ".nucleus\state\governed-compression-manifest.json")
    $receiptConfigObject = @{
        installer = "offline-install-windows"; releaseVersion = $ReleaseVersion; bundleDigest = $BundleDigest
        targetArchitecture = $TargetArchitecture
        componentVersions = @{ node = (node -v 2>$null).Trim(); pnpm = (pnpm -v 2>$null).Trim(); postgresql = (psql --version 2>$null).Trim(); ollama = (ollama --version 2>$null).Trim(); model = $Model }
        dependencies = @(
            @{ name = "node"; required = $true; present = (Test-Command "node"); version = (node -v 2>$null).Trim() },
            @{ name = "pnpm"; required = $true; present = (Test-Command "pnpm"); version = (pnpm -v 2>$null).Trim() },
            @{ name = "postgresql"; required = $true; present = $PgReady; version = (psql --version 2>$null).Trim() },
            @{ name = "ollama"; required = $true; present = $OllamaReady; version = (ollama --version 2>$null).Trim() }
        )
        readiness = @{
            api = @{ required = $true; ready = $false; detail = "Configured but not launched; start-windows.ps1 performs the live API check." }
            postgresql = @{ required = $true; ready = $PgReady; detail = "Local PostgreSQL readiness probe." }
            nucleusEncoder = @{ required = $true; ready = $false; detail = "Configured but not launched." }
            nucleusDecoder = @{ required = $true; ready = $false; detail = "Configured but not launched." }
            ollama = @{ required = $true; ready = $OllamaReady; detail = "Ollama local version endpoint." }
            model = @{ required = $true; ready = $ModelReady; detail = "Configured model is present locally." }
            govRnd = @{ required = $true; ready = [bool]$GovReady; detail = "Governed local runtime manifest exists." }
            auditStorage = @{ required = $true; ready = $false; detail = "Database schema is applied, but runtime audit readiness has not been probed." }
            webSurfaces = @{ required = $true; ready = $false; detail = "Web surfaces are installed but not launched." }
        }
    }
    [System.IO.File]::WriteAllText($ReceiptConfig, ($receiptConfigObject | ConvertTo-Json -Depth 8), (New-Object System.Text.UTF8Encoding($false)))
    node (Join-Path $ScriptDir "installation-receipt.mjs") write --config $ReceiptConfig --output $ReceiptPath | Out-Null
    if ($LASTEXITCODE -ne 0) { Abort "Installation receipt could not be written: $ReceiptPath" }
    node (Join-Path $ScriptDir "verify-installation-receipt.mjs") verify --file $ReceiptPath --expected-architecture $TargetArchitecture | Out-Null
    # Exit 2 is the expected NOT_READY status; any other nonzero result means
    # the receipt is malformed or tampered with.
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 2) { Abort "Installation receipt verification failed: $ReceiptPath" }
    Write-Ok "NOT_READY receipt written and verified: $ReceiptPath"
} finally {
    Remove-Item $ReceiptConfig -Force -ErrorAction SilentlyContinue
}

# ── Done ──────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "Setup complete." -ForegroundColor Green
Write-Host ""
Write-Host "To start Guardian Posse:"
Write-Host "  powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1"
Write-Host ""
Write-Host "Or just launch the Guardian Posse app if you installed the .exe."
