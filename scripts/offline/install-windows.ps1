#Requires -Version 5.1
<#
.SYNOPSIS
    One-time setup for the Guardian Posse Offline Local-Model Edition on Windows.

.DESCRIPTION
    Prepares dependencies and .env.offline on Windows x64. Uses the toolchain
    policy in package.json and an existing winget or Chocolatey installation.
    No downloaded bootstrap scripts or unverified executables are executed.
    Database creation/schema application requires -ApplySchema and an exact
    -ConfirmDatabaseName. Existing populated databases additionally require a
    nonempty -DatabaseBackup file and -BackupVerified (operator recovery check).
    Setup writes NOT_READY; managed startup remains blocked pending qualification.

.PARAMETER Model
    Ollama model name to pull (default: llama3.1).

.PARAMETER DbName
    PostgreSQL database name to create (default: guardian_posse_local).

.PARAMETER NoModelPull
    Skip the Ollama model pull step (pull it later with: ollama pull <model>).

.PARAMETER UpdateUrl
    Verify an explicitly supplied replacement -DbUrl against PostgreSQL and
    update only DATABASE_URL, then exit. No package or schema changes.
    Existing credentials and custom targets are never guessed or discarded.

.EXAMPLE
    powershell -NoProfile -File scripts\offline\install-windows.ps1 -ApplySchema -ConfirmDatabaseName guardian_posse_local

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
    powershell -NoProfile -File scripts\offline\install-windows.ps1 -Model llama3.2:3b -ApplySchema -ConfirmDatabaseName guardian_posse_local

.EXAMPLE
    powershell -NoProfile -File scripts\offline\install-windows.ps1 -DbUrl $ApprovedDatabaseUrl

.EXAMPLE
    powershell -NoProfile -File scripts\offline\install-windows.ps1 -DbUrl $ApprovedDatabaseUrl -Port 9090

.EXAMPLE
    powershell -NoProfile -File scripts\offline\install-windows.ps1 -UpdateUrl -DbUrl $ApprovedDatabaseUrl

.PARAMETER DbUser
    Existing PostgreSQL role for a new local configuration (default postgres).
    Its password is requested without echo. No role or privileges are invented.

.PARAMETER ApplySchema
    Explicitly authorize database schema preparation/application. Omitted:
    authenticate to an existing target only; do not create a database.

.PARAMETER ConfirmDatabaseName
    Exact target database name required with -ApplySchema.

.PARAMETER DatabaseBackup
    Nonempty local backup file required before changing a populated database.

.PARAMETER BackupVerified
    Attest that you separately verified database recovery from the backup.
    The installer does not perform or certify that recovery test.
#>
[CmdletBinding()]
param(
    # NOTE: ?? (null-coalescing) requires PowerShell 7+; use if/else for PS 5.1 compat.
    [string]$Model  = $(if ($env:OFFLINE_MODEL)   { $env:OFFLINE_MODEL }   else { "llama3.1" }),
    [string]$DbName = $(if ($env:OFFLINE_DB_NAME) { $env:OFFLINE_DB_NAME } else { "guardian_posse_local" }),
    [string]$DbUrl  = "",
    [string]$Port   = "",
    [switch]$NoModelPull,
    [string]$DbUser = "postgres",
    [switch]$ApplySchema,
    [string]$ConfirmDatabaseName = "",
    [string]$DatabaseBackup = "",
    [switch]$BackupVerified,
    [Alias("Repair")]
    [switch]$UpdateUrl
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ── Locate repo root ──────────────────────────────────────────────────────────
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$EnvFile   = Join-Path $RepoRoot ".env.offline"

# ── Shared modules ────────────────────────────────────────────────────────────
# Get-DatabaseUrl: single source of truth for DATABASE_URL construction.
# Also dot-sourced by test-install-windows-pure.ps1 so the two never drift.
. (Join-Path $ScriptDir "Get-DatabaseUrl.ps1")
. (Join-Path $ScriptDir "windows-install-common.ps1")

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

# The tests call the same writer, not a copied implementation.
# SYNC-MARKER-BEGIN: set-env-var-win
function Set-EnvVar([string]$Key, [string]$Value) {
    Set-InstallEnv $EnvFile $Key $Value
}
# SYNC-MARKER-END: set-env-var-win

function Detect-DatabaseUrl([string]$DbName) {
    $TcpReachable = $false
    try {
        pg_isready -h localhost -p 5432 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $TcpReachable = $true }
    } catch {}

    return Get-DatabaseUrl -DbName $DbName -TcpReachable $TcpReachable -DbUser $DbUser
}

# ── Package manager selection ─────────────────────────────────────────────────
# Prefer winget (built in on Windows 10 22H2+); fall back to Chocolatey.
function Get-PkgManager {
    if (Test-Command "winget") { return "winget" }
    if (Test-Command "choco")  { return "choco"  }
    return $null
}

function Install-ViaWinget([string]$Id, [string]$DisplayName) {
    Assert-InstallAdministrator
    Write-Info "Installing $DisplayName via winget..."
    $installMode = if ($Id.StartsWith("PostgreSQL.")) { "--interactive" } else { "--silent" }
    Invoke-InstallNative "winget" @("install", "--id", $Id, "--exact", "--source", "winget", $installMode,
        "--accept-source-agreements", "--accept-package-agreements") $DisplayName
}

function Install-ViaChoco([string]$Pkg, [string]$DisplayName) {
    Assert-InstallAdministrator
    Write-Info "Installing $DisplayName via Chocolatey..."
    Invoke-InstallNative "choco" @("install", $Pkg, "-y", "--no-progress") $DisplayName
}

function Refresh-InstallPath {
    $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                [System.Environment]::GetEnvironmentVariable("PATH", "User")
}

Assert-InstallWindows
if ($DbName -notmatch '^[a-zA-Z_][a-zA-Z0-9_]{0,62}$') { Abort "Use a simple PostgreSQL database name (maximum 63 characters)." }
if ($Model -notmatch '^[a-zA-Z0-9][a-zA-Z0-9_.:/-]*$') { Abort "Invalid Ollama model name." }
if ($Port) { $null = Get-InstallPort $Port }
if ($DbUrl -match '[\r\n\0"]') { Abort "Invalid single-line database URL." }
if ($ApplySchema -and -not $ConfirmDatabaseName) { Abort "-ApplySchema requires -ConfirmDatabaseName with the exact target name." }
if (Test-Path -LiteralPath $EnvFile) {
    if ((Get-Item -LiteralPath $EnvFile -Force).IsReadOnly) { Abort ".env.offline is read-only; no changes made." }
}
$StoredDatabaseUrl = Get-InstallEnv $EnvFile "DATABASE_URL"
$DatabaseUrl = if ($DbUrl) { $DbUrl } else { $StoredDatabaseUrl }
$UseLocalDatabase = [string]::IsNullOrEmpty($DatabaseUrl)
$EffectivePort = if ($Port) { $Port } else { Get-InstallEnv $EnvFile "PORT" }
if (-not $EffectivePort) { $EffectivePort = "8080" }
$null = Get-InstallPort $EffectivePort
$ExistingModel = Get-InstallEnv $EnvFile "AI_LOCAL_MODEL"
$ModelWasSupplied = $PSBoundParameters.ContainsKey("Model")
if (-not $ModelWasSupplied -and $ExistingModel) { $Model = $ExistingModel }
if ($Model -notmatch '^[a-zA-Z0-9][a-zA-Z0-9_.:/-]*$') { Abort "Invalid configured Ollama model name." }
$policy = Get-Content (Join-Path $RepoRoot "package.json") -Raw | ConvertFrom-Json
$RequiredPnpm = [string]$policy.engines.pnpm
if ($policy.engines.node -notmatch '^>=(\d+\.\d+\.\d+) <(\d+)$') { Abort "Unsupported workspace Node policy." }
$RequiredNode = [version]$Matches[1]
$NodeCeiling = [int]$Matches[2]

# ── Banner ────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "Guardian Posse - Offline Edition installer (Windows)" -ForegroundColor Magenta
Write-Host "Repo: $RepoRoot"
Write-Host "DB:   $DbName"
Write-Host "LLM:  $Model"
if ($DatabaseUrl) { Write-Host "Database target: configured (URL withheld)" }
if ($Port)  { Write-Host "Port override:  $Port"  }
Write-Host ""

# ── -UpdateUrl / -Repair early exit ──────────────────────────────────────────
# Repair is an explicit read-only connection test followed by one env update.
if ($UpdateUrl) {
    Write-Header "Updating DATABASE_URL (-UpdateUrl)"

    if (-not (Test-Path $EnvFile)) {
        Abort ".env.offline not found at $EnvFile`nRun install-windows.ps1 without -UpdateUrl first to perform the initial setup."
    }

    if (-not $DbUrl) { Abort "-UpdateUrl requires an explicit -DbUrl; the existing target and credentials are preserved." }
    $previousDatabaseUrl = $env:DATABASE_URL
    try {
        $env:DATABASE_URL = $DbUrl
        Invoke-InstallNative "node" @((Join-Path $ScriptDir "windows-install-database.mjs"), "verify") "Database connection verification"
    } finally { $env:DATABASE_URL = $previousDatabaseUrl }
    Set-EnvVar "DATABASE_URL" "`"$DbUrl`""
    Write-Ok "DATABASE_URL verified and updated (URL withheld). Managed startup remains blocked."
    exit 0
}

# ── 1. Node.js + pnpm ─────────────────────────────────────────────────────────
Write-Header "1. Node.js and pnpm"

if (-not (Test-Command "node")) {
    $pm = Get-PkgManager
    if ($pm -eq "winget") {
        Assert-InstallAdministrator
        Invoke-InstallNative "winget" @("install", "--id", "OpenJS.NodeJS.LTS", "--exact", "--source", "winget",
            "--version", "$RequiredNode", "--silent", "--accept-source-agreements", "--accept-package-agreements") "Pinned Node installation"
    } elseif ($pm -eq "choco") {
        Assert-InstallAdministrator
        Invoke-InstallNative "choco" @("install", "nodejs-lts", "--version=$RequiredNode", "-y", "--no-progress") "Pinned Node installation"
    } else {
        Abort "Install workspace-compatible Node $RequiredNode (major below $NodeCeiling) using approved vendor media, then re-run."
    }
    # Refresh PATH after install
    $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                [System.Environment]::GetEnvironmentVariable("PATH", "User")
}

$nodeVer = [version](Invoke-InstallNative "node" @("-p", "process.versions.node") "Node version" -Capture)
if ($nodeVer -lt $RequiredNode -or $nodeVer.Major -ge $NodeCeiling) {
    Abort "Workspace requires Node $($policy.engines.node); found $nodeVer. Existing Node was not replaced."
}
Write-Ok "Node $nodeVer"

if (-not (Test-Command "pnpm")) {
    Assert-InstallAdministrator
    if (Test-Command "corepack") {
        Invoke-InstallNative "corepack" @("enable") "Corepack enable"
        Invoke-InstallNative "corepack" @("prepare", "pnpm@$RequiredPnpm", "--activate") "Pinned pnpm activation"
    } else {
        Invoke-InstallNative "npm" @("install", "-g", "pnpm@$RequiredPnpm", "--ignore-scripts", "--no-audit", "--no-fund") "Pinned pnpm installation"
    }
    $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                [System.Environment]::GetEnvironmentVariable("PATH", "User")
}
$pnpmVersion = Invoke-InstallNative "pnpm" @("--version") "pnpm version" -Capture
if ($pnpmVersion -ne $RequiredPnpm) { Abort "pnpm $RequiredPnpm is required; found $pnpmVersion. Existing pnpm was not replaced." }
Write-Ok "pnpm $pnpmVersion"

# ── 2. PostgreSQL ─────────────────────────────────────────────────────────────
Write-Header "2. PostgreSQL"

if ($UseLocalDatabase) {
$pgInstalled = Test-Command "psql"
if (-not $pgInstalled) {
    $pm = Get-PkgManager
    if ($pm -eq "winget") {
        # PostgreSQL winget package IDs are major-versioned.
        Install-ViaWinget "PostgreSQL.PostgreSQL.17" "PostgreSQL 17"
    } elseif ($pm -eq "choco") {
        Install-ViaChoco "postgresql15" "PostgreSQL 15"
    } else {
        Abort "No package manager found. Install PostgreSQL 15 manually from https://www.postgresql.org/download/windows/"
    }
    # Reload PATH — PostgreSQL installer adds its bin dir to the machine PATH
    $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                [System.Environment]::GetEnvironmentVariable("PATH", "User")
    # Also probe common install paths across all supported versions (14–17+)
    foreach ($pgVer in @("18","17","16","15","14")) {
        $pgBin = "C:\Program Files\PostgreSQL\$pgVer\bin"
        if (Test-Path $pgBin) { $env:PATH = "$pgBin;$env:PATH"; break }
    }
} else {
    Write-Ok "PostgreSQL already installed ($(psql --version))"
}

# Start the Windows service (name varies by installer and version)
$pgServiceNames = @("postgresql-x64-18", "postgresql-x64-17", "postgresql-x64-16", "postgresql-x64-15", "postgresql-x64-14", "postgresql", "PostgreSQL")
$pgStarted = $false
foreach ($svc in $pgServiceNames) {
    $svcObj = Get-Service -Name $svc -ErrorAction SilentlyContinue
    if ($svcObj) {
        if ($svcObj.Status -ne "Running") {
            Write-Info "Starting service '$svc'..."
            Assert-InstallAdministrator
            Start-Service -Name $svc -ErrorAction Stop
            (Get-Service -Name $svc).WaitForStatus("Running", [timespan]::FromSeconds(20))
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
    try {
        pg_isready -h localhost -p 5432 -t 2 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $pgReady = $true; break }
    } catch {}
    Start-Sleep -Seconds 1
}
if (-not $pgReady) {
    Abort "Local PostgreSQL TCP readiness failed. No database or schema was changed."
}

$DatabaseUrl = Detect-DatabaseUrl -DbName $DbName
Write-Info "Enter the configured PostgreSQL role password locally; it is not echoed or put in command arguments."
$securePassword = Read-Host "Password for PostgreSQL role $DbUser (Enter only if approved passwordless authentication is configured)" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $passwordText = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    if ($passwordText) {
        $DatabaseUrl = $DatabaseUrl.Replace("@localhost", ":$([uri]::EscapeDataString($passwordText))@localhost")
    }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $passwordText = $null
    $securePassword.Dispose()
}
} else { Write-Info "Using the existing/explicit database target. Local PostgreSQL provisioning skipped." }

# ── 3. Ollama ─────────────────────────────────────────────────────────────────
Write-Header "3. Local model runtime (Ollama)"

if (-not (Test-Command "ollama")) {
    $pm = Get-PkgManager
    if ($pm -eq "winget") {
        Install-ViaWinget "Ollama.Ollama" "Ollama"
    } elseif ($pm -eq "choco") {
        Install-ViaChoco "ollama" "Ollama"
    } else {
        Abort "Install Ollama from approved, publisher-verified vendor media or an existing winget/Chocolatey package manager, then re-run. Direct EXE fallback is disabled."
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
    $resp = Invoke-WebRequest "http://127.0.0.1:11434/api/version" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
    $ollamaRunning = $true
} catch {}

if (-not $ollamaRunning) {
    $ollamaExe = Get-Command "ollama" -ErrorAction SilentlyContinue
    if ($ollamaExe) {
        Start-Process -FilePath $ollamaExe.Source -ArgumentList "serve" `
            -WindowStyle Hidden -RedirectStandardOutput "$env:TEMP\ollama-offline-edition.log" `
            -ErrorAction Stop
    }
    Write-Info "Waiting for Ollama to come up..."
    for ($i = 1; $i -le 20; $i++) {
        Start-Sleep -Seconds 1
        try {
            Invoke-WebRequest "http://127.0.0.1:11434/api/version" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop | Out-Null
            $ollamaRunning = $true; break
        } catch {}
    }
    if (-not $ollamaRunning) {
        Abort "Ollama did not respond. Start the local service and re-run; model success has not been recorded."
    }
}

if (-not $NoModelPull) {
    $modelPresent = $false
    try {
        $modelPresent = Test-InstallModel $Model
    } catch {}

    if ($modelPresent) {
        Write-Ok "Model '$Model' already pulled"
    } else {
        Write-Info "Pulling model '$Model' (may take several minutes on first run)..."
        Write-Info "See docs/offline-edition/MODEL_GUIDANCE.md for sizing options."
        Invoke-InstallNative "ollama" @("pull", $Model) "Ollama model pull"
        if (-not (Test-InstallModel $Model)) { Abort "The exact requested model is absent after pull." }
        Write-Ok "Exact model '$Model' is present"
    }
}

# ── 4. .env.offline ───────────────────────────────────────────────────────────
# Configuration is committed only after the application connection/schema check.
function Save-InstallConfiguration {
Write-Header "4. Saving verified configuration"

function Get-EnvVar([string]$Key) {
    return Get-InstallEnv $EnvFile $Key
}

if (-not (Test-Path $EnvFile)) {
    $timestamp = (Get-Date -Format "yyyy-MM-ddTHH:mm:ssZ")
    $initialEnv = @"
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
HOST=127.0.0.1
"@
    Write-InstallUtf8 $EnvFile ($initialEnv + "`r`n") -Private
    Write-Ok "Created $EnvFile"
} else {
    # DATABASE_URL: always update when -DbUrl was supplied; otherwise only update
    # if the stored value still matches the auto-derived URL (preserve user edits).
    if ($DbUrl) {
        Set-EnvVar "DATABASE_URL" "`"$DatabaseUrl`""
        Write-Ok "DATABASE_URL updated (-DbUrl flag; URL withheld)"
    } else {
        $storedDbUrl = Get-EnvVar "DATABASE_URL"
        # $DatabaseUrl holds the auto-derived value (no -DbUrl flag was given).
        if (-not $storedDbUrl -or $storedDbUrl -eq $DatabaseUrl) {
            Set-EnvVar "DATABASE_URL" "`"$DatabaseUrl`""
        } else {
            # Redact any user:password@ component before printing so credentials
            # are not echoed to the console or captured in terminal history.
            Write-Info "DATABASE_URL already configured; keeping your target and credentials (URL withheld)"
            Write-Info "  To update to a specific value, re-run with: -DbUrl <url>"
        }
    }
    if (-not (Get-EnvVar "AI_PROVIDER_DEFAULT")) { Set-EnvVar "AI_PROVIDER_DEFAULT" "local" }
    if ($ModelWasSupplied) { Set-EnvVar "AI_LOCAL_MODEL" $Model }
    # PORT: always update when -Port was supplied; otherwise only update if still
    # at the default (8080) so user customisations are preserved.
    if ($Port) {
        Set-EnvVar "PORT" $EffectivePort
        Write-Info "PORT updated to '$EffectivePort' (-Port flag)"
    } else {
        $storedPort = Get-EnvVar "PORT"
        if (-not $storedPort -or $storedPort -eq "8080") {
            Set-EnvVar "PORT" "8080"
        } else {
            Write-Info "PORT already customised ('$storedPort') - keeping your value"
            Write-Info "  To override, re-run with: -Port <number>"
        }
    }
    Write-Ok "Updated managed keys in existing $EnvFile (user keys preserved)"
}

# Generate a persistent random session secret only when absent. Never log it.
if (-not (Get-EnvVar "SESSION_SECRET")) {
    $sessionSecret = Invoke-InstallNative "node" @("-e", "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))") "Session secret generation" -Capture
    Set-EnvVar "SESSION_SECRET" $sessionSecret
    $sessionSecret = $null
}
}

# ── 5. Install workspace dependencies ─────────────────────────────────────────
Write-Header "5. Installing workspace dependencies"
Push-Location $RepoRoot
try {
    Invoke-InstallNative "pnpm" @("install", "--frozen-lockfile") "Workspace dependency installation"
    Invoke-InstallNative "pnpm" @("run", "check:runtime") "Workspace runtime policy"
} finally { Pop-Location }

# ── 6. Push database schema ───────────────────────────────────────────────────
Write-Header "6. Verifying the exact application database"
$previousDatabaseUrl = $env:DATABASE_URL
$previousBackupVerified = $env:GP_WINDOWS_BACKUP_VERIFIED
$SchemaApplied = $false
try {
    $env:DATABASE_URL = $DatabaseUrl
    $env:GP_WINDOWS_BACKUP_VERIFIED = if ($BackupVerified) { "1" } else { "" }
    $dbArguments = @((Join-Path $ScriptDir "windows-install-database.mjs"))
    if ($ApplySchema) {
        $dbArguments += @("prepare", "--confirm-database", $ConfirmDatabaseName)
        if ($UseLocalDatabase) { $dbArguments += "--create-local" }
        if ($DatabaseBackup) { $dbArguments += @("--backup", $DatabaseBackup) }
    } else { $dbArguments += "verify" }
    Invoke-InstallNative "node" $dbArguments "Application database authentication/target check"
    if ($ApplySchema) {
        Push-Location $RepoRoot
        try {
            Invoke-InstallNative "pnpm" @("--filter", "@workspace/db", "run", "push") "Database schema application"
            Invoke-InstallNative "node" @((Join-Path $ScriptDir "windows-install-database.mjs"), "verify") "Post-schema application connection"
            $SchemaApplied = $true
        } finally { Pop-Location }
    } else { Write-Warn "Schema application skipped. Use -ApplySchema with the exact -ConfirmDatabaseName after reviewing the target." }
} finally {
    $env:DATABASE_URL = $previousDatabaseUrl
    $env:GP_WINDOWS_BACKUP_VERIFIED = $previousBackupVerified
}
Save-InstallConfiguration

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
    if (Test-Command "git") {
        $gitVersion = git -C $RepoRoot describe --tags --always 2>$null
        if ($LASTEXITCODE -eq 0 -and $gitVersion) { $ReleaseVersion = $gitVersion.Trim() }
    }
    $BundleDigest = "unavailable"
    $lockFile = Join-Path $RepoRoot "pnpm-lock.yaml"
    if (Test-Path $lockFile) {
        $BundleDigest = "sha256:" + (Get-FileHash -Path $lockFile -Algorithm SHA256).Hash.ToLowerInvariant()
    }
    $TargetArchitecture = (node -p "process.platform + '/' + process.arch" 2>$null).Trim()
    if (-not $TargetArchitecture) { $TargetArchitecture = "win32/unknown" }
    $PgReady = $true # Exact node-postgres application connection verified above.
    $OllamaReady = $false
    try { Invoke-WebRequest "http://127.0.0.1:11434/api/version" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop | Out-Null; $OllamaReady = $true } catch {}
    $ModelReady = $false
    try { $ModelReady = Test-InstallModel $Model } catch {}
    $GovReady = Test-Path (Join-Path $RepoRoot ".nucleus\state\governed-compression-manifest.json")
    $receiptConfigObject = @{
        installer = "offline-install-windows"; releaseVersion = $ReleaseVersion; bundleDigest = $BundleDigest
        targetArchitecture = $TargetArchitecture
        componentVersions = @{ node = "$nodeVer"; pnpm = $pnpmVersion; postgresql = "application-connection-verified"; ollama = "local-api-verified"; model = $Model }
        dependencies = @(
            @{ name = "node"; required = $true; present = (Test-Command "node"); version = (node -v 2>$null).Trim() },
            @{ name = "pnpm"; required = $true; present = (Test-Command "pnpm"); version = (pnpm -v 2>$null).Trim() },
            @{ name = "postgresql"; required = $true; present = $PgReady; version = "application-connection-verified" },
            @{ name = "ollama"; required = $true; present = $OllamaReady; version = (ollama --version 2>$null).Trim() }
        )
        readiness = @{
            api = @{ required = $true; ready = $false; detail = "Configured but not launched; start-windows.ps1 performs the live API check." }
            postgresql = @{ required = $true; ready = $PgReady; detail = "Exact configured node-postgres application connection verified." }
            nucleusEncoder = @{ required = $true; ready = $false; detail = "Configured but not launched." }
            nucleusDecoder = @{ required = $true; ready = $false; detail = "Configured but not launched." }
            ollama = @{ required = $true; ready = $OllamaReady; detail = "Ollama local version endpoint." }
            model = @{ required = $true; ready = $ModelReady; detail = "Configured model is present locally." }
            govRnd = @{ required = $true; ready = [bool]$GovReady; detail = "Governed local runtime manifest exists." }
            auditStorage = @{ required = $true; ready = $false; detail = "Schema applied: $SchemaApplied. Runtime audit readiness has not been probed." }
            webSurfaces = @{ required = $true; ready = $false; detail = "Web surfaces are installed but not launched." }
        }
    }
    Write-InstallUtf8 $ReceiptConfig ($receiptConfigObject | ConvertTo-Json -Depth 8)
    Invoke-InstallNative "node" @((Join-Path $ScriptDir "installation-receipt.mjs"), "write", "--config", $ReceiptConfig, "--output", $ReceiptPath) "Installation receipt"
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
Write-Host "Preparation complete. Runtime status: NOT_READY." -ForegroundColor Yellow
Write-Host ""
Write-Host "Managed Windows start/apply remains BLOCKED pending application shutdown qualification."
Write-Host "Follow docs\offline-edition\GUARDIAN_POSSE_OPERATIONS_MANUAL.md for target acceptance."
exit 0
