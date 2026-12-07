#Requires -Version 5.1
<#
.SYNOPSIS
    Configure a Windows PC or Server as a Guardian Posse Pi Mesh Hub.

.DESCRIPTION
    Runs on top of install-windows.ps1 (which installs PostgreSQL, Ollama, and
    Node.js).  This script adds the Hub-specific environment layer:

      - NODE_ROLE=hub          tell the API server it is the mesh hub
      - HOST=0.0.0.0           listen on all interfaces so Pi nodes can reach it
      - PI_HUB_MODE=1          enable Pi SSE receipt ingest
      - NUCLEUS_HUB=1          activate the Nucleus codec receipt engine
      - AI_PROVIDER_DEFAULT=local  use the local Ollama model

    It then auto-detects the machine's local network IP, writes hub-info.env
    (the file you copy to each Pi so it knows where to connect), and prints the
    exact command to paste on each Pi field node.

    Prerequisites:
      1. Run install-windows.ps1 first (installs PostgreSQL, Ollama, Node.js)
         powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1
      2. Re-run this script to promote the existing install to Hub role.

    Safe to re-run: every step checks before changing.

.PARAMETER HubPort
    HTTP port the Hub API listens on (default: 8080).  Must match the PORT in
    .env.offline.

.PARAMETER HubIp
    Override the auto-detected local IP.  Useful on multi-NIC machines or when
    you want Pi nodes to connect through a specific interface (e.g. a static LAN
    IP vs. the Wi-Fi address).

.PARAMETER NoHubInfo
    Skip writing hub-info.env.  Use when the file already exists and you do not
    want it overwritten.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows-hub.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows-hub.ps1 -HubIp 192.168.1.42

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows-hub.ps1 -HubPort 9090

.NOTES
    Pi nodes connect to this hub by running:
      bash scripts/offline/install-field-agent.sh --hub-url http://<HUB_IP>:<HUB_PORT>

    Windows Edge Agent (no Pi hardware):
      If your edge devices are Windows machines rather than Raspberry Pis, they
      run the same Node.js field-encoder process.  See scripts\offline\README-windows-hub.md
      for the mixed-fleet guide (Windows Hub + Pi nodes + Windows edge agents).

    Mac users:
      Use scripts/offline/install-mac-hub.sh instead — it is optimised for
      Apple Silicon unified memory and includes a launchd autostart service.
#>
[CmdletBinding()]
param(
    [int]    $HubPort  = 8080,
    [string] $HubIp    = "",
    [switch] $NoHubInfo
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ── Paths ─────────────────────────────────────────────────────────────────────
$ScriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot    = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$EnvFile     = Join-Path $RepoRoot ".env.offline"
$HubInfoFile = Join-Path $RepoRoot "hub-info.env"

# ── Helpers ───────────────────────────────────────────────────────────────────
function Write-Step([string]$msg)  { Write-Host "`n── $msg" -ForegroundColor Cyan }
function Write-Ok([string]$msg)    { Write-Host "  ✓ $msg" -ForegroundColor Green }
function Write-Info([string]$msg)  { Write-Host "  → $msg" }
function Write-Warn([string]$msg)  { Write-Host "  ⚠ $msg" -ForegroundColor Yellow }
function Abort([string]$msg)       { Write-Host "`nERROR: $msg" -ForegroundColor Red; exit 1 }

function Get-EnvVar([string]$Key) {
    if (-not (Test-Path $EnvFile)) { return "" }
    $lines = Get-Content $EnvFile -Raw -ErrorAction SilentlyContinue
    if ($lines -match "(?m)^${Key}=(.*)$") { return $Matches[1].Trim('"') }
    return ""
}

function Set-EnvVar([string]$Key, [string]$Value) {
    if (Test-Path $EnvFile) {
        # Check read-only
        $fi = Get-Item $EnvFile
        if ($fi.IsReadOnly) {
            Abort ".env.offline is read-only.`nRun: attrib -R `"$EnvFile`""
        }
        $content = Get-Content $EnvFile -Raw -ErrorAction SilentlyContinue
        if ($null -eq $content) { $content = "" }
        if ($content -match "(?m)^${Key}=") {
            $content = $content -replace "(?m)^${Key}=.*", "${Key}=${Value}"
            Set-Content -Path $EnvFile -Value $content.TrimEnd() -NoNewline -Encoding UTF8
        } else {
            Add-Content -Path $EnvFile -Value "${Key}=${Value}" -Encoding UTF8
        }
    } else {
        Add-Content -Path $EnvFile -Value "${Key}=${Value}" -Encoding UTF8
    }
}

# ── Banner ────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  Guardian Posse™ — Windows Hub Setup" -ForegroundColor Cyan
Write-Host "  ──────────────────────────────────────────────────────────" -ForegroundColor DarkCyan
Write-Host "  Role   : Pi Mesh Hub (Pi nodes connect to this Windows machine)"
Write-Host "  Script : install-windows-hub.ps1"
Write-Host "  Prereq : install-windows.ps1 must have been run first"
Write-Host "  ──────────────────────────────────────────────────────────" -ForegroundColor DarkCyan
Write-Host ""

# ── Guard: base install must exist ───────────────────────────────────────────
Write-Step "1. Checking base install"
if (-not (Test-Path $EnvFile)) {
    Abort ".env.offline not found.`nRun install-windows.ps1 first:`n  powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1"
}
Write-Ok ".env.offline found at $EnvFile"

# Verify Node.js is present
if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
    Abort "Node.js not found.  Run install-windows.ps1 first."
}
Write-Ok "Node.js $(node --version)"

# Verify PostgreSQL
$pgService = Get-Service -Name "postgresql*" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $pgService) {
    Abort "PostgreSQL service not found.  Run install-windows.ps1 first."
}
Write-Ok "PostgreSQL service: $($pgService.Name) [$($pgService.Status)]"

# ── Step 2: Write hub-specific env vars ───────────────────────────────────────
Write-Step "2. Writing Hub environment variables"

# Hub-specific keys (mirrors install-mac-hub.sh SYNC-MARKER: hub-keys-update)
$hubKeys = @{
    "HOST"                    = "0.0.0.0"
    "NODE_ROLE"               = "hub"
    "PI_HUB_MODE"             = "1"
    "NUCLEUS_HUB"             = "1"
    "AI_PROVIDER_DEFAULT"     = "local"
    "NUCLEUS_ENCODER_URL"     = "http://localhost:7340"
    "NUCLEUS_DECODER_URL"     = "http://localhost:7341"
    "NUCLEUS_CODEBOOK_PATH"   = "$RepoRoot\.nucleus\codebook.json".Replace("\", "/")
    "SPIDERCLAW_STATE_DIR"    = "$RepoRoot\.nucleus\state".Replace("\", "/")
}

foreach ($kv in $hubKeys.GetEnumerator()) {
    $existing = Get-EnvVar $kv.Key
    if ($existing -eq $kv.Value) {
        Write-Info "$($kv.Key) already set — no change"
    } else {
        Set-EnvVar $kv.Key $kv.Value
        Write-Ok "$($kv.Key)=$($kv.Value)"
    }
}

# ── Step 3: Resolve Hub IP ────────────────────────────────────────────────────
Write-Step "3. Detecting local network IP"

$resolvedIp = $HubIp
if ([string]::IsNullOrEmpty($resolvedIp)) {
    # Prefer the first non-loopback IPv4 on a private range
    $resolvedIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object {
            $_.IPAddress -notmatch "^127\." -and
            $_.IPAddress -notmatch "^169\.254\." -and
            ($_.IPAddress -match "^10\." -or
             $_.IPAddress -match "^172\.(1[6-9]|2[0-9]|3[01])\." -or
             $_.IPAddress -match "^192\.168\.")
        } |
        Sort-Object -Property InterfaceIndex |
        Select-Object -First 1 -ExpandProperty IPAddress

    if ([string]::IsNullOrEmpty($resolvedIp)) {
        # Fall back to any non-loopback IPv4
        $resolvedIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -notmatch "^127\." -and $_.IPAddress -notmatch "^169\.254\." } |
            Select-Object -First 1 -ExpandProperty IPAddress
    }

    if ([string]::IsNullOrEmpty($resolvedIp)) {
        Write-Warn "Could not auto-detect IP. Using 127.0.0.1 (Pi nodes will not be able to reach this hub)."
        Write-Warn "Re-run with: -HubIp <your-local-ip>"
        $resolvedIp = "127.0.0.1"
    }
}

$HubUrl = "http://${resolvedIp}:${HubPort}"
Write-Ok "Hub IP  : $resolvedIp"
Write-Ok "Hub URL : $HubUrl"

# ── Step 3b: Windows Firewall — open hub service ports ────────────────────────
# Without inbound rules the Windows Defender Firewall silently blocks all LAN
# connections even when services bind on 0.0.0.0, producing the "service is
# running but Pi nodes can't reach it" symptom.
Write-Step "3b. Windows Firewall — opening hub ports for LAN access"

$GpFwPorts = @(
    [PSCustomObject]@{ Port = $HubPort; Name = "GP-Hub-API";     Desc = "Guardian Posse Hub API Server" },
    [PSCustomObject]@{ Port = 5175;     Name = "GP-Hub-QS";      Desc = "Guardian QS UI" },
    [PSCustomObject]@{ Port = 7340;     Name = "GP-Nucleus-Enc"; Desc = "Nucleus Codec Encoder" },
    [PSCustomObject]@{ Port = 7341;     Name = "GP-Nucleus-Dec"; Desc = "Nucleus Codec Decoder" },
    [PSCustomObject]@{ Port = 11434;    Name = "GP-Ollama";       Desc = "Ollama Local AI" }
)

$fwAvailable = Get-Command "New-NetFirewallRule" -ErrorAction SilentlyContinue
if ($fwAvailable) {
    foreach ($rule in $GpFwPorts) {
        $ruleName = "$($rule.Name)-Inbound"
        $existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
        if ($existing) {
            Write-Info "Firewall rule already set: $($rule.Desc) (:$($rule.Port))"
        } else {
            try {
                New-NetFirewallRule `
                    -DisplayName  $ruleName `
                    -Direction    Inbound `
                    -Protocol     TCP `
                    -LocalPort    $rule.Port `
                    -Action       Allow `
                    -Profile      Any `
                    -Description  $rule.Desc | Out-Null
                Write-Ok "Firewall rule added: $($rule.Desc) (:$($rule.Port))"
            } catch {
                Write-Warn "Could not add rule for :$($rule.Port) — run PowerShell as Administrator"
                Write-Warn "Or run manually: New-NetFirewallRule -DisplayName '$ruleName' -Direction Inbound -Protocol TCP -LocalPort $($rule.Port) -Action Allow"
            }
        }
    }
} else {
    Write-Warn "New-NetFirewallRule not available (older Windows or limited permissions)"
    Write-Warn "Add inbound rules for TCP ports: $($GpFwPorts.Port -join ', ')"
    Write-Warn "Or run: powershell -ExecutionPolicy Bypass -File scripts\offline\verify-hub-ports.ps1 -Fix"
}
Write-Info "Run  powershell -File scripts\offline\verify-hub-ports.ps1  to confirm all ports are LAN-reachable"

# ── Step 4: Write hub-info.env ────────────────────────────────────────────────
Write-Step "4. Writing hub-info.env"

if (-not $NoHubInfo) {
    $hubInfoContent = @"
# Guardian Posse — Windows Hub connection info
# Generated by install-windows-hub.ps1
# Copy this file to each Pi node:
#   scp hub-info.env pi@<PI_IP>:~/hub-info.env
#
# Or set manually on each Pi:
#   export HUB_URL=$HubUrl
#
HUB_IP=$resolvedIp
HUB_PORT=$HubPort
HUB_URL=$HubUrl
NODE_ROLE=field
"@
    Set-Content -Path $HubInfoFile -Value $hubInfoContent -Encoding UTF8
    Write-Ok "hub-info.env written → $HubInfoFile"
} else {
    Write-Info "Skipped hub-info.env (-NoHubInfo)"
}

# ── Step 5: .nucleus directories ─────────────────────────────────────────────
Write-Step "5. Creating .nucleus directories"
$nucleusDirs = @(
    (Join-Path $RepoRoot ".nucleus"),
    (Join-Path $RepoRoot ".nucleus\codebook"),
    (Join-Path $RepoRoot ".nucleus\state")
)
foreach ($d in $nucleusDirs) {
    if (-not (Test-Path $d)) {
        New-Item -ItemType Directory -Path $d -Force | Out-Null
        Write-Ok "Created $d"
    } else {
        Write-Info "$d already exists"
    }
}

# The portable provisioner produces the versioned SHA-256 governed-compression
# manifest. It has no secrets or source payloads and only treats a codebook as
# governance metadata, never as a lossless NC2 input.
$portableProvisioner = Join-Path $ScriptDir "provision-governed-nucleus-runtime.sh"
$bash = Get-Command "bash" -ErrorAction SilentlyContinue
if ($bash) {
    Write-Info "Provisioning governed Nucleus runtime manifest with bash"
    & $bash.Path $portableProvisioner
    if ($LASTEXITCODE -ne 0) {
        Abort "Governed Nucleus runtime provisioning failed (exit code $LASTEXITCODE)."
    }
    Write-Ok "Governed Nucleus runtime manifest provisioned"
} else {
    Write-Warn "bash is unavailable; the governed Nucleus runtime manifest was not generated."
    Write-Warn "Install Git Bash or WSL, then run manually from the repo root:"
    Write-Warn "  bash scripts/offline/provision-governed-nucleus-runtime.sh"
}

# ── Done ──────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  ══════════════════════════════════════════════════════════" -ForegroundColor Green
Write-Host "  ✓  Windows Hub configuration complete" -ForegroundColor Green
Write-Host "  ══════════════════════════════════════════════════════════" -ForegroundColor Green
Write-Host ""
Write-Host "  Hub URL  : $HubUrl" -ForegroundColor Cyan
Write-Host "  hub-info : $HubInfoFile" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Start the Hub:" -ForegroundColor White
Write-Host "    powershell -ExecutionPolicy Bypass -File scripts\offline\start-windows-hub.ps1" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Connect each Pi to this Hub:" -ForegroundColor White
Write-Host "    scp hub-info.env pi@<PI_IP>:~/hub-info.env" -ForegroundColor Yellow
Write-Host "    ssh pi@<PI_IP> 'bash ~/scripts/offline/install-field-agent.sh --hub-url $HubUrl'" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Connect a Mac Mini edge server to this Hub:" -ForegroundColor White
Write-Host "    # On the Mac Mini:" -ForegroundColor DarkGray
Write-Host "    export HUB_URL=$HubUrl" -ForegroundColor Yellow
Write-Host "    bash scripts/offline/install-field-agent.sh --hub-url $HubUrl" -ForegroundColor Yellow
Write-Host ""
Write-Host "  ──────────────────────────────────────────────────────────" -ForegroundColor DarkCyan
Write-Host "  Platforms: Windows Hub + SovereignPi nodes is the standard" -ForegroundColor DarkGray
Write-Host "  configuration for Windows users.  Mac Mini can also serve" -ForegroundColor DarkGray
Write-Host "  as an edge agent by pointing its field-agent script at this" -ForegroundColor DarkGray
Write-Host "  Windows Hub URL.  The Pi Hub remains on your Mac separately." -ForegroundColor DarkGray
Write-Host ""
