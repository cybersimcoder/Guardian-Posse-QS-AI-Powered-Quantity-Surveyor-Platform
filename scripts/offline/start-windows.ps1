#Requires -Version 5.1
<#
.SYNOPSIS
    Start the Guardian Posse Offline Edition on Windows (api-server + Guardian QS).

.DESCRIPTION
    Requires scripts\offline\install-windows.ps1 to have been run at least once.
    Starts PostgreSQL and Ollama if they are not already running, then launches
    both services via pnpm and optionally opens the browser.

.PARAMETER NoOpen
    Skip the automatic browser launch.  The Electron wrapper passes this flag
    so it can open the browser itself after polling for server readiness.
    Can also be set via the environment variable OFFLINE_NO_BROWSER=1.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows.ps1 -NoOpen
#>
[CmdletBinding()]
param(
    [switch]$NoOpen,
    [switch]$Managed
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
# OFFLINE_ENV_FILE can be set by tests to point at a synthetic env file
# without touching the real workspace root.  Normal users never set this.
$EnvFile   = if ($env:OFFLINE_ENV_FILE) { $env:OFFLINE_ENV_FILE } else { Join-Path $RepoRoot ".env.offline" }

if ($Managed) {
    & node (Join-Path $ScriptDir "windows-hub-control.mjs") start --root $RepoRoot --no-open
    exit $LASTEXITCODE
}
$ManagedSession = $env:GP_WINDOWS_MANAGED_SESSION -eq "1"
. (Join-Path $ScriptDir "lifecycle\windows-job-admission.ps1")
function Test-ManagedStop {
    return ($ManagedSession -and $env:GP_WINDOWS_STOP_FILE -and
        (Test-Path -LiteralPath $env:GP_WINDOWS_STOP_FILE) -and
        ([IO.File]::ReadAllText($env:GP_WINDOWS_STOP_FILE) -ceq $env:GP_WINDOWS_CONTROL_TOKEN))
}
function Wait-ManagedDrain {
    if ($ManagedSession) {
        try {
            $markerStream = [IO.File]::Open($env:GP_WINDOWS_STOP_FILE, "CreateNew", "Write", "None")
            $markerBytes = [Text.Encoding]::UTF8.GetBytes($env:GP_WINDOWS_CONTROL_TOKEN)
            try { $markerStream.Write($markerBytes, 0, $markerBytes.Length) } finally { $markerStream.Dispose() }
        } catch [IO.IOException] {
            $markerItem = Get-Item -LiteralPath $env:GP_WINDOWS_STOP_FILE
            if (($markerItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                [IO.File]::ReadAllText($env:GP_WINDOWS_STOP_FILE) -cne $env:GP_WINDOWS_CONTROL_TOKEN) {
                throw "STOP_MARKER_BINDING_CHANGED"
            }
        }
        # Never abort a managed background pipeline; the Node broker requests
        # each registered application's cooperative drain and verifies the tree.
        while (@(Get-Job | Where-Object { $_.State -in @("Running","NotStarted") }).Count -gt 0) {
            Start-Sleep -Milliseconds 200
        }
    }
}
trap {
    if ($ManagedSession) {
        Write-Host "MANAGED_START_OR_RUNTIME_FAILED: requesting cooperative drain; inspect lifecycle status." -ForegroundColor Red
        Wait-ManagedDrain
        exit 1
    }
    throw $_
}

function Write-Info([string]$msg) { Write-Host "  -> $msg" }
function Write-Warn([string]$msg) { Write-Host "  !! $msg" -ForegroundColor Yellow }

function Test-HttpReady([string]$Url, [int]$Attempts = 30) {
    for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
        if (Test-ManagedStop) { throw "MANAGED_STOP_REQUESTED" }
        try {
            Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop | Out-Null
            return $true
        } catch {
            if ($attempt -lt $Attempts) { Start-Sleep -Seconds 1 }
        }
    }
    return $false
}

function Test-JsonReady([string]$Url, [scriptblock]$Predicate, [int]$Attempts = 30) {
    for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
        if (Test-ManagedStop) { throw "MANAGED_STOP_REQUESTED" }
        try {
            $body = (Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop).Content | ConvertFrom-Json -ErrorAction Stop
            if (& $Predicate $body) { return $true }
        } catch {}
        if ($attempt -lt $Attempts) { Start-Sleep -Seconds 1 }
    }
    return $false
}

# ── Shared modules ────────────────────────────────────────────────────────────
# Get-DatabaseConnection: single source of truth for DATABASE_URL parsing.
# Also dot-sourced by test-start-windows-pure.ps1 so the two never drift.
. (Join-Path $ScriptDir "Get-DatabaseConnection.ps1")

# ── Guard ─────────────────────────────────────────────────────────────────────
if (-not (Test-Path $EnvFile)) {
    Write-Host "ERROR: $EnvFile not found." -ForegroundColor Red
    Write-Host "Run install-windows.ps1 first to set up PostgreSQL, Ollama, the database,"
    Write-Host "and this env file."
    exit 1
}

# Clear any inherited DATABASE_URL *before* loading the env file so that
# validation below reflects only what .env.offline provides — not whatever
# the caller's shell or parent process exported.  Mirrors start.sh's
# `unset DATABASE_URL` guard.
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue

# Load .env.offline into the current process environment.
# The regex accepts both key=value AND key= (empty) lines so that an
# explicitly-empty DATABASE_URL= is loaded and caught by the validation
# block below, rather than silently skipped (causing a false pass when an
# inherited DATABASE_URL is present in the caller's environment).
Get-Content $EnvFile | Where-Object { $_ -match "^[A-Z_]+=" -and $_ -notmatch "^#" } | ForEach-Object {
    $parts = $_ -split "=", 2
    $k = $parts[0].Trim()
    $v = if ($parts.Count -gt 1) { $parts[1].Trim().Trim('"') } else { "" }
    if (-not ($ManagedSession -and ($k -match "^GP_WINDOWS_" -or $k -in @("NODE_OPTIONS","GP_PARENT_PID","NODE_PATH")))) {
        [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
    }
}

# Offline services use local identity regardless of inherited cloud settings.
# Preserve existing keys/accounts; do not enable login-free access on Windows.
$env:GP_AUTH_MODE = "local"
$env:VITE_GP_AUTH_MODE = "local"
$env:GP_LOCAL_OPERATOR_ACCESS = "disabled"
$env:VITE_GP_LOCAL_OPERATOR_ACCESS = "disabled"

# ── Validate DATABASE_URL ──────────────────────────────────────────────────────
# Fail fast with a clear message when DATABASE_URL is absent or empty — the
# server will otherwise crash immediately with a cryptic Postgres error.
$_DbUrl = $env:DATABASE_URL
if ([string]::IsNullOrWhiteSpace($_DbUrl)) {
    Write-Host "ERROR: DATABASE_URL is not set in $EnvFile." -ForegroundColor Red
    Write-Host "The file may be missing this key or was only partially written."
    Write-Host "Re-run install-windows.ps1 to regenerate it."
    exit 1
}

# Parse DATABASE_URL via the shared module (Get-DatabaseConnection.ps1).
$_Conn = Get-DatabaseConnection -DbUrl $_DbUrl

# Detect named-pipe URL: host is "." (Windows libpq convention).
if ($_Conn.Transport -eq 'pipe') {
    Write-Info "Verifying database connection (Windows named pipe: host=.)..."
    pg_isready -h . 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "" 
        Write-Host "ERROR: Cannot reach PostgreSQL via Windows named pipe (host=.)." -ForegroundColor Red
        Write-Host ""
        Write-Host "DATABASE_URL in ${EnvFile}:" -ForegroundColor Yellow
        Write-Host "  [redacted; inspect locally through the approved configuration procedure]"
        Write-Host ""
        Write-Host "Possible fixes:"
        Write-Host "  1. Start the PostgreSQL service and re-run this script."
        Write-Host "  2. To reset to the local default, re-run: install-windows.ps1"
        exit 1
    }
} else {
    $_DbHost = $_Conn.Host
    $_DbPort = $_Conn.Port
    Write-Info "Verifying database connection (${_DbHost}:${_DbPort})..."
    pg_isready -h $_DbHost -p $_DbPort 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host ""
        Write-Host "ERROR: Cannot reach the database at ${_DbHost}:${_DbPort}." -ForegroundColor Red
        Write-Host ""
        Write-Host "DATABASE_URL in ${EnvFile}:" -ForegroundColor Yellow
        Write-Host "  [redacted; inspect locally through the approved configuration procedure]"
        Write-Host ""
        Write-Host "Possible fixes:"
        Write-Host "  1. Start the PostgreSQL service and re-run this script."
        Write-Host "  2. If you customised DATABASE_URL, make sure that host/port is running."
        Write-Host "  3. To reset to the local default, re-run: install-windows.ps1"
        exit 1
    }
}
Write-Info "Database is reachable"

$NoOpenEnv = ($env:OFFLINE_NO_BROWSER -eq "1")
$SkipOpen  = $NoOpen -or $NoOpenEnv

# ── Orphan-watchdog state ──────────────────────────────────────────────────────
# Initialise to $null so the finally block is safe even when GP_PARENT_PID is
# absent (Set-StrictMode -Version Latest throws on unbound variables).
$watchdogRunspace = $null
$OllamaPidStarted = 0   # non-zero only when *we* launched Ollama this run

# GP_PARENT_PID is set by Electron in main.js.  When absent (direct CLI use)
# the watchdog is skipped and behaviour is unchanged.
$WatchParentPid = 0
if ($env:GP_PARENT_PID -match '^\d+$') {
    $WatchParentPid = [int]$env:GP_PARENT_PID
}

# ── Start PostgreSQL ──────────────────────────────────────────────────────────
Write-Host "Checking background services..."
$pgReady = $false
try {
    $r = pg_isready 2>$null
    if ($LASTEXITCODE -eq 0) { $pgReady = $true }
} catch {}
if ($ManagedSession) { $pgReady = $true } # Configured transport was verified above; do not adopt/start a default cluster.

if ($pgReady) {
    Write-Info "PostgreSQL already running"
} else {
    if ($ManagedSession) { throw "SHARED_POSTGRESQL_NOT_READY_USE_APPROVED_SERVICE_PROCEDURE" }
    Write-Info "Starting PostgreSQL..."
    $pgServiceNames = @("postgresql-x64-17", "postgresql-x64-16", "postgresql-x64-15", "postgresql-x64-14", "postgresql", "PostgreSQL")
    foreach ($svc in $pgServiceNames) {
        $s = Get-Service -Name $svc -ErrorAction SilentlyContinue
        if ($s) {
            Start-Service $svc -ErrorAction SilentlyContinue
            break
        }
    }
    for ($i = 1; $i -le 15; $i++) {
        Start-Sleep -Seconds 1
        try {
            pg_isready 2>$null | Out-Null
            if ($LASTEXITCODE -eq 0) { break }
        } catch {}
    }
}

# ── Start Ollama ──────────────────────────────────────────────────────────────
$ollamaUp = $false
try {
    Invoke-WebRequest "http://localhost:11434/api/version" -UseBasicParsing -ErrorAction Stop | Out-Null
    $ollamaUp = $true
} catch {}

if ($ollamaUp) {
    Write-Info "Ollama already running"
} else {
    if ($ManagedSession) { throw "SHARED_OLLAMA_NOT_READY_USE_APPROVED_SERVICE_PROCEDURE" }
    Write-Info "Starting Ollama..."
    $ollamaExe = Get-Command "ollama" -ErrorAction SilentlyContinue
    if ($ollamaExe) {
        $ollamaProc = Start-Process -FilePath $ollamaExe.Source -ArgumentList "serve" `
            -WindowStyle Hidden -RedirectStandardOutput "$env:TEMP\ollama-offline-edition.log" `
            -ErrorAction SilentlyContinue -PassThru
        # Record PID so the watchdog and finally block can stop it on crash/exit.
        if ($ollamaProc) { $OllamaPidStarted = $ollamaProc.Id }
    }
    for ($i = 1; $i -le 15; $i++) {
        Start-Sleep -Seconds 1
        try {
            Invoke-WebRequest "http://localhost:11434/api/version" -UseBasicParsing -ErrorAction Stop | Out-Null
            $ollamaUp = $true; break
        } catch {}
    }
    if (-not $ollamaUp) {
        Write-Warn "Ollama did not respond after 15 s. Run 'ollama serve' in another terminal if the app fails to start."
    }
}

# ── Start Node services ───────────────────────────────────────────────────────
Set-Location $RepoRoot

$ApiPort      = if ($env:PORT) { $env:PORT } else { "8080" }
$GuardianPort = if ($env:GUARDIAN_PORT) { $env:GUARDIAN_PORT } else { "5173" }
$EncoderPort  = if ($env:NUCLEUS_ENCODER_PORT) { $env:NUCLEUS_ENCODER_PORT } else { "7340" }
$DecoderPort  = if ($env:NUCLEUS_DECODER_PORT) { $env:NUCLEUS_DECODER_PORT } else { "7341" }
$RuntimeEntrypoint = $env:SOVEREIGN_RUNTIME_ENTRYPOINT
$RuntimeRunId = $env:SOVEREIGN_RUN_ID
$RuntimeReleaseId = $env:SOVEREIGN_RELEASE_ID
if ($RuntimeEntrypoint -and -not (Test-Path $RuntimeEntrypoint)) {
    throw "SOVEREIGN_RUNTIME_ENTRYPOINT does not exist: $RuntimeEntrypoint"
}

# NOTE: Start-Job spawns a new PowerShell session that does NOT inherit
# Process-scoped env vars set above.  Pass $EnvFile into each job and
# re-load it there so DATABASE_URL, AI_LOCAL_BASE_URL, etc. reach the servers.

Write-Host ""
if ($ManagedSession) {
    if (-not (Test-ManagedJobAdmission)) { throw "MANAGED_STOP_REQUESTED" }
    & node (Join-Path $ScriptDir "lifecycle\managed-frontend.mjs") --verify
    if ($LASTEXITCODE -ne 0) { throw "MANAGED_FRONTEND_NOT_PREPARED_RUN_PREPARE_WINDOWS_FRONTEND" }
}
Write-Host "Starting api-server on http://localhost:$ApiPort ..."
if (-not (Test-ManagedJobAdmission)) { throw "MANAGED_STOP_REQUESTED" }
$apiJob = Start-Job -ScriptBlock {
    param($root, $port, $envFile, $entrypoint, $runId, $releaseId)
    Set-Location $root
    if (Test-Path $envFile) {
        Get-Content $envFile | Where-Object { $_ -match "^[A-Z_]+=.+" -and $_ -notmatch "^#" } | ForEach-Object {
            $parts = $_ -split "=", 2
            $k = $parts[0].Trim(); $v = $parts[1].Trim().Trim('"')
            if (-not ($env:GP_WINDOWS_MANAGED_SESSION -eq "1" -and ($k -match "^GP_WINDOWS_" -or $k -in @("NODE_OPTIONS","GP_PARENT_PID","NODE_PATH")))) {
                [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
            }
        }
    }
    $env:PORT = $port
    $env:SOVEREIGN_RUN_ID = $runId
    $env:SOVEREIGN_RELEASE_ID = $releaseId
    . (Join-Path $root "scripts\offline\lifecycle\windows-job-admission.ps1")
    if (-not (Test-ManagedJobAdmission)) { return }
    if ($entrypoint) { node $entrypoint } else { pnpm --filter "@workspace/api-server" run dev }
} -ArgumentList $RepoRoot, $ApiPort, $EnvFile, $RuntimeEntrypoint, $RuntimeRunId, $RuntimeReleaseId

Write-Host "Starting Nucleus Encoder on http://localhost:$EncoderPort ..."
if (-not (Test-ManagedJobAdmission)) { throw "MANAGED_STOP_REQUESTED" }
$encoderJob = Start-Job -ScriptBlock {
    param($root, $apiPort, $port)
    Set-Location $root
    $env:PORT = $port
    $env:NUCLEUS_MODE = "encoder"
    $env:NUCLEUS_API_URL = "http://localhost:$apiPort/api"
    $env:NUCLEUS_CODEBOOK_PATH = if ($env:NUCLEUS_CODEBOOK_PATH) { $env:NUCLEUS_CODEBOOK_PATH } else { Join-Path $root ".nucleus\codebook.json" }
    . (Join-Path $root "scripts\offline\lifecycle\windows-job-admission.ps1")
    if (-not (Test-ManagedJobAdmission)) { return }
    pnpm --filter "@guardian-posse/nucleus-sdk" run dev
} -ArgumentList $RepoRoot, $ApiPort, $EncoderPort

Write-Host "Starting Nucleus Decoder on http://localhost:$DecoderPort ..."
if (-not (Test-ManagedJobAdmission)) { throw "MANAGED_STOP_REQUESTED" }
$decoderJob = Start-Job -ScriptBlock {
    param($root, $apiPort, $port)
    Set-Location $root
    $env:PORT = $port
    $env:NUCLEUS_MODE = "decoder"
    $env:NUCLEUS_API_URL = "http://localhost:$apiPort/api"
    $env:NUCLEUS_CODEBOOK_PATH = if ($env:NUCLEUS_CODEBOOK_PATH) { $env:NUCLEUS_CODEBOOK_PATH } else { Join-Path $root ".nucleus\codebook.json" }
    . (Join-Path $root "scripts\offline\lifecycle\windows-job-admission.ps1")
    if (-not (Test-ManagedJobAdmission)) { return }
    pnpm --filter "@guardian-posse/nucleus-sdk" run dev
} -ArgumentList $RepoRoot, $ApiPort, $DecoderPort

Write-Host "Starting Guardian QS on http://localhost:$GuardianPort ..."
if (-not (Test-ManagedJobAdmission)) { throw "MANAGED_STOP_REQUESTED" }
$gqsJob = Start-Job -ScriptBlock {
    param($root, $port, $envFile, $apiPort)
    Set-Location $root
    if (Test-Path $envFile) {
        Get-Content $envFile | Where-Object { $_ -match "^[A-Z_]+=.+" -and $_ -notmatch "^#" } | ForEach-Object {
            $parts = $_ -split "=", 2
            $k = $parts[0].Trim(); $v = $parts[1].Trim().Trim('"')
            if (-not ($env:GP_WINDOWS_MANAGED_SESSION -eq "1" -and ($k -match "^GP_WINDOWS_" -or $k -in @("NODE_OPTIONS","GP_PARENT_PID","NODE_PATH")))) {
                [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
            }
        }
    }
    $env:PORT = $port
    $env:HUB_API_PORT = $apiPort
    . (Join-Path $root "scripts\offline\lifecycle\windows-job-admission.ps1")
    if (-not (Test-ManagedJobAdmission)) { return }
    if ($env:GP_WINDOWS_MANAGED_SESSION -eq "1") {
        node (Join-Path $root "scripts\offline\lifecycle\managed-frontend.mjs")
    } else {
        pnpm --filter "@workspace/guardian-qs" run dev
    }
} -ArgumentList $RepoRoot, $GuardianPort, $EnvFile, $ApiPort

# ── Common installation readiness gate + receipt ──────────────────────────────
# A successfully-created job is not evidence that its service is usable.  Every
# required runtime surface below is polled with a finite timeout before READY is
# ever written.  Stable automation exit codes: 20 = readiness, 21 = receipt.
Write-Host ""
Write-Host "Running bounded installation readiness gate..."
$ApiReady = Test-HttpReady "http://localhost:$ApiPort/health" 30
$PostgresReady = $false
try {
    if ($_Conn.Transport -eq 'pipe') {
        pg_isready -h . 2>$null | Out-Null
    } else {
        pg_isready -h $_Conn.Host -p $_Conn.Port 2>$null | Out-Null
    }
    if ($LASTEXITCODE -eq 0) { $PostgresReady = $true }
} catch {}
$EncoderReady = Test-HttpReady "http://localhost:$EncoderPort/health" 20
$DecoderReady = Test-HttpReady "http://localhost:$DecoderPort/health" 20
$OllamaReady = Test-HttpReady "http://localhost:11434/api/version" 20
$ModelReady = $false
if ($OllamaReady) {
    for ($attempt = 1; $attempt -le 20; $attempt++) {
        if (Test-ManagedStop) { throw "MANAGED_STOP_REQUESTED" }
        try {
            $models = ollama list 2>$null
            $configuredModel = if ($env:AI_LOCAL_MODEL) { $env:AI_LOCAL_MODEL } elseif ($env:OFFLINE_MODEL) { $env:OFFLINE_MODEL } else { "llama3.1" }
            if ($models -match [regex]::Escape($configuredModel.Split(":")[0])) {
                $ModelReady = $true
                break
            }
        } catch {}
        if ($attempt -lt 20) { Start-Sleep -Seconds 1 }
    }
}
$GovReady = Test-JsonReady "http://localhost:$ApiPort/api/spiderclaw/field/status" { param($response) $null -ne $response } 20
$AuditReady = Test-JsonReady "http://localhost:$ApiPort/api/log-agg/install-readiness" {
    param($response)
    $response.ok -eq $true -and $response.checks.eventStore -eq $true -and $response.checks.writeOnceArchive -eq $true
} 20
$WebReady = Test-HttpReady "http://localhost:$GuardianPort/" 30
# Guardian QS is the required surface started by this script. Deployments that
# require additional local surfaces can make them explicit without weakening the
# gate: OFFLINE_REQUIRED_WEB_SURFACES is a comma-separated list of URLs.
if ($WebReady -and $env:OFFLINE_REQUIRED_WEB_SURFACES) {
    foreach ($surface in ($env:OFFLINE_REQUIRED_WEB_SURFACES -split ",")) {
        $surface = $surface.Trim()
        if ($surface -and -not (Test-HttpReady $surface 20)) { $WebReady = $false; break }
    }
}

$ReceiptPath = if ($env:GP_INSTALLATION_RECEIPT_PATH) { $env:GP_INSTALLATION_RECEIPT_PATH } else { Join-Path $RepoRoot ".guardian-posse\installation-readiness.json" }
$ReceiptConfig = Join-Path $env:TEMP ("gp-offline-start-receipt-{0}.json" -f $PID)
$ReceiptFailure = $false
try {
    $ReleaseVersion = "source-tree"
    if (Get-Command git -ErrorAction SilentlyContinue) {
        $gitVersion = git -C $RepoRoot describe --tags --always 2>$null
        if ($LASTEXITCODE -eq 0 -and $gitVersion) { $ReleaseVersion = $gitVersion.Trim() }
    }
    $BundleDigest = "unavailable"
    $lockFile = Join-Path $RepoRoot "pnpm-lock.yaml"
    if (Test-Path $lockFile) { $BundleDigest = "sha256:" + (Get-FileHash -Path $lockFile -Algorithm SHA256).Hash.ToLowerInvariant() }
    $TargetArchitecture = (node -p "process.platform + '/' + process.arch" 2>$null).Trim()
    if (-not $TargetArchitecture) { $TargetArchitecture = "win32/unknown" }
    $ModelName = if ($env:AI_LOCAL_MODEL) { $env:AI_LOCAL_MODEL } elseif ($env:OFFLINE_MODEL) { $env:OFFLINE_MODEL } else { "llama3.1" }
    $receiptConfigObject = @{
        installer = "offline-runtime-windows"; releaseVersion = $ReleaseVersion; bundleDigest = $BundleDigest; targetArchitecture = $TargetArchitecture
        componentVersions = @{ api = $ReleaseVersion; node = (node -v 2>$null).Trim(); pnpm = (pnpm -v 2>$null).Trim(); postgresql = (psql --version 2>$null).Trim(); ollama = (ollama --version 2>$null).Trim(); model = $ModelName }
        dependencies = @(
            @{ name = "node"; required = $true; present = [bool](Get-Command node -ErrorAction SilentlyContinue); version = (node -v 2>$null).Trim() },
            @{ name = "pnpm"; required = $true; present = [bool](Get-Command pnpm -ErrorAction SilentlyContinue); version = (pnpm -v 2>$null).Trim() },
            @{ name = "postgresql"; required = $true; present = $PostgresReady; version = (psql --version 2>$null).Trim() },
            @{ name = "ollama"; required = $true; present = $OllamaReady; version = (ollama --version 2>$null).Trim() }
        )
        readiness = @{
            api = @{ required = $true; ready = $ApiReady; detail = "API health endpoint."; endpoint = "http://localhost:$ApiPort/health" }
            postgresql = @{ required = $true; ready = $PostgresReady; detail = "Configured PostgreSQL transport accepted connections." }
            nucleusEncoder = @{ required = $true; ready = $EncoderReady; detail = "Nucleus encoder health endpoint."; endpoint = "http://localhost:$EncoderPort/health" }
            nucleusDecoder = @{ required = $true; ready = $DecoderReady; detail = "Nucleus decoder health endpoint."; endpoint = "http://localhost:$DecoderPort/health" }
            ollama = @{ required = $true; ready = $OllamaReady; detail = "Ollama version endpoint."; endpoint = "http://localhost:11434/api/version" }
            model = @{ required = $true; ready = $ModelReady; detail = "Configured local model is listed by Ollama." }
            govRnd = @{ required = $true; ready = $GovReady; detail = "Governed SpiderClaw field status returned JSON." }
            auditStorage = @{ required = $true; ready = $AuditReady; detail = "Governance event store and write-once archive are initialized." }
            webSurfaces = @{ required = $true; ready = $WebReady; detail = "Guardian QS and configured required local web surfaces responded." }
        }
    }
    $receiptConfigObject | ConvertTo-Json -Depth 8 | Set-Content -Path $ReceiptConfig -Encoding UTF8
    node (Join-Path $ScriptDir "installation-receipt.mjs") write --config $ReceiptConfig --output $ReceiptPath | Out-Null
    if ($LASTEXITCODE -ne 0) { $ReceiptFailure = $true } else {
        node (Join-Path $ScriptDir "verify-installation-receipt.mjs") verify --file $ReceiptPath --expected-architecture $TargetArchitecture | Out-Null
        if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 2) { $ReceiptFailure = $true }
    }
} catch {
    Write-Warn "Installation receipt error: $_"
    $ReceiptFailure = $true
} finally {
    Remove-Item $ReceiptConfig -Force -ErrorAction SilentlyContinue
}
if ($ReceiptFailure) {
    Write-Host "ERROR: installation receipt could not be written or verified: $ReceiptPath" -ForegroundColor Red
    if ($ManagedSession) { throw "MANAGED_RECEIPT_FAILED" }
    Stop-Job -Job $apiJob, $encoderJob, $decoderJob, $gqsJob -ErrorAction SilentlyContinue
    Remove-Job -Job $apiJob, $encoderJob, $decoderJob, $gqsJob -Force -ErrorAction SilentlyContinue
    if ($OllamaPidStarted -gt 0) { Stop-Process -Id $OllamaPidStarted -Force -ErrorAction SilentlyContinue }
    exit 21
}
if (-not ($ApiReady -and $PostgresReady -and $EncoderReady -and $DecoderReady -and $OllamaReady -and $ModelReady -and $GovReady -and $AuditReady -and $WebReady)) {
    Write-Host "ERROR: installation is NOT_READY; see $ReceiptPath" -ForegroundColor Red
    if ($ManagedSession) { throw "MANAGED_READINESS_FAILED" }
    Stop-Job -Job $apiJob, $encoderJob, $decoderJob, $gqsJob -ErrorAction SilentlyContinue
    Remove-Job -Job $apiJob, $encoderJob, $decoderJob, $gqsJob -Force -ErrorAction SilentlyContinue
    if ($OllamaPidStarted -gt 0) { Stop-Process -Id $OllamaPidStarted -Force -ErrorAction SilentlyContinue }
    exit 20
}
Write-Info "READY receipt verified: $ReceiptPath"

# ── Orphan-watchdog runspace ──────────────────────────────────────────────────
# When Electron hard-crashes (Task Manager kill, BSOD, forced reboot) the
# before-quit handler never fires, so taskkill is never called.  This
# in-process runspace polls every 2 s; when the parent Electron PID vanishes
# it kills the background jobs, the Ollama process (if we started it), and
# exits this PowerShell process.
# Running inside a runspace (a managed thread) rather than Start-Job means
# the watchdog itself cannot become an orphan — it lives in our process.
if ($WatchParentPid -gt 0 -and -not $ManagedSession) {
    $watchdogPs = [System.Management.Automation.PowerShell]::Create()
    [void]$watchdogPs.AddScript({
        param([int]$ppid, [int]$selfPid, [int]$apiJobId, [int]$encoderJobId, [int]$decoderJobId, [int]$gqsJobId, [int]$ollamaPid)
        while ($true) {
            Start-Sleep -Seconds 2
            $parent = Get-Process -Id $ppid -ErrorAction SilentlyContinue
            if (-not $parent) {
                # Parent (Electron) is gone — clean up and exit.
                Stop-Job   -Id $apiJobId -ErrorAction SilentlyContinue
                Remove-Job -Id $apiJobId -Force -ErrorAction SilentlyContinue
                Stop-Job   -Id $encoderJobId -ErrorAction SilentlyContinue
                Remove-Job -Id $encoderJobId -Force -ErrorAction SilentlyContinue
                Stop-Job   -Id $decoderJobId -ErrorAction SilentlyContinue
                Remove-Job -Id $decoderJobId -Force -ErrorAction SilentlyContinue
                Stop-Job   -Id $gqsJobId -ErrorAction SilentlyContinue
                Remove-Job -Id $gqsJobId -Force -ErrorAction SilentlyContinue
                # Kill Ollama only when we were the ones who started it.
                if ($ollamaPid -gt 0) {
                    Stop-Process -Id $ollamaPid -Force -ErrorAction SilentlyContinue
                }
                Stop-Process -Id $selfPid -Force -ErrorAction SilentlyContinue
                break
            }
        }
    })
    [void]$watchdogPs.AddParameters(@{
        ppid      = $WatchParentPid
        selfPid   = $PID
        apiJobId  = $apiJob.Id
        encoderJobId = $encoderJob.Id
        decoderJobId = $decoderJob.Id
        gqsJobId  = $gqsJob.Id
        ollamaPid = $OllamaPidStarted
    })
    $watchdogRunspace = [System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspace()
    $watchdogRunspace.Open()
    $watchdogPs.Runspace = $watchdogRunspace
    $watchdogPs.BeginInvoke() | Out-Null
}

if (-not $SkipOpen) {
    Start-Sleep -Seconds 3
    try {
        Start-Process "http://localhost:$GuardianPort"
    } catch {
        Write-Warn "Could not open browser automatically. Navigate to http://localhost:$GuardianPort"
    }
}

Write-Host ""
Write-Host "Offline edition is running. Press Ctrl+C to stop." -ForegroundColor Green
Write-Host ""

try {
    while ($true) {
        if (Test-ManagedStop) {
            # Node children receive their own authenticated drain requests. Wait
            # for all jobs to finish; do not abort pipelines or kill descendants.
            if (@(@($apiJob,$encoderJob,$decoderJob,$gqsJob) | Where-Object { $_.State -in @("Running","NotStarted") }).Count -eq 0) { break }
            Start-Sleep -Milliseconds 200
            continue
        }
        Receive-Job -Job $apiJob -ErrorAction SilentlyContinue
        Receive-Job -Job $gqsJob -ErrorAction SilentlyContinue
        Receive-Job -Job $encoderJob -ErrorAction SilentlyContinue
        Receive-Job -Job $decoderJob -ErrorAction SilentlyContinue
        if ($apiJob.State -eq "Failed" -or $encoderJob.State -eq "Failed" -or
            $decoderJob.State -eq "Failed" -or $gqsJob.State -eq "Failed") {
            Write-Host "A service stopped unexpectedly." -ForegroundColor Red
            break
        }
        if ($ManagedSession -and @(@($apiJob,$encoderJob,$decoderJob,$gqsJob) | Where-Object { $_.State -ne "Running" }).Count -gt 0) {
            throw "MANAGED_CHILD_EXITED_INSPECT_CONTROL_STATUS"
        }
        Start-Sleep -Seconds 1
    }
} finally {
    Write-Host ""
    Write-Host "Shutting down..."
    if (-not $ManagedSession) {
        Stop-Job -Job $apiJob, $encoderJob, $decoderJob, $gqsJob -ErrorAction SilentlyContinue
        Remove-Job -Job $apiJob, $encoderJob, $decoderJob, $gqsJob -Force -ErrorAction SilentlyContinue
    }
    if ($ManagedSession) { Wait-ManagedDrain }
    # Stop Ollama only when we were the ones who started it this session.
    if ($OllamaPidStarted -gt 0) {
        Stop-Process -Id $OllamaPidStarted -Force -ErrorAction SilentlyContinue
    }
    if ($watchdogRunspace) { $watchdogRunspace.Close() }
}
