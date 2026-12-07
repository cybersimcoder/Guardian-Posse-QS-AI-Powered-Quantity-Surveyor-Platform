#Requires -Version 5.1
<#
.SYNOPSIS
    Guardian Posse™ — Hub Watchdog Daemon (Windows)

.DESCRIPTION
    Windows equivalent of hub-watchdog.sh.
    Monitors all hub service ports and auto-restarts the API server and Nucleus
    encoder/decoder if they crash. Started by start-windows-hub.ps1.

.PARAMETER IntervalSeconds
    Poll interval in seconds (default: 30).

.PARAMETER LogDir
    Directory for logs (default: <repo-root>\logs).

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\hub-watchdog.ps1
    powershell -ExecutionPolicy Bypass -File scripts\offline\hub-watchdog.ps1 -IntervalSeconds 15
#>
[CmdletBinding()]
param(
    [int]   $IntervalSeconds = 30,
    [string] $LogDir = ""
)

$ErrorActionPreference = "Continue"  # watchdog must survive individual errors

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path (Join-Path $ScriptDir "..\..") -ErrorAction SilentlyContinue).Path
if (-not $LogDir) { $LogDir = Join-Path $RepoRoot "logs" }
if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir -Force | Out-Null }

$LogFile   = Join-Path $LogDir "hub-watchdog.log"
$PidFile   = Join-Path $LogDir "hub-watchdog.pid"
$LogMaxBytes = 5MB

# ── Config from .env.offline ──────────────────────────────────────────────────
function Get-EnvVar([string]$Key, [string]$Default) {
    $ef = Join-Path $RepoRoot ".env.offline"
    if (Test-Path $ef) {
        $c = Get-Content $ef -Raw -ErrorAction SilentlyContinue
        if ($c -match "(?m)^${Key}=`"?([^`"`"\r\n]+)`"?") { return $Matches[1] }
    }
    return $Default
}

$ApiPort  = [int](Get-EnvVar "PORT" "8080")
$EncPort  = [int](Get-EnvVar "NUCLEUS_ENCODER_PORT" "7340")
$DecPort  = [int](Get-EnvVar "NUCLEUS_DECODER_PORT" "7341")
$GqsPort  = 5175
$OllamaPort = 11434

$NucleusJs    = Join-Path $RepoRoot "artifacts\api-server\dist\nucleus-field-server.js"
$ApiServerJs  = Join-Path $RepoRoot "artifacts\api-server\dist\index.js"

# Write our PID
[System.IO.File]::WriteAllText($PidFile, "$PID")

# ── Helpers ───────────────────────────────────────────────────────────────────
function Write-Log([string]$Level, [string]$Message) {
    $ts   = (Get-Date -Format "yyyy-MM-ddTHH:mm:ss")
    $line = "[$ts] [$Level] $Message"

    # Rotate log if > 5 MB
    if ((Test-Path $LogFile) -and (Get-Item $LogFile).Length -ge $LogMaxBytes) {
        Move-Item $LogFile "${LogFile}.1" -Force
        Write-Log "INFO" "Log rotated"
    }

    Add-Content -Path $LogFile -Value $line -ErrorAction SilentlyContinue
    Write-Host "[WATCHDOG] [$Level] $Message"
}

function Test-Port([int]$Port) {
    try {
        $tcp = [System.Net.Sockets.TcpClient]::new("127.0.0.1", $Port)
        $tcp.Close(); return $true
    } catch { return $false }
}

# ── Service start functions ───────────────────────────────────────────────────
$script:SvcProcesses = @{}
$script:CrashCount   = @{ api = 0; encoder = 0; decoder = 0 }
$script:LastCrash    = @{ api = 0; encoder = 0; decoder = 0 }

function Start-ApiServer {
    if (-not (Test-Path $ApiServerJs)) {
        Write-Log "ERROR" "API server binary not found: $ApiServerJs"
        return
    }
    Write-Log "START" "Restarting API server on :$ApiPort"
    $env:PORT   = "$ApiPort"
    $env:HOST   = "0.0.0.0"
    $logPath    = Join-Path $LogDir "api-server.log"
    $proc = Start-Process "node" -ArgumentList "`"$ApiServerJs`"" `
        -RedirectStandardOutput $logPath -RedirectStandardError $logPath `
        -NoNewWindow -PassThru -ErrorAction SilentlyContinue
    if ($proc) {
        $script:SvcProcesses["api"] = $proc
        Write-Log "OK" "API server restarted (PID $($proc.Id))"
    }
}

function Start-NucleusEncoder {
    if (-not (Test-Path $NucleusJs)) { Write-Log "WARN" "nucleus-field-server.js not built — skipping"; return }
    Write-Log "START" "Restarting Nucleus encoder on :$EncPort"
    $env:HOST         = "0.0.0.0"
    $env:PORT         = "$EncPort"
    $env:NUCLEUS_MODE = "encoder"
    $logPath = Join-Path $LogDir "nucleus-encoder.log"
    $proc = Start-Process "node" -ArgumentList "`"$NucleusJs`"" `
        -RedirectStandardOutput $logPath -RedirectStandardError $logPath `
        -NoNewWindow -PassThru -ErrorAction SilentlyContinue
    if ($proc) {
        $script:SvcProcesses["encoder"] = $proc
        Write-Log "OK" "Nucleus encoder restarted (PID $($proc.Id))"
    }
}

function Start-NucleusDecoder {
    if (-not (Test-Path $NucleusJs)) { Write-Log "WARN" "nucleus-field-server.js not built — skipping"; return }
    Write-Log "START" "Restarting Nucleus decoder on :$DecPort"
    $env:HOST         = "0.0.0.0"
    $env:PORT         = "$DecPort"
    $env:NUCLEUS_MODE = "decoder"
    $logPath = Join-Path $LogDir "nucleus-decoder.log"
    $proc = Start-Process "node" -ArgumentList "`"$NucleusJs`"" `
        -RedirectStandardOutput $logPath -RedirectStandardError $logPath `
        -NoNewWindow -PassThru -ErrorAction SilentlyContinue
    if ($proc) {
        $script:SvcProcesses["decoder"] = $proc
        Write-Log "OK" "Nucleus decoder restarted (PID $($proc.Id))"
    }
}

function Watch-AndRestart([string]$Svc, [int]$Port, [scriptblock]$Restarter) {
    if (Test-Port $Port) { return }

    $now   = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $last  = $script:LastCrash[$Svc]
    $count = $script:CrashCount[$Svc]

    if (($now - $last) -gt 120) { $script:CrashCount[$Svc] = 0; $count = 0 }
    $script:CrashCount[$Svc]++
    $script:LastCrash[$Svc] = $now

    if ($script:CrashCount[$Svc] -le 5) {
        Write-Log "WARN" "$Svc DOWN on :$Port — crash #$($script:CrashCount[$Svc]) — restarting in 5 s"
        Start-Sleep -Seconds 5
        & $Restarter
        Start-Sleep -Seconds 3
        if (Test-Port $Port) {
            Write-Log "OK" "$Svc recovered on :$Port"
            $script:CrashCount[$Svc] = 0
        } else {
            $backoff = 15 * $script:CrashCount[$Svc]
            Write-Log "ERROR" "$Svc failed to come back — next check in ${IntervalSeconds}s (crash backoff ${backoff}s)"
        }
    } else {
        Write-Log "ERROR" "$Svc crashed $($script:CrashCount[$Svc]) times — MANUAL INTERVENTION REQUIRED"
        Write-Log "ERROR" "  Check: Get-Content '$LogDir\$Svc.log' -Tail 50"
    }
}

# ── Cleanup on Ctrl-C ─────────────────────────────────────────────────────────
$null = Register-EngineEvent PowerShell.Exiting -Action {
    Write-Log "INFO" "Watchdog stopping"
    Remove-Item $PidFile -ErrorAction SilentlyContinue
}

# ── Main loop ─────────────────────────────────────────────────────────────────
Write-Log "INFO" "Guardian Posse Hub Watchdog started (interval ${IntervalSeconds}s)"
Write-Log "INFO" "  API :$ApiPort  Encoder :$EncPort  Decoder :$DecPort  GQS :$GqsPort  Ollama :$OllamaPort"

$Tick = 0
while ($true) {
    Start-Sleep -Seconds $IntervalSeconds
    $Tick++

    Watch-AndRestart "api"     $ApiPort  { Start-ApiServer }
    Watch-AndRestart "encoder" $EncPort  { Start-NucleusEncoder }
    Watch-AndRestart "decoder" $DecPort  { Start-NucleusDecoder }

    if (-not (Test-Port $GqsPort))    { Write-Log "WARN" "Guardian QS UI DOWN on :$GqsPort (not auto-restarted)" }
    if (-not (Test-Port $OllamaPort)) { Write-Log "WARN" "Ollama DOWN on :$OllamaPort (not auto-restarted)" }

    if ($Tick % 10 -eq 0) {
        Write-Log "INFO" "Status — api:$(if(Test-Port $ApiPort){'UP'}else{'DOWN'}) enc:$(if(Test-Port $EncPort){'UP'}else{'DOWN'}) dec:$(if(Test-Port $DecPort){'UP'}else{'DOWN'}) gqs:$(if(Test-Port $GqsPort){'UP'}else{'DOWN'}) ollama:$(if(Test-Port $OllamaPort){'UP'}else{'DOWN'})"
    }
}
