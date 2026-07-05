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
    [switch]$NoOpen
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
# OFFLINE_ENV_FILE can be set by tests to point at a synthetic env file
# without touching the real workspace root.  Normal users never set this.
$EnvFile   = if ($env:OFFLINE_ENV_FILE) { $env:OFFLINE_ENV_FILE } else { Join-Path $RepoRoot ".env.offline" }

function Write-Info([string]$msg) { Write-Host "  -> $msg" }
function Write-Warn([string]$msg) { Write-Host "  !! $msg" -ForegroundColor Yellow }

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
    [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
}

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

# Parse DATABASE_URL to extract the connection target for a pre-flight check.
# Strip the scheme (postgresql:// or postgres://).
$_DbAuthority = $_DbUrl -replace '^(postgresql|postgres)://', ''
# Drop the path (/dbname) and any query string (?...).
$_DbAuthority = $_DbAuthority -replace '/.*$', ''
# Drop any userinfo (user:pass@).
$_DbAuthority = $_DbAuthority -replace '^[^@]+@', ''

# Detect named-pipe URL: host is "." (Windows libpq convention).
if ($_DbAuthority -eq '.') {
    Write-Info "Verifying database connection (Windows named pipe: host=.)..."
    pg_isready -h . 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "" 
        Write-Host "ERROR: Cannot reach PostgreSQL via Windows named pipe (host=.)." -ForegroundColor Red
        Write-Host ""
        Write-Host "DATABASE_URL in ${EnvFile}:" -ForegroundColor Yellow
        Write-Host "  $_DbUrl"
        Write-Host ""
        Write-Host "Possible fixes:"
        Write-Host "  1. Start the PostgreSQL service and re-run this script."
        Write-Host "  2. To reset to the local default, re-run: install-windows.ps1"
        exit 1
    }
} else {
    # TCP connection: split host and port on the last ':'.
    if ($_DbAuthority -match '^(.+):(\d+)$') {
        $_DbHost = $Matches[1]
        $_DbPort = $Matches[2]
    } else {
        $_DbHost = $_DbAuthority
        $_DbPort = "5432"
    }
    Write-Info "Verifying database connection (${_DbHost}:${_DbPort})..."
    pg_isready -h $_DbHost -p $_DbPort 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host ""
        Write-Host "ERROR: Cannot reach the database at ${_DbHost}:${_DbPort}." -ForegroundColor Red
        Write-Host ""
        Write-Host "DATABASE_URL in ${EnvFile}:" -ForegroundColor Yellow
        Write-Host "  $_DbUrl"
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

if ($pgReady) {
    Write-Info "PostgreSQL already running"
} else {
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
$GuardianPort = "5173"

# NOTE: Start-Job spawns a new PowerShell session that does NOT inherit
# Process-scoped env vars set above.  Pass $EnvFile into each job and
# re-load it there so DATABASE_URL, AI_LOCAL_BASE_URL, etc. reach the servers.

Write-Host ""
Write-Host "Starting api-server on http://localhost:$ApiPort ..."
$apiJob = Start-Job -ScriptBlock {
    param($root, $port, $envFile)
    Set-Location $root
    if (Test-Path $envFile) {
        Get-Content $envFile | Where-Object { $_ -match "^[A-Z_]+=.+" -and $_ -notmatch "^#" } | ForEach-Object {
            $parts = $_ -split "=", 2
            $k = $parts[0].Trim(); $v = $parts[1].Trim().Trim('"')
            [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
        }
    }
    $env:PORT = $port
    pnpm --filter "@workspace/api-server" run dev
} -ArgumentList $RepoRoot, $ApiPort, $EnvFile

Write-Host "Starting Guardian QS on http://localhost:$GuardianPort ..."
$gqsJob = Start-Job -ScriptBlock {
    param($root, $port, $envFile)
    Set-Location $root
    if (Test-Path $envFile) {
        Get-Content $envFile | Where-Object { $_ -match "^[A-Z_]+=.+" -and $_ -notmatch "^#" } | ForEach-Object {
            $parts = $_ -split "=", 2
            $k = $parts[0].Trim(); $v = $parts[1].Trim().Trim('"')
            [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
        }
    }
    $env:PORT = $port
    pnpm --filter "@workspace/guardian-qs" run dev
} -ArgumentList $RepoRoot, $GuardianPort, $EnvFile

# ── Orphan-watchdog runspace ──────────────────────────────────────────────────
# When Electron hard-crashes (Task Manager kill, BSOD, forced reboot) the
# before-quit handler never fires, so taskkill is never called.  This
# in-process runspace polls every 2 s; when the parent Electron PID vanishes
# it kills the background jobs, the Ollama process (if we started it), and
# exits this PowerShell process.
# Running inside a runspace (a managed thread) rather than Start-Job means
# the watchdog itself cannot become an orphan — it lives in our process.
if ($WatchParentPid -gt 0) {
    $watchdogPs = [System.Management.Automation.PowerShell]::Create()
    [void]$watchdogPs.AddScript({
        param([int]$ppid, [int]$selfPid, [int]$apiJobId, [int]$gqsJobId, [int]$ollamaPid)
        while ($true) {
            Start-Sleep -Seconds 2
            $parent = Get-Process -Id $ppid -ErrorAction SilentlyContinue
            if (-not $parent) {
                # Parent (Electron) is gone — clean up and exit.
                Stop-Job   -Id $apiJobId -ErrorAction SilentlyContinue
                Remove-Job -Id $apiJobId -Force -ErrorAction SilentlyContinue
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
        Receive-Job -Job $apiJob -ErrorAction SilentlyContinue
        Receive-Job -Job $gqsJob -ErrorAction SilentlyContinue
        if ($apiJob.State -eq "Failed" -or $gqsJob.State -eq "Failed") {
            Write-Host "A service stopped unexpectedly." -ForegroundColor Red
            break
        }
        Start-Sleep -Seconds 1
    }
} finally {
    Write-Host ""
    Write-Host "Shutting down..."
    Stop-Job -Job $apiJob, $gqsJob -ErrorAction SilentlyContinue
    Remove-Job -Job $apiJob, $gqsJob -Force -ErrorAction SilentlyContinue
    # Stop Ollama only when we were the ones who started it this session.
    if ($OllamaPidStarted -gt 0) {
        Stop-Process -Id $OllamaPidStarted -Force -ErrorAction SilentlyContinue
    }
    if ($watchdogRunspace) { $watchdogRunspace.Close() }
}
