#Requires -Version 5.1
<#
.SYNOPSIS
    Guardian Posse™ — Hub Port Verification & Firewall Opener (Windows)

.DESCRIPTION
    Windows equivalent of scripts/offline/verify-hub-ports.sh.

    Checks every hub service port for:
      1. Local availability  (is the process listening on localhost?)
      2. Network reachability (can LAN clients reach it — not just localhost?)
      3. Windows Defender Firewall (is a rule missing or blocked?)

    Run this any time services appear to be up locally but unreachable from
    Pi nodes, laptops, or other machines on the same network.

.PARAMETER Fix
    Add Windows Defender Firewall inbound rules for all hub ports.
    Requires the script to be run as Administrator.

.PARAMETER Quiet
    Suppress the banner; machine-readable output only.

.PARAMETER HubIp
    Override the auto-detected LAN IP (useful on multi-NIC machines).

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\verify-hub-ports.ps1
    powershell -ExecutionPolicy Bypass -File scripts\offline\verify-hub-ports.ps1 -Fix
    powershell -ExecutionPolicy Bypass -File scripts\offline\verify-hub-ports.ps1 -HubIp 192.168.1.100

.NOTES
    Exit codes:
      0 — all network-exposed ports are LAN-reachable
      1 — one or more ports are blocked or not listening
      2 — firewall rules were applied (-Fix); restart services then re-run
#>
[CmdletBinding()]
param(
    [switch] $Fix,
    [switch] $Quiet,
    [string] $HubIp = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ── Helpers ───────────────────────────────────────────────────────────────────
function Write-Ok([string]$m)   { Write-Host "  ✔  $m" -ForegroundColor Green }
function Write-Fail([string]$m) { Write-Host "  ✖  $m" -ForegroundColor Red; $script:Issues++ }
function Write-Warn([string]$m) { Write-Host "  ⚠  $m" -ForegroundColor Yellow }
function Write-Info([string]$m) { Write-Host "  ·  $m" -ForegroundColor Cyan }
function Write-Sep               { Write-Host "  ──────────────────────────────────────────" -ForegroundColor DarkGray }
function Write-Step([string]$m)  { Write-Host "`n── $m" -ForegroundColor White }

$script:Issues = 0

# ── Banner ────────────────────────────────────────────────────────────────────
if (-not $Quiet) {
    Write-Host ""
    Write-Host "  ╔══════════════════════════════════════════════════════════╗" -ForegroundColor Yellow
    Write-Host "  ║  Guardian Posse™  ·  Hub Port Verification (Windows)    ║" -ForegroundColor Yellow
    Write-Host "  ║  Network reachability + firewall check for all services  ║" -ForegroundColor Yellow
    Write-Host "  ╚══════════════════════════════════════════════════════════╝" -ForegroundColor Yellow
    Write-Host ""
}

# ── Detect LAN IP ─────────────────────────────────────────────────────────────
if (-not [string]::IsNullOrEmpty($HubIp)) {
    $LanIp = $HubIp
} else {
    $LanIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object {
            $_.IPAddress -notmatch "^127\." -and
            $_.IPAddress -notmatch "^169\.254\." -and
            ($_.IPAddress -match "^10\." -or
             $_.IPAddress -match "^172\.(1[6-9]|2[0-9]|3[01])\." -or
             $_.IPAddress -match "^192\.168\.")
        } |
        Sort-Object -Property InterfaceIndex |
        Select-Object -First 1 -ExpandProperty IPAddress

    if ([string]::IsNullOrEmpty($LanIp)) {
        $LanIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -notmatch "^127\." -and $_.IPAddress -notmatch "^169\.254\." } |
            Select-Object -First 1 -ExpandProperty IPAddress
    }
}

$LanCheckPossible = $true
if ([string]::IsNullOrEmpty($LanIp)) {
    Write-Warn "Could not detect LAN IP — only localhost checks will run"
    Write-Warn "Pass -HubIp 192.168.x.x to force the correct interface"
    $LanIp = "127.0.0.1"
    $LanCheckPossible = $false
}

# ── Port test helpers ─────────────────────────────────────────────────────────
function Test-LocalPort([int]$Port) {
    try {
        $tcp = [System.Net.Sockets.TcpClient]::new("127.0.0.1", $Port)
        $tcp.Close(); return $true
    } catch { return $false }
}

function Test-LanPort([string]$Ip, [int]$Port) {
    try {
        $tcp = [System.Net.Sockets.TcpClient]::new($Ip, $Port)
        $tcp.Close(); return $true
    } catch { return $false }
}

# ── Read port env overrides ───────────────────────────────────────────────────
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = (Resolve-Path (Join-Path $ScriptDir "..\..") -ErrorAction SilentlyContinue).Path
$EnvFile   = Join-Path $RepoRoot ".env.offline"

function Get-PortVar([string]$Key, [string]$Default) {
    if (Test-Path $EnvFile) {
        $content = Get-Content $EnvFile -Raw -ErrorAction SilentlyContinue
        if ($content -match "(?m)^${Key}=`"?([0-9]+)`"?") { return $Matches[1] }
    }
    return $Default
}

$ApiPort   = [int](Get-PortVar "PORT" "8080")
$GqsPort   = [int](Get-PortVar "GQS_PORT" "5175")
$EncPort   = [int](Get-PortVar "NUCLEUS_ENCODER_PORT" "7340")
$DecPort   = [int](Get-PortVar "NUCLEUS_DECODER_PORT" "7341")

# Format: Port, Label, NetworkExposed
$PortDefs = @(
    [PSCustomObject]@{ Port = $ApiPort; Label = "API Server (all GP families)";    LanExposed = $true  },
    [PSCustomObject]@{ Port = $GqsPort; Label = "Guardian QS UI";                   LanExposed = $true  },
    [PSCustomObject]@{ Port = $EncPort; Label = "Nucleus Codec Encoder";            LanExposed = $true  },
    [PSCustomObject]@{ Port = $DecPort; Label = "Nucleus Codec Decoder";            LanExposed = $true  },
    [PSCustomObject]@{ Port = 11434;    Label = "Ollama (local AI)";                LanExposed = $true  },
    [PSCustomObject]@{ Port = 5432;     Label = "PostgreSQL (localhost-only)";      LanExposed = $false }
)

# ── Step 1: Windows Defender Firewall state ───────────────────────────────────
Write-Step "1. Windows Defender Firewall"

$FwProfiles  = Get-NetFirewallProfile -ErrorAction SilentlyContinue
$FwOn        = $false
$BlockedPorts = @()

if ($FwProfiles) {
    $activeProfiles = $FwProfiles | Where-Object { $_.Enabled -eq $true }
    if ($activeProfiles) {
        Write-Warn "Windows Defender Firewall is ENABLED on: $($activeProfiles.Name -join ', ') — inbound connections may be blocked"
        $FwOn = $true
    } else {
        Write-Ok "Windows Defender Firewall is disabled — no inbound blocks"
    }
} else {
    Write-Info "Could not query firewall state (Get-NetFirewallProfile not available)"
}

Write-Sep

# ── Step 2: Per-port verification ────────────────────────────────────────────
Write-Step "2. Port-by-port verification  (hub LAN IP: $LanIp)"
Write-Host ""

$NotListening = @()

foreach ($pd in $PortDefs) {
    $portStr  = $pd.Port.ToString().PadRight(6)
    $labelStr = $pd.Label.PadRight(35)
    Write-Host "  $portStr  $labelStr" -NoNewline

    if (-not (Test-LocalPort $pd.Port)) {
        Write-Host "  NOT RUNNING" -ForegroundColor Red
        $NotListening += $pd.Port
        $script:Issues++
        continue
    }

    if ($pd.LanExposed -and $LanCheckPossible -and $LanIp -ne "127.0.0.1") {
        if (Test-LanPort $LanIp $pd.Port) {
            Write-Host "  OPEN" -ForegroundColor Green
        } else {
            Write-Host "  BLOCKED (running locally, unreachable from network)" -ForegroundColor Red
            Write-Host "         ⚠ Windows Firewall inbound rule missing for :$($pd.Port)" -ForegroundColor Yellow
            if (-not $Fix) {
                Write-Host "           Fix: powershell -File scripts\offline\verify-hub-ports.ps1 -Fix" -ForegroundColor DarkYellow
            }
            $BlockedPorts += $pd.Port
            $script:Issues++
        }
    } else {
        Write-Host "  LISTENING" -ForegroundColor Green -NoNewline
        if (-not $pd.LanExposed) { Write-Host "  (localhost-only — not network-exposed)" -ForegroundColor DarkGray }
        else { Write-Host "" }
    }
}

Write-Sep

# ── Step 3: -Fix — add firewall rules ────────────────────────────────────────
if ($Fix -and $BlockedPorts.Count -gt 0) {
    Write-Step "3. Applying Windows Firewall inbound rules (-Fix mode)"

    $FwRuleMap = @{
        $ApiPort = @{ Name = "GP-Hub-API-Inbound";     Desc = "Guardian Posse Hub API Server" }
        $GqsPort = @{ Name = "GP-Hub-QS-Inbound";      Desc = "Guardian QS UI" }
        $EncPort = @{ Name = "GP-Nucleus-Enc-Inbound"; Desc = "Nucleus Codec Encoder" }
        $DecPort = @{ Name = "GP-Nucleus-Dec-Inbound"; Desc = "Nucleus Codec Decoder" }
        11434    = @{ Name = "GP-Ollama-Inbound";      Desc = "Ollama Local AI" }
    }

    $fwAvailable = Get-Command "New-NetFirewallRule" -ErrorAction SilentlyContinue
    if (-not $fwAvailable) {
        Write-Warn "New-NetFirewallRule not available. Run PowerShell as Administrator."
        exit 1
    }

    foreach ($port in $BlockedPorts) {
        $ruleInfo = $FwRuleMap[$port]
        if (-not $ruleInfo) { $ruleInfo = @{ Name = "GP-Custom-$port-Inbound"; Desc = "Guardian Posse port $port" } }

        $existing = Get-NetFirewallRule -DisplayName $ruleInfo.Name -ErrorAction SilentlyContinue
        if ($existing) {
            Write-Ok "Rule already exists: $($ruleInfo.Desc) (:$port)"
        } else {
            try {
                New-NetFirewallRule `
                    -DisplayName  $ruleInfo.Name `
                    -Direction    Inbound `
                    -Protocol     TCP `
                    -LocalPort    $port `
                    -Action       Allow `
                    -Profile      Any `
                    -Description  $ruleInfo.Desc | Out-Null
                Write-Ok "Added inbound rule: $($ruleInfo.Desc) (:$port)"
            } catch {
                Write-Warn "Failed to add rule for :$port — $($_.Exception.Message)"
                Write-Warn "Run PowerShell as Administrator and retry"
            }
        }
    }

    Write-Host ""
    Write-Warn "Firewall rules applied. Restart hub services for changes to take effect:"
    Write-Info "  powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows-hub.ps1"
    Write-Info "Then re-run: powershell -File scripts\offline\verify-hub-ports.ps1"
    Write-Host ""
    exit 2
}

if ($Fix -and $BlockedPorts.Count -eq 0) {
    Write-Ok "-Fix requested but no blocked ports found — nothing to change"
}

# ── Step 3 (no -Fix): remediation hints ─────────────────────────────────────
if ($NotListening.Count -gt 0 -or $BlockedPorts.Count -gt 0) {
    Write-Step "3. Remediation"

    if ($NotListening.Count -gt 0) {
        Write-Host ""
        Write-Warn "Services not running — restart the hub:"
        Write-Info "  powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows-hub.ps1"
    }

    if ($BlockedPorts.Count -gt 0) {
        $portList = $BlockedPorts -join ", "
        Write-Host ""
        Write-Warn "Ports blocked at network level: $portList"
        Write-Host ""
        Write-Info "Quick fix (adds Windows Firewall inbound rules):"
        Write-Info "  powershell -ExecutionPolicy Bypass -File scripts\offline\verify-hub-ports.ps1 -Fix"
        Write-Host ""
        Write-Info "Manual option (netsh, run as Administrator):"
        foreach ($p in $BlockedPorts) {
            Write-Info "  netsh advfirewall firewall add rule name=`"GP-Port-$p`" dir=in action=allow protocol=TCP localport=$p"
        }
    }
}

# ── Summary ───────────────────────────────────────────────────────────────────
Write-Sep
Write-Host ""
if ($script:Issues -eq 0) {
    Write-Ok "All hub ports are LAN-reachable — Pi nodes can connect to all services"
    if (-not $Quiet) {
        Write-Host ""
        Write-Host "  Hub LAN IP : $LanIp" -ForegroundColor DarkGray
        Write-Host "  API Server : http://${LanIp}:${ApiPort}" -ForegroundColor DarkGray
        Write-Host "  Guardian QS: http://${LanIp}:${GqsPort}" -ForegroundColor DarkGray
        Write-Host "  Nucleus Enc: http://${LanIp}:${EncPort}" -ForegroundColor DarkGray
        Write-Host "  Nucleus Dec: http://${LanIp}:${DecPort}" -ForegroundColor DarkGray
        Write-Host "  Ollama     : http://${LanIp}:11434" -ForegroundColor DarkGray
    }
    Write-Host ""
    exit 0
} else {
    Write-Fail "$($script:Issues) issue(s) found — see remediation steps above"
    Write-Host ""
    exit 1
}
