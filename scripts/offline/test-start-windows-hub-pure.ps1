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

} finally {
    Remove-Item -Recurse -Force $TestDir -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Results: $PASS passed, $FAIL failed"
if ($FAIL -gt 0) { exit 1 }
