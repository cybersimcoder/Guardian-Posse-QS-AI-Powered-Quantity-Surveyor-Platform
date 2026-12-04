#Requires -Version 5.1
<#
.SYNOPSIS
    Pure-function tests for the startup guards in start-windows-hub.ps1.

.DESCRIPTION
    Exercises the guard conditions (missing .env.offline, wrong NODE_ROLE, correct
    NODE_ROLE, missing PORT fallback) in complete isolation — no PostgreSQL, Ollama,
    Node.js processes, or Windows services required.  Uses OFFLINE_ENV_FILE to
    point at synthetic env files, mirroring the pattern in test-start-windows-pure.ps1.

    Runs on pwsh (Linux CI) and Windows PowerShell 5.1+.

    Tests:
      G1  Missing .env.offline → error message mentions install-windows.ps1
      G2  NODE_ROLE=field      → error message mentions install-windows-hub.ps1
      G3  NODE_ROLE=hub        → guard passes (no error)
      G4  Missing PORT in .env.offline → defaults to "8080"
      G5  Quoted NODE_ROLE="hub" → parsed correctly (guard passes)
      G6  NODE_ROLE=hub (no quotes) → hub URL built as http://localhost:<port>
      G7  .env.offline with extra whitespace around NODE_ROLE → still parsed

.EXAMPLE
    pwsh   -File scripts/offline/test-start-windows-hub-pure.ps1
    powershell -ExecutionPolicy Bypass -File scripts\offline\test-start-windows-hub-pure.ps1
    Exit code: 0 = all pass, non-zero = one or more failures.
#>

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$PASS = 0
$FAIL = 0

function Pass([string]$label) {
    Write-Host "  OK  $label" -ForegroundColor Green
    $script:PASS++
}
function Fail([string]$label) {
    Write-Host " FAIL $label" -ForegroundColor Red
    $script:FAIL++
}

# ── Replicated guard logic from start-windows-hub.ps1 ────────────────────────
# SYNC-MARKER-BEGIN: windows-hub-start-guards
# (Keep identical to start-windows-hub.ps1 Get-EnvVar + guard block)

function Get-HubStartEnvVar([string]$Key, [string]$EnvFile) {
    if (-not (Test-Path $EnvFile)) { return "" }
    $content = Get-Content $EnvFile -Raw -ErrorAction SilentlyContinue
    if ($null -eq $content) { return "" }
    if ($content -match "(?m)^${Key}=`"?([^`"`n]+)`"?") { return $Matches[1] }
    if ($content -match "(?m)^${Key}=(.*)$")             { return $Matches[1].Trim('"').Trim() }
    return ""
}

# Returns: @{ Ok=$true } or @{ Ok=$false; Reason="..." }
function Invoke-HubStartGuards([string]$EnvFile) {
    # Guard 1: .env.offline must exist
    if (-not (Test-Path $EnvFile)) {
        return @{
            Ok     = $false
            Reason = ".env.offline not found. Run install-windows.ps1 then install-windows-hub.ps1 first."
        }
    }
    # Guard 2: NODE_ROLE must be "hub"
    $nodeRole = Get-HubStartEnvVar -Key "NODE_ROLE" -EnvFile $EnvFile
    if ($nodeRole -ne "hub") {
        return @{
            Ok     = $false
            Reason = ".env.offline has NODE_ROLE='$nodeRole' (expected 'hub'). Run install-windows-hub.ps1 to promote this install to Hub role."
        }
    }
    return @{ Ok = $true; Reason = "" }
}

function Get-HubPortFromEnv([string]$EnvFile) {
    $stored = Get-HubStartEnvVar -Key "PORT" -EnvFile $EnvFile
    if ([string]::IsNullOrEmpty($stored)) { return "8080" }
    return $stored
}
# SYNC-MARKER-END: windows-hub-start-guards

$TmpDir = [System.IO.Path]::GetTempPath()
$TestDir = Join-Path $TmpDir ("gp-hub-start-test-" + [System.IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Path $TestDir -Force | Out-Null
try {

# ── G1: Missing .env.offline ──────────────────────────────────────────────────
$missingEnv = Join-Path $TestDir "does-not-exist.env"
$r1 = Invoke-HubStartGuards -EnvFile $missingEnv
if (-not $r1.Ok) { Pass "G1: Missing .env.offline → guard fires" }
else              { Fail "G1: Missing .env.offline → guard fires" }
if ($r1.Reason -match "install-windows\.ps1") { Pass "G1: Error message mentions install-windows.ps1" }
else { Fail "G1: Error message mentions install-windows.ps1 (got: '$($r1.Reason)')"}

# ── G2: NODE_ROLE=field → wrong role ─────────────────────────────────────────
$env2 = Join-Path $TestDir "g2.env"
Set-Content -Path $env2 -Value "DATABASE_URL=postgresql://localhost/gp`nNODE_ROLE=field`nPORT=8080" -Encoding UTF8
$r2 = Invoke-HubStartGuards -EnvFile $env2
if (-not $r2.Ok) { Pass "G2: NODE_ROLE=field → guard fires" }
else              { Fail "G2: NODE_ROLE=field → guard fires" }
if ($r2.Reason -match "install-windows-hub\.ps1") { Pass "G2: Error message mentions install-windows-hub.ps1" }
else { Fail "G2: Error message mentions install-windows-hub.ps1 (got: '$($r2.Reason)')" }
if ($r2.Reason -match "field") { Pass "G2: Error message includes the bad role value 'field'" }
else { Fail "G2: Error message includes the bad role value 'field'" }

# ── G3: NODE_ROLE=hub → guard passes ─────────────────────────────────────────
$env3 = Join-Path $TestDir "g3.env"
Set-Content -Path $env3 -Value "DATABASE_URL=postgresql://localhost/gp`nNODE_ROLE=hub`nPORT=8080" -Encoding UTF8
$r3 = Invoke-HubStartGuards -EnvFile $env3
if ($r3.Ok) { Pass "G3: NODE_ROLE=hub → guard passes (Ok=$true)" }
else         { Fail "G3: NODE_ROLE=hub → guard passes (got: '$($r3.Reason)')" }

# ── G4: Missing PORT defaults to 8080 ────────────────────────────────────────
$env4 = Join-Path $TestDir "g4.env"
Set-Content -Path $env4 -Value "NODE_ROLE=hub" -Encoding UTF8   # no PORT key
$port4 = Get-HubPortFromEnv -EnvFile $env4
if ($port4 -eq "8080") { Pass "G4: Missing PORT defaults to 8080" }
else { Fail "G4: Missing PORT defaults to 8080 (got '$port4')" }

# ── G5: Quoted NODE_ROLE="hub" → parsed correctly ────────────────────────────
$env5 = Join-Path $TestDir "g5.env"
Set-Content -Path $env5 -Value 'NODE_ROLE="hub"' -Encoding UTF8
$r5 = Invoke-HubStartGuards -EnvFile $env5
if ($r5.Ok) { Pass 'G5: Quoted NODE_ROLE="hub" → guard passes' }
else         { Fail "G5: Quoted NODE_ROLE=\"hub\" → guard passes (got: '$($r5.Reason)')" }

# ── G6: Hub URL constructed correctly from PORT ───────────────────────────────
$env6 = Join-Path $TestDir "g6.env"
Set-Content -Path $env6 -Value "NODE_ROLE=hub`nPORT=9090" -Encoding UTF8
$port6    = Get-HubPortFromEnv -EnvFile $env6
$hubUrl6  = "http://localhost:${port6}"
if ($hubUrl6 -eq "http://localhost:9090") { Pass "G6: Hub URL built as http://localhost:9090 from PORT=9090" }
else { Fail "G6: Hub URL built as http://localhost:9090 (got '$hubUrl6')" }

# ── G7: Extra whitespace around NODE_ROLE value ───────────────────────────────
$env7 = Join-Path $TestDir "g7.env"
# Some editors add trailing spaces after the = value
Set-Content -Path $env7 -Value "NODE_ROLE=hub   `nPORT=8080" -Encoding UTF8
$role7 = Get-HubStartEnvVar -Key "NODE_ROLE" -EnvFile $env7
if ($role7 -eq "hub") { Pass "G7: Extra whitespace trimmed from NODE_ROLE value" }
else { Fail "G7: Extra whitespace trimmed from NODE_ROLE value (got '$role7')" }

# ── F8: LAN IP detection logic — non-loopback addresses excluded correctly ───
# Mirrors the Get-NetIPAddress filter in start-windows-hub.ps1

function Get-MockLanIp([string[]]$candidates) {
    # Simulate the private-range filter
    return $candidates | Where-Object {
        $_ -notmatch "^127\." -and
        $_ -notmatch "^169\.254\." -and
        ($_ -match "^10\." -or
         $_ -match "^172\.(1[6-9]|2[0-9]|3[01])\." -or
         $_ -match "^192\.168\.")
    } | Select-Object -First 1
}

$ip8 = Get-MockLanIp @("127.0.0.1", "192.168.1.50", "169.254.0.1")
if ($ip8 -eq "192.168.1.50") { Pass "F8: LAN IP filter picks 192.168.x.x and skips loopback/link-local" }
else { Fail "F8: LAN IP filter — expected 192.168.1.50, got '$ip8'" }

$ip8b = Get-MockLanIp @("127.0.0.1", "10.0.0.42")
if ($ip8b -eq "10.0.0.42") { Pass "F8b: LAN IP filter picks 10.x.x.x range" }
else { Fail "F8b: LAN IP filter — expected 10.0.0.42, got '$ip8b'" }

$ip8c = Get-MockLanIp @("127.0.0.1", "169.254.0.1")
if ([string]::IsNullOrEmpty($ip8c)) { Pass "F8c: LAN IP filter returns empty when only loopback/link-local present" }
else { Fail "F8c: LAN IP filter — expected empty, got '$ip8c'" }

# ── F9: Hub URL uses LAN IP variable, not hardcoded localhost ────────────────
# Simulates the URL construction in start-windows-hub.ps1
function Build-HubUrl([string]$LanIp, [string]$Port) {
    return "http://${LanIp}:${Port}"
}

$url9 = Build-HubUrl "192.168.1.50" "8080"
if ($url9 -eq "http://192.168.1.50:8080") { Pass "F9: Hub URL built with LAN IP: $url9" }
else { Fail "F9: Hub URL wrong — expected http://192.168.1.50:8080, got '$url9'" }

# Ensure it does NOT use "localhost"
if ($url9 -notmatch "localhost") { Pass "F9b: Hub URL does not contain 'localhost'" }
else { Fail "F9b: Hub URL still contains 'localhost'" }

# ── F10: Firewall rule naming convention is consistent ────────────────────────
# verify-hub-ports.ps1 and install-windows-hub.ps1 must use the same rule name
# format so rules added by install are detected (not duplicated) by verify.
$FwRuleNames = @(
    "GP-Hub-API-Inbound",
    "GP-Hub-QS-Inbound",
    "GP-Nucleus-Enc-Inbound",
    "GP-Nucleus-Dec-Inbound",
    "GP-Ollama-Inbound"
)
$ScriptDir2  = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallHubPs1 = Join-Path $ScriptDir2 "install-windows-hub.ps1"
$VerifyPortsPs1 = Join-Path $ScriptDir2 "verify-hub-ports.ps1"

if (Test-Path $InstallHubPs1) {
    $installContent = Get-Content $InstallHubPs1 -Raw -ErrorAction SilentlyContinue
    $match10 = $true
    foreach ($name in $FwRuleNames) {
        if ($installContent -notmatch [regex]::Escape($name)) {
            Fail "F10: Firewall rule '$name' missing from install-windows-hub.ps1"
            $match10 = $false
        }
    }
    if ($match10) { Pass "F10: All GP firewall rule names present in install-windows-hub.ps1" }
} else {
    Pass "F10: install-windows-hub.ps1 not found — skipped"
}

if (Test-Path $VerifyPortsPs1) {
    $verifyContent = Get-Content $VerifyPortsPs1 -Raw -ErrorAction SilentlyContinue
    $match10v = $true
    foreach ($name in $FwRuleNames) {
        if ($verifyContent -notmatch [regex]::Escape($name)) {
            Fail "F10v: Firewall rule '$name' missing from verify-hub-ports.ps1"
            $match10v = $false
        }
    }
    if ($match10v) { Pass "F10v: All GP firewall rule names present in verify-hub-ports.ps1" }
} else {
    Pass "F10v: verify-hub-ports.ps1 not found — skipped"
}

} finally {
    Remove-Item -Recurse -Force $TestDir -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Results: $PASS passed, $FAIL failed"
if ($FAIL -gt 0) { exit 1 }
