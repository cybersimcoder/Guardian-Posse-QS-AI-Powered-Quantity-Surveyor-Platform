#Requires -Version 5.1
<#
.SYNOPSIS
    Configure a Windows PC or Server as a Guardian Posse Pi Mesh Hub.

.DESCRIPTION
    Runs on top of install-windows.ps1 (which installs PostgreSQL, Ollama, and
    Node.js).  This script adds the Hub-specific environment layer:

      - NODE_ROLE=hub          tell the API server it is the mesh hub
      - HOST=127.0.0.1         local-only unless -EnableLanAccess is explicit
      - PI_HUB_MODE=1          enable Pi SSE receipt ingest
      - NUCLEUS_HUB=1          activate the Nucleus codec receipt engine
      - AI_PROVIDER_DEFAULT=local  use the local Ollama model

    LAN opt-in binds an assigned private IPv4 address and opens only the Hub API
    (and optionally -ExposeUi) to LocalSubnet on Private/Domain profiles.
    No Ollama/Nucleus inbound exceptions are added. This configures a candidate; managed
    Windows start/apply remains blocked pending application shutdown qualification.

    Prerequisites:
      1. Run install-windows.ps1 first (installs PostgreSQL, Ollama, Node.js)
         powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1
      2. Re-run this script to promote the existing install to Hub role.

    Safe to re-run: every step checks before changing.

.PARAMETER HubPort
    HTTP port the Hub API listens on. Omitted: preserve PORT, defaulting to 8080.
    Explicit: update PORT and the connection-info file together.

.PARAMETER HubIp
    Override the auto-detected local IP.  Useful on multi-NIC machines or when
    you want Pi nodes to connect through a specific interface (e.g. a static LAN
    IP vs. the Wi-Fi address).

.PARAMETER NoHubInfo
    Skip writing hub-info.env.  Use when the file already exists and you do not
    want it overwritten.

.PARAMETER EnableLanAccess
    Explicitly bind an assigned private IPv4 address and permit the API from
    LocalSubnet on Private/Domain firewall profiles. Omitted: loopback only.

.PARAMETER ExposeUi
    Separately permit the configured Guardian UI port; requires -EnableLanAccess.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows-hub.ps1

.EXAMPLE
    powershell -NoProfile -File scripts\offline\install-windows-hub.ps1 -EnableLanAccess -HubIp 192.168.1.42

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows-hub.ps1 -HubPort 9090

.NOTES
    Pi nodes connect to this hub by running:
      bash scripts/offline/install-field-agent.sh --hub-url http://<HUB_IP>:<HUB_PORT>

    Windows Edge Agent (no Pi hardware):
      If your edge devices are Windows machines rather than Raspberry Pis, they
      require their own qualified release and enrollment. See the canonical
      docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md.

    Mac users:
      Use scripts/offline/install-mac-hub.sh instead — it is optimised for
      Apple Silicon unified memory and includes a launchd autostart service.
#>
[CmdletBinding()]
param(
    [ValidateRange(1,65535)][int] $HubPort = 8080,
    [string] $HubIp    = "",
    [switch] $NoHubInfo,
    [switch] $EnableLanAccess,
    [switch] $ExposeUi
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ── Paths ─────────────────────────────────────────────────────────────────────
$ScriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot    = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$EnvFile     = Join-Path $RepoRoot ".env.offline"
$HubInfoFile = Join-Path $RepoRoot "hub-info.env"
. (Join-Path $ScriptDir "windows-install-common.ps1")

# ── Helpers ───────────────────────────────────────────────────────────────────
function Write-Step([string]$msg)  { Write-Host "`n== $msg" -ForegroundColor Cyan }
function Write-Ok([string]$msg)    { Write-Host "  OK $msg" -ForegroundColor Green }
function Write-Info([string]$msg)  { Write-Host "  -> $msg" }
function Write-Warn([string]$msg)  { Write-Host "  !! $msg" -ForegroundColor Yellow }
function Abort([string]$msg)       { Write-Host "`nERROR: $msg" -ForegroundColor Red; exit 1 }

function Get-EnvVar([string]$Key) {
    return Get-InstallEnv $EnvFile $Key
}

function Set-EnvVar([string]$Key, [string]$Value) {
    Set-InstallEnv $EnvFile $Key $Value
}

# ── Banner ────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  Guardian Posse - Windows Hub Setup" -ForegroundColor Cyan
Write-Host "  ----------------------------------------------------------" -ForegroundColor DarkCyan
Write-Host "  Role   : Pi Mesh Hub (Pi nodes connect to this Windows machine)"
Write-Host "  Script : install-windows-hub.ps1"
Write-Host "  Prereq : install-windows.ps1 must have been run first"
Write-Host "  ----------------------------------------------------------" -ForegroundColor DarkCyan
Write-Host ""

# ── Guard: base install must exist ───────────────────────────────────────────
Write-Step "1. Checking base install"
Assert-InstallWindows
Assert-InstallAdministrator
if (-not (Test-Path $EnvFile)) {
    Abort ".env.offline not found.`nRun install-windows.ps1 first:`n  powershell -ExecutionPolicy Bypass -File scripts\offline\install-windows.ps1"
}
if ((Get-Item -LiteralPath $EnvFile -Force).IsReadOnly) { Abort ".env.offline is read-only; no changes made." }
if ((Get-EnvVar "SESSION_SECRET").Length -lt 32) { Abort "A persistent SESSION_SECRET of at least 32 characters is required. Run the base installer first." }
if ($ExposeUi -and -not $EnableLanAccess) { Abort "-ExposeUi also requires -EnableLanAccess." }
if (-not $PSBoundParameters.ContainsKey("HubPort")) {
    $storedPort = Get-EnvVar "PORT"
    if ($storedPort) { $HubPort = Get-InstallPort $storedPort }
}
$GuardianPort = Get-EnvVar "GUARDIAN_PORT"
if (-not $GuardianPort) { $GuardianPort = "5173" }
$GuardianPort = Get-InstallPort $GuardianPort "GUARDIAN_PORT"
if ($HubPort -eq $GuardianPort -or $HubPort -in @(7340,7341,11434)) { Abort "Hub API port collides with a local runtime port." }
$EncoderPort = Get-EnvVar "NUCLEUS_ENCODER_PORT"
if (-not $EncoderPort) { $EncoderPort = "7340" }
$DecoderPort = Get-EnvVar "NUCLEUS_DECODER_PORT"
if (-not $DecoderPort) { $DecoderPort = "7341" }
$null = Get-InstallPort $EncoderPort "NUCLEUS_ENCODER_PORT"
$null = Get-InstallPort $DecoderPort "NUCLEUS_DECODER_PORT"
if (@($HubPort, $GuardianPort, [int]$EncoderPort, [int]$DecoderPort, 11434 | Select-Object -Unique).Count -ne 5) {
    Abort "Configured runtime ports collide."
}
if (-not $NoHubInfo -and (Test-Path -LiteralPath $HubInfoFile) -and (Get-Item -LiteralPath $HubInfoFile -Force).IsReadOnly) {
    Abort "hub-info.env is read-only; no changes made."
}
# The manifest provisioner is a Bash script; require native Git Bash, not WSL
# (which has different path/identity semantics). Never silently skip this step.
$GitBash = Join-Path $env:ProgramFiles "Git\bin\bash.exe"
if (-not (Test-Path -LiteralPath $GitBash)) {
    Abort "Install approved Git for Windows with Git Bash first. Governed manifest provisioning cannot be skipped."
}
Write-Ok ".env.offline and prerequisites checked"

# Verify Node.js is present
if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
    Abort "Node.js not found.  Run install-windows.ps1 first."
}
Push-Location $RepoRoot
try { Invoke-InstallNative "pnpm" @("run", "check:runtime") "Workspace runtime policy" }
finally { Pop-Location }

# Verify the configured application connection, not an arbitrary local service.
$previousDatabaseUrl = $env:DATABASE_URL
try {
    $env:DATABASE_URL = Get-EnvVar "DATABASE_URL"
    Invoke-InstallNative "node" @((Join-Path $ScriptDir "windows-install-database.mjs"), "verify") "Application database connection"
} finally { $env:DATABASE_URL = $previousDatabaseUrl }

$resolvedIp = "127.0.0.1"
if ($EnableLanAccess) {
    $assigned = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop | Where-Object {
        $_.AddressState -eq "Preferred" -and ($_.IPAddress -match '^10\.' -or
        $_.IPAddress -match '^172\.(1[6-9]|2[0-9]|3[01])\.' -or $_.IPAddress -match '^192\.168\.')
    })
    if ($HubIp) {
        if (@($assigned | Where-Object { $_.IPAddress -ceq $HubIp }).Count -ne 1) {
            Abort "-HubIp must be a currently assigned private IPv4 address."
        }
        $resolvedIp = $HubIp
    } elseif ($assigned.Count -eq 1) { $resolvedIp = $assigned[0].IPAddress }
    else { Abort "Multiple or no private LAN addresses found; supply the intended assigned -HubIp." }
} elseif ($HubIp) { Abort "-HubIp requires explicit -EnableLanAccess." }
$HubUrl = "http://${resolvedIp}:${HubPort}"

# ── Step 2: Write hub-specific env vars ───────────────────────────────────────
Write-Step "2. Writing Hub environment variables"

# Hub-specific keys (mirrors install-mac-hub.sh SYNC-MARKER: hub-keys-update)
$hubKeys = [ordered]@{
    "HOST"                    = $resolvedIp
    "PORT"                    = "$HubPort"
    "GUARDIAN_PORT"            = "$GuardianPort"
    "NODE_ROLE"               = "hub"
    "PI_HUB_MODE"             = "1"
    "NUCLEUS_HUB"             = "1"
    "AI_PROVIDER_DEFAULT"     = "local"
    "NUCLEUS_ENCODER_URL"     = "http://127.0.0.1:$EncoderPort"
    "NUCLEUS_DECODER_URL"     = "http://127.0.0.1:$DecoderPort"
    "NUCLEUS_CODEBOOK_PATH"   = "$RepoRoot\.nucleus\codebook.json".Replace("\", "/")
    "SPIDERCLAW_STATE_DIR"    = "$RepoRoot\.nucleus\state".Replace("\", "/")
}

foreach ($kv in $hubKeys.GetEnumerator()) {
    $existing = Get-EnvVar $kv.Key
    if ($existing -and $kv.Key -in @("SPIDERCLAW_STATE_DIR", "NUCLEUS_CODEBOOK_PATH", "AI_PROVIDER_DEFAULT")) {
        Write-Info "$($kv.Key) preserved"
        continue
    }
    if ($existing -eq $kv.Value) {
        Write-Info "$($kv.Key) already set - no change"
    } else {
        Set-EnvVar $kv.Key $kv.Value
        Write-Ok "$($kv.Key)=$($kv.Value)"
    }
}

# ── Step 3: Resolve Hub IP ────────────────────────────────────────────────────
Write-Step "3. Confirming selected interface"
Write-Ok "Hub IP  : $resolvedIp"
Write-Ok "Hub URL : $HubUrl"

# ── Step 3b: Windows Firewall — open hub service ports ────────────────────────
# Without inbound rules the Windows Defender Firewall silently blocks all LAN
# connections even when services bind on 0.0.0.0, producing the "service is
# running but Pi nodes can't reach it" symptom.
Write-Step "3b. Windows Firewall - reconciling least-privilege access"

$GpFwPorts = @(
    [PSCustomObject]@{ Port = $HubPort; Name = "GuardianPosse-Hub-API"; Desc = "Guardian Posse Hub API Server" }
)
if ($ExposeUi) { $GpFwPorts += [PSCustomObject]@{ Port = $GuardianPort; Name = "GuardianPosse-Hub-QS"; Desc = "Guardian QS UI" } }

$fwAvailable = Get-Command "New-NetFirewallRule" -ErrorAction SilentlyContinue
if (-not $fwAvailable) { Abort "Windows Defender Firewall management is unavailable. Network setup was not completed." }
if ($fwAvailable) {
    # Disable only rules identifiable as this legacy installer's own rules.
    # Preserve unrelated or ambiguous firewall rules for operator review.
    $legacy = @{
        "GP-Hub-API-Inbound" = "Guardian Posse Hub API Server"
        "GP-Hub-QS-Inbound" = "Guardian QS UI"
        "GP-Nucleus-Enc-Inbound" = "Nucleus Codec Encoder"
        "GP-Nucleus-Dec-Inbound" = "Nucleus Codec Decoder"
        "GP-Ollama-Inbound" = "Ollama Local AI"
    }
    foreach ($name in $legacy.Keys) {
        foreach ($old in @(Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue)) {
            if ($old.Description -ne $legacy[$name]) { Abort "Ambiguous legacy Hub firewall rule. Review it manually before proceeding." }
            $old | Disable-NetFirewallRule -ErrorAction Stop | Out-Null
        }
    }
    foreach ($name in @("GuardianPosse-Hub-API", "GuardianPosse-Hub-QS")) {
        $old = Get-NetFirewallRule -Name $name -ErrorAction SilentlyContinue
        if ($old) {
            if ($old.Group -ne "GuardianPosse-Hub") { Abort "Firewall rule name is occupied by another owner." }
            $old | Disable-NetFirewallRule -ErrorAction Stop | Out-Null
        }
    }
    if ($EnableLanAccess) {
    foreach ($rule in $GpFwPorts) {
        $ruleName = $rule.Name
        $existing = Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue
        if ($existing) {
            Set-NetFirewallRule -Name $ruleName -Direction Inbound -Protocol TCP -LocalPort $rule.Port `
                -LocalAddress $resolvedIp -RemoteAddress LocalSubnet -Profile Private,Domain -Action Allow -Enabled True -ErrorAction Stop | Out-Null
        } else {
                New-NetFirewallRule `
                    -Name $ruleName -Group "GuardianPosse-Hub" `
                    -DisplayName  $ruleName `
                    -Direction    Inbound `
                    -Protocol     TCP `
                    -LocalPort    $rule.Port `
                    -Action       Allow `
                    -Profile      Private,Domain -LocalAddress $resolvedIp -RemoteAddress LocalSubnet `
                    -Description  $rule.Desc | Out-Null
                Write-Ok "Firewall rule added: $($rule.Desc) (:$($rule.Port))"
        }
    }
    }
}
Write-Info "Ollama and Nucleus have no inbound exception. Public-network access is not enabled."

# ── Step 4: Write hub-info.env ────────────────────────────────────────────────
Write-Step "4. Writing hub-info.env"

if (-not $NoHubInfo) {
    $hubInfoContent = @"
# Guardian Posse - Windows Hub connection info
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
    Write-InstallUtf8 $HubInfoFile ($hubInfoContent + "`n")
    Write-Ok "hub-info.env written -> $HubInfoFile"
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
Push-Location $RepoRoot
$previousState = $env:SPIDERCLAW_STATE_DIR
$previousGovernedState = $env:GOVERNED_NUCLEUS_STATE_DIR
try {
    $env:SPIDERCLAW_STATE_DIR = Get-EnvVar "SPIDERCLAW_STATE_DIR"
    $env:GOVERNED_NUCLEUS_STATE_DIR = $env:SPIDERCLAW_STATE_DIR
    Invoke-InstallNative $GitBash @($portableProvisioner.Replace("\", "/")) "Governed Nucleus manifest provisioning"
} finally {
    $env:SPIDERCLAW_STATE_DIR = $previousState
    $env:GOVERNED_NUCLEUS_STATE_DIR = $previousGovernedState
    Pop-Location
}

# ── Done ──────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  ==========================================================" -ForegroundColor Green
Write-Host "  Windows Hub candidate configured - NOT_READY" -ForegroundColor Yellow
Write-Host "  ==========================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Hub URL  : $HubUrl" -ForegroundColor Cyan
Write-Host "  hub-info : $HubInfoFile" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Managed Windows start/apply remains BLOCKED pending shutdown qualification." -ForegroundColor Yellow
Write-Host "  Existing Pi roles, credentials and enrollment are unchanged."
Write-Host "  Use docs\offline-edition\GUARDIAN_POSSE_OPERATIONS_MANUAL.md for acceptance."
Write-Host ""
exit 0
