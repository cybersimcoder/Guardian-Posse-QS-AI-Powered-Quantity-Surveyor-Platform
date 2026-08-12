#Requires -Version 5.1
<#
.SYNOPSIS
    Start the Guardian Posse Pi Mesh Hub on Windows.

.DESCRIPTION
    Windows equivalent of scripts/offline/start-hub-full.sh.

    Start order:
      1. PostgreSQL (pg service or pg_ctl)
      2. Ollama (local AI model server)
      3. Nucleus codec services (encoder :7340, decoder :7341) if built
      4. Guardian Posse API server (Pi mesh hub + receipt engine)

    Requires install-windows.ps1 AND install-windows-hub.ps1 to have been run.

.PARAMETER NoOpen
    Skip automatic browser launch.

.PARAMETER StatusOnly
    Print service status and exit without starting anything.

.PARAMETER Quiet
    Suppress the banner; machine-readable output only.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows-hub.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows-hub.ps1 -NoOpen
#>
[CmdletBinding()]
param(
    [switch] $NoOpen,
    [switch] $StatusOnly,
    [switch] $Quiet
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$EnvFile   = if ($env:OFFLINE_ENV_FILE) { $env:OFFLINE_ENV_FILE } else { Join-Path $RepoRoot ".env.offline" }

function Write-Banner([string]$msg) { if (-not $Quiet) { Write-Host $msg -ForegroundColor Cyan } }
function Write-Ok([string]$msg)     { Write-Host "  ✓ $msg" -ForegroundColor Green }
function Write-Warn([string]$msg)   { Write-Host "  ⚠ $msg" -ForegroundColor Yellow }
function Write-Step([string]$msg)   { if (-not $Quiet) { Write-Host "`n── $msg" -ForegroundColor Cyan } }
function Abort([string]$msg)        { Write-Host "`nERROR: $msg" -ForegroundColor Red; exit 1 }

function Get-EnvVar([string]$Key) {
    if (-not (Test-Path $EnvFile)) { return "" }
    $content = Get-Content $EnvFile -Raw -ErrorAction SilentlyContinue
    if ($content -match "(?m)^${Key}=""?([^""`n]+)""?") { return $Matches[1] }
    if ($content -match "(?m)^${Key}=(.*)$") { return $Matches[1].Trim('"') }
    return ""
}

# ── Banner ────────────────────────────────────────────────────────────────────
if (-not $Quiet) {
    Write-Host ""
    Write-Host "  Guardian Posse™ — Windows Hub Startup" -ForegroundColor Cyan
    Write-Host "  ──────────────────────────────────────────────────────────" -ForegroundColor DarkCyan
}

# ── Guards ────────────────────────────────────────────────────────────────────
if (-not (Test-Path $EnvFile)) {
    Abort ".env.offline not found.`nRun install-windows.ps1 then install-windows-hub.ps1 first."
}

$nodeRole = Get-EnvVar "NODE_ROLE"
if ($nodeRole -ne "hub") {
    Abort ".env.offline has NODE_ROLE='$nodeRole' (expected 'hub').`nRun install-windows-hub.ps1 to promote this install to Hub role."
}

$hubPort  = Get-EnvVar "PORT"
if ([string]::IsNullOrEmpty($hubPort)) { $hubPort = "8080" }
$hubUrl   = "http://localhost:${hubPort}"

# ── Status check ──────────────────────────────────────────────────────────────
function Test-PortOpen([int]$port) {
    try {
        $tcp = [System.Net.Sockets.TcpClient]::new("127.0.0.1", $port)
        $tcp.Close(); return $true
    } catch { return $false }
}

if ($StatusOnly) {
    Write-Host "  PostgreSQL : $( if ((Get-Service -Name 'postgresql*' -EA SilentlyContinue | Where-Object Status -eq 'Running')) { 'RUNNING' } else { 'STOPPED' })"
    Write-Host "  Ollama     : $( if (Test-PortOpen 11434) { 'RUNNING (:11434)' } else { 'STOPPED' })"
    Write-Host "  Hub API    : $( if (Test-PortOpen ([int]$hubPort)) { "RUNNING ($hubUrl)" } else { 'STOPPED' })"
    Write-Host "  Encoder    : $( if (Test-PortOpen 7340) { 'RUNNING (:7340)' } else { 'NOT STARTED' })"
    exit 0
}

# ── Step 1: PostgreSQL ────────────────────────────────────────────────────────
Write-Step "1. PostgreSQL"
$pgSvc = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($pgSvc) {
    if ($pgSvc.Status -ne "Running") {
        Write-Banner "  Starting $($pgSvc.Name)…"
        Start-Service $pgSvc.Name
        Start-Sleep -Seconds 2
    }
    Write-Ok "$($pgSvc.Name) running"
} else {
    # Try pg_ctl (non-service install)
    $pgCtl = Get-Command "pg_ctl" -ErrorAction SilentlyContinue
    if ($pgCtl) {
        $pgData = $env:PGDATA
        if ($pgData -and (Test-Path $pgData)) {
            & pg_ctl start -D $pgData -l (Join-Path $RepoRoot "logs\postgres.log") 2>&1 | Out-Null
            Start-Sleep -Seconds 2
            Write-Ok "pg_ctl started (PGDATA=$pgData)"
        } else {
            Write-Warn "PGDATA not set or not found — PostgreSQL may already be running"
        }
    } else {
        Write-Warn "PostgreSQL service/pg_ctl not found — assuming already running"
    }
}

# ── Step 2: Ollama ────────────────────────────────────────────────────────────
Write-Step "2. Ollama (local AI)"
if (Test-PortOpen 11434) {
    Write-Ok "Ollama already running on :11434"
} else {
    $ollamaCmd = Get-Command "ollama" -ErrorAction SilentlyContinue
    if ($ollamaCmd) {
        Write-Banner "  Starting Ollama…"
        Start-Process "ollama" -ArgumentList "serve" -WindowStyle Hidden
        Start-Sleep -Seconds 3
        if (Test-PortOpen 11434) { Write-Ok "Ollama started" }
        else { Write-Warn "Ollama may still be starting — check Task Manager if AI features fail" }
    } else {
        Write-Warn "Ollama not found — install via: winget install Ollama.Ollama"
    }
}

# ── Step 3: Nucleus codec (if built) ─────────────────────────────────────────
Write-Step "3. Nucleus codec services"
$codebookPath = Join-Path $RepoRoot ".nucleus\codebook.json"
$startScript  = Join-Path $RepoRoot "scripts\offline\start.sh"
if (Test-PortOpen 7340) {
    Write-Ok "Nucleus encoder already running on :7340"
} elseif (Test-Path $codebookPath) {
    Write-Warn "Nucleus codebook exists but encoder not running."
    Write-Warn "Start manually: node scripts\offline\nucleus-server.js (if present)"
} else {
    Write-Info "  Nucleus codebook not built — skipping encoder/decoder"
    Write-Info "  (Nucleus will run in pass-through mode — governance chain still active)"
}

# ── Step 4: Hub API server ────────────────────────────────────────────────────
Write-Step "4. Guardian Posse Hub API server"

if (Test-PortOpen ([int]$hubPort)) {
    Write-Ok "Hub API already running at $hubUrl"
} else {
    # Load .env.offline into current process environment
    $envContent = Get-Content $EnvFile -Raw -ErrorAction SilentlyContinue
    if ($envContent) {
        foreach ($line in ($envContent -split "`n")) {
            $line = $line.Trim()
            if ($line -match "^([A-Z_][A-Z0-9_]*)=(.*)$" -and -not $line.StartsWith("#")) {
                $k = $Matches[1]; $v = $Matches[2].Trim('"')
                [System.Environment]::SetEnvironmentVariable($k, $v, "Process")
            }
        }
    }

    Write-Banner "  Starting Hub API (pnpm --filter @workspace/api-server run start)…"
    $logDir = Join-Path $RepoRoot "logs"
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
    $logFile = Join-Path $logDir "hub-api.log"

    $proc = Start-Process "pnpm" `
        -ArgumentList "--filter", "@workspace/api-server", "run", "start" `
        -WorkingDirectory $RepoRoot `
        -RedirectStandardOutput $logFile `
        -RedirectStandardError  $logFile `
        -WindowStyle Hidden `
        -PassThru

    # Poll for readiness (up to 30 s)
    $waited = 0
    while ($waited -lt 30 -and -not (Test-PortOpen ([int]$hubPort))) {
        Start-Sleep -Seconds 1; $waited++
        Write-Host "." -NoNewline
    }
    Write-Host ""

    if (Test-PortOpen ([int]$hubPort)) {
        Write-Ok "Hub API running at $hubUrl (PID $($proc.Id))"
    } else {
        Write-Warn "Hub API did not open :$hubPort in 30 s — check logs\hub-api.log"
    }
}

# ── Summary ───────────────────────────────────────────────────────────────────
$hubInfoFile = Join-Path $RepoRoot "hub-info.env"
$hubInfoLine = if (Test-Path $hubInfoFile) { "  hub-info  : $hubInfoFile`n  Copy to Pi: scp hub-info.env pi@<PI_IP>:~/hub-info.env" } else { "  Run install-windows-hub.ps1 to generate hub-info.env" }

Write-Host ""
Write-Host "  ══════════════════════════════════════════════════════════" -ForegroundColor Green
Write-Host "  ✓  Guardian Posse Windows Hub is running" -ForegroundColor Green
Write-Host "  ══════════════════════════════════════════════════════════" -ForegroundColor Green
Write-Host ""
Write-Host "  Hub URL   : $hubUrl" -ForegroundColor Cyan
Write-Host $hubInfoLine
Write-Host ""

if (-not $NoOpen -and -not $env:OFFLINE_NO_BROWSER) {
    Start-Sleep -Seconds 1
    Start-Process $hubUrl
    Write-Ok "Browser opened"
}

Write-Host "  Pi node connect command:" -ForegroundColor White
Write-Host "    bash scripts/offline/install-field-agent.sh --hub-url <HUB_URL_FROM_hub-info.env>" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Mac Mini edge → this Windows Hub:" -ForegroundColor White
Write-Host "    export HUB_URL=<this-machine-ip>:$hubPort" -ForegroundColor Yellow
Write-Host "    bash scripts/offline/install-field-agent.sh --hub-url \$HUB_URL" -ForegroundColor Yellow
Write-Host ""
