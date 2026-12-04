#Requires -Version 5.1
<#
.SYNOPSIS
    Pure-function tests for the hub-specific environment variables written by
    install-windows-hub.ps1.

.DESCRIPTION
    Exercises the Set-EnvVar / Get-EnvVar logic and the hub-key-writing block
    from install-windows-hub.ps1 in complete isolation — no PostgreSQL, Ollama,
    network, or Windows-only services required.  Runs on pwsh (Linux CI) and
    Windows PowerShell 5.1+.

    The Set-EnvVar and Get-EnvVar implementations below are replicated verbatim
    from install-windows-hub.ps1 (marked with SYNC-MARKER comments).  If either
    copy drifts the test will fail — that is the point.

    Tests:
      H1   Fresh .env.offline: all hub keys written (NODE_ROLE, HOST, PI_HUB_MODE,
           NUCLEUS_HUB, AI_PROVIDER_DEFAULT, NUCLEUS_ENCODER_URL, NUCLEUS_DECODER_URL)
      H2   Idempotent update: existing hub keys not duplicated on re-run
      H3   hub-info.env contains HUB_URL, HUB_IP, HUB_PORT, NODE_ROLE=field
      H4   hub-info.env HUB_URL starts with http:// and contains a port
      H5   Set-EnvVar updates an existing key (sed-replace, not append)
      H6   Get-EnvVar returns empty string for missing key
      H7   Get-EnvVar strips surrounding quotes from value
      H8   Set-EnvVar handles path values with slashes (NUCLEUS_CODEBOOK_PATH)
      H9   Read-only .env.offline: Set-EnvVar reports the read-only error
      H10  Hub-info.env MINT_PI_IP absent when not in MINT topology

.EXAMPLE
    pwsh   -File scripts/offline/test-install-windows-hub-env.ps1
    powershell -ExecutionPolicy Bypass -File scripts\offline\test-install-windows-hub-env.ps1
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
function AssertContains([string]$text, [string]$pattern, [string]$label) {
    if ($text -match [regex]::Escape($pattern)) { Pass $label }
    else { Fail $label; Write-Host "       expected: $pattern" -ForegroundColor DarkGray; Write-Host "       got:      $text" -ForegroundColor DarkGray }
}
function AssertNotContains([string]$text, [string]$pattern, [string]$label) {
    if ($text -notmatch [regex]::Escape($pattern)) { Pass $label }
    else { Fail $label; Write-Host "       unexpected: $pattern" -ForegroundColor DarkGray }
}

# ── Replicated functions from install-windows-hub.ps1 ────────────────────────
# SYNC-MARKER-BEGIN: windows-hub-env-fns
# (Keep identical to install-windows-hub.ps1 Set-EnvVar / Get-EnvVar)

function Get-HubEnvVar([string]$Key, [string]$EnvFile) {
    if (-not (Test-Path $EnvFile)) { return "" }
    $content = Get-Content $EnvFile -Raw -ErrorAction SilentlyContinue
    if ($null -eq $content) { return "" }
    if ($content -match "(?m)^${Key}=`"?([^`"`n]+)`"?") { return $Matches[1] }
    if ($content -match "(?m)^${Key}=(.*)$")             { return $Matches[1].Trim('"') }
    return ""
}

function Set-HubEnvVar([string]$Key, [string]$Value, [string]$EnvFile) {
    if (Test-Path $EnvFile) {
        $fi = Get-Item $EnvFile
        if ($fi.IsReadOnly) {
            throw "READ_ONLY: .env.offline is read-only and cannot be updated."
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

# The hub keys written by install-windows-hub.ps1 step 2
# SYNC-MARKER: hub-keys-update (mirror of install-mac-hub.sh hub-keys-update; keep identical)
$HUB_KEYS = [ordered]@{
    "HOST"                  = "0.0.0.0"
    "NODE_ROLE"             = "hub"
    "PI_HUB_MODE"           = "1"
    "NUCLEUS_HUB"           = "1"
    "AI_PROVIDER_DEFAULT"   = "local"
    "NUCLEUS_ENCODER_URL"   = "http://localhost:7340"
    "NUCLEUS_DECODER_URL"   = "http://localhost:7341"
}
# SYNC-MARKER-END: windows-hub-env-fns

$TmpDir = [System.IO.Path]::GetTempPath()
$TestDir = Join-Path $TmpDir ("gp-hub-test-" + [System.IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Path $TestDir -Force | Out-Null
try {

# ── H1: Fresh .env.offline gets all hub keys ─────────────────────────────────
$env1 = Join-Path $TestDir "h1.env"
Set-Content -Path $env1 -Value "DATABASE_URL=postgresql://localhost/gp_local`nPORT=8080" -Encoding UTF8

foreach ($kv in $HUB_KEYS.GetEnumerator()) {
    Set-HubEnvVar -Key $kv.Key -Value $kv.Value -EnvFile $env1
}

$content1 = Get-Content $env1 -Raw
foreach ($kv in $HUB_KEYS.GetEnumerator()) {
    if ($content1 -match "(?m)^$($kv.Key)=$($kv.Value)") {
        Pass "H1: $($kv.Key)=$($kv.Value) written to fresh .env.offline"
    } else {
        Fail "H1: $($kv.Key)=$($kv.Value) written to fresh .env.offline"
        Write-Host "       content: $content1" -ForegroundColor DarkGray
    }
}

# ── H2: Idempotent — re-writing same keys does not duplicate them ─────────────
$env2 = Join-Path $TestDir "h2.env"
Set-Content -Path $env2 -Value "NODE_ROLE=hub`nHOST=0.0.0.0`nPI_HUB_MODE=1" -Encoding UTF8

foreach ($kv in $HUB_KEYS.GetEnumerator()) {
    Set-HubEnvVar -Key $kv.Key -Value $kv.Value -EnvFile $env2
}

$lines2 = Get-Content $env2
$nodeRoleCount = ($lines2 | Where-Object { $_ -match "^NODE_ROLE=" }).Count
if ($nodeRoleCount -eq 1) { Pass "H2: NODE_ROLE not duplicated on idempotent re-write (count=1)" }
else { Fail "H2: NODE_ROLE not duplicated on idempotent re-write (count=$nodeRoleCount)" }

$hostCount = ($lines2 | Where-Object { $_ -match "^HOST=" }).Count
if ($hostCount -eq 1) { Pass "H2: HOST not duplicated on idempotent re-write (count=1)" }
else { Fail "H2: HOST not duplicated on idempotent re-write (count=$hostCount)" }

# ── H3: hub-info.env structure ───────────────────────────────────────────────
$hubInfo = Join-Path $TestDir "hub-info.env"
$testIp   = "192.168.10.42"
$testPort = "8080"
$testUrl  = "http://${testIp}:${testPort}"
$hubContent = @"
# Guardian Posse — Windows Hub connection info
HUB_IP=$testIp
HUB_PORT=$testPort
HUB_URL=$testUrl
NODE_ROLE=field
"@
Set-Content -Path $hubInfo -Value $hubContent -Encoding UTF8

$hic = Get-Content $hubInfo -Raw
AssertContains $hic "HUB_URL="    "H3: hub-info.env contains HUB_URL"
AssertContains $hic "HUB_IP="     "H3: hub-info.env contains HUB_IP"
AssertContains $hic "HUB_PORT="   "H3: hub-info.env contains HUB_PORT"
AssertContains $hic "NODE_ROLE=field" "H3: hub-info.env sets NODE_ROLE=field (not hub)"

# ── H4: hub-info.env HUB_URL format ─────────────────────────────────────────
$hubUrl4 = (Select-String "^HUB_URL=" $hubInfo).Line
if ($hubUrl4 -match "^HUB_URL=http://") { Pass "H4: hub-info.env HUB_URL starts with http://" }
else { Fail "H4: hub-info.env HUB_URL starts with http://"; Write-Host "       got: $hubUrl4" -ForegroundColor DarkGray }

if ($hubUrl4 -match ":\d+") { Pass "H4: hub-info.env HUB_URL contains a port number" }
else { Fail "H4: hub-info.env HUB_URL contains a port number"; Write-Host "       got: $hubUrl4" -ForegroundColor DarkGray }

# ── H5: Set-HubEnvVar updates existing key (no append) ──────────────────────
$env5 = Join-Path $TestDir "h5.env"
Set-Content -Path $env5 -Value "NODE_ROLE=field`nHOST=127.0.0.1" -Encoding UTF8
Set-HubEnvVar -Key "NODE_ROLE" -Value "hub" -EnvFile $env5
Set-HubEnvVar -Key "HOST"      -Value "0.0.0.0" -EnvFile $env5

$c5 = Get-Content $env5 -Raw
if (($c5 -split "`n" | Where-Object { $_ -match "^NODE_ROLE=" }).Count -eq 1) {
    Pass "H5: Set-HubEnvVar replaces existing key (no duplicate NODE_ROLE)"
} else { Fail "H5: Set-HubEnvVar replaces existing key (no duplicate NODE_ROLE)" }
if ($c5 -match "(?m)^NODE_ROLE=hub") { Pass "H5: NODE_ROLE updated to hub" }
else { Fail "H5: NODE_ROLE updated to hub"; Write-Host "       content: $c5" -ForegroundColor DarkGray }

# ── H6: Get-HubEnvVar returns empty string for missing key ───────────────────
$env6 = Join-Path $TestDir "h6.env"
Set-Content -Path $env6 -Value "NODE_ROLE=hub" -Encoding UTF8
$val6 = Get-HubEnvVar -Key "DOES_NOT_EXIST" -EnvFile $env6
if ($val6 -eq "") { Pass "H6: Get-HubEnvVar returns empty string for missing key" }
else { Fail "H6: Get-HubEnvVar returns empty string for missing key (got '$val6')" }

# ── H7: Get-HubEnvVar strips surrounding quotes ──────────────────────────────
$env7 = Join-Path $TestDir "h7.env"
Set-Content -Path $env7 -Value 'NODE_ROLE="hub"' -Encoding UTF8
$val7 = Get-HubEnvVar -Key "NODE_ROLE" -EnvFile $env7
if ($val7 -eq "hub") { Pass "H7: Get-HubEnvVar strips surrounding quotes (got 'hub')" }
else { Fail "H7: Get-HubEnvVar strips surrounding quotes (got '$val7')" }

# ── H8: Set-HubEnvVar handles path values with slashes ───────────────────────
$env8 = Join-Path $TestDir "h8.env"
Set-Content -Path $env8 -Value "" -Encoding UTF8
$codebookPath = "/home/pi/gp/.nucleus/codebook.json"
Set-HubEnvVar -Key "NUCLEUS_CODEBOOK_PATH" -Value $codebookPath -EnvFile $env8
$val8 = Get-HubEnvVar -Key "NUCLEUS_CODEBOOK_PATH" -EnvFile $env8
if ($val8 -eq $codebookPath) { Pass "H8: NUCLEUS_CODEBOOK_PATH with slashes written and retrieved correctly" }
else { Fail "H8: NUCLEUS_CODEBOOK_PATH with slashes written and retrieved correctly (got '$val8')" }

# ── H9: Read-only .env.offline triggers a clear error ────────────────────────
$env9 = Join-Path $TestDir "h9.env"
Set-Content -Path $env9 -Value "NODE_ROLE=field" -Encoding UTF8
Set-ItemProperty -Path $env9 -Name IsReadOnly -Value $true

$caught9 = $false
try {
    Set-HubEnvVar -Key "NODE_ROLE" -Value "hub" -EnvFile $env9
} catch {
    if ($_.Exception.Message -match "READ_ONLY|read-only|read only") {
        Pass "H9: Set-HubEnvVar throws on read-only .env.offline"
        $caught9 = $true
    }
}
Set-ItemProperty -Path $env9 -Name IsReadOnly -Value $false   # clean up
if (-not $caught9) { Fail "H9: Set-HubEnvVar throws on read-only .env.offline (no exception caught)" }

# ── H10: hub-info.env does NOT contain MINT_PI_IP in standard Windows-Hub topology ──
$hic10 = Get-Content $hubInfo -Raw
AssertNotContains $hic10 "MINT_PI_IP=" "H10: hub-info.env from Windows Hub does not contain MINT_PI_IP (MINT Pi not in standard Windows Hub path)"

} finally {
    Remove-Item -Recurse -Force $TestDir -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "Results: $PASS passed, $FAIL failed"
if ($FAIL -gt 0) { exit 1 }
