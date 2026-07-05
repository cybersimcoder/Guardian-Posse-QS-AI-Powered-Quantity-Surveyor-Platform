#Requires -Version 5.1
<#
.SYNOPSIS
    Pure-function tests for DATABASE_URL derivation in install-windows.ps1.

.DESCRIPTION
    Exercises the URL-derivation logic in isolation — no child processes, no
    pg_isready stub, no real PostgreSQL needed.  Every test calls
    Get-DatabaseUrl (from the shared Get-DatabaseUrl.ps1 module) directly,
    mirroring exactly the logic used by install-windows.ps1 at runtime.

    Because both the installer and this file dot-source the same module, they
    cannot drift from each other: any change to Get-DatabaseUrl.ps1 is
    immediately reflected in both the installer and these tests.

    This file is designed to run on any platform that has PowerShell 5.1+
    or PowerShell Core (pwsh), including Linux CI runners.  The integration
    tests that spawn install-windows.ps1 as a child process live in
    test-install-windows.ps1 and require a Windows environment.

    Tests:
      T1  TCP reachable              → postgresql://localhost:5432/<db>
      T2a Pipe-only → exact canonical URL
      T2b Pipe URL does not contain 'localhost'
      T2c Pipe URL has no double-slash path
      T3  Neither reachable          → fallback TCP URL
      T4a Custom DbName in TCP URL   → exact form
      T4b Custom DbName in pipe URL  → exact form
      T4c Custom DbName in fallback  → exact form
      T4d Custom pipe URL not malformed

.EXAMPLE
    pwsh -File scripts/offline/test-install-windows-pure.ps1
    powershell -ExecutionPolicy Bypass -File scripts\offline\test-install-windows-pure.ps1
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

# Dot-source the shared module — the same file install-windows.ps1 uses.
# This guarantees test and installer are always testing the same code.
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $ScriptDir "Get-DatabaseUrl.ps1")

# ---------------------------------------------------------------------------
# T1: TCP reachable → TCP URL
# ---------------------------------------------------------------------------
$url1 = Get-DatabaseUrl -DbName "guardian_posse_local" -TcpReachable $true -PipeReachable $false

if ($url1 -eq "postgresql://localhost:5432/guardian_posse_local") {
    Pass "T1: TCP reachable → postgresql://localhost:5432/guardian_posse_local"
} else {
    Fail "T1: TCP reachable → postgresql://localhost:5432/guardian_posse_local"
    Write-Host "       got: $url1" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T2: Named pipe reachable (TCP absent) → canonical pipe URL
#
# Canonical form: postgresql://./guardian_posse_local
#   host  = "."  (libpq selects Windows Named Pipe transport)
#   path  = "/guardian_posse_local" — exactly one leading slash
#
# Double-slash variants (postgresql://.//<db>) are malformed: the URL path
# becomes "//dbname", which libpq interprets as a database named "/dbname".
# ---------------------------------------------------------------------------
$url2 = Get-DatabaseUrl -DbName "guardian_posse_local" -TcpReachable $false -PipeReachable $true

if ($url2 -eq "postgresql://./guardian_posse_local") {
    Pass "T2a: Pipe-only → exact canonical URL 'postgresql://./guardian_posse_local'"
} else {
    Fail "T2a: Pipe-only → exact canonical URL 'postgresql://./guardian_posse_local'"
    Write-Host "       got: $url2" -ForegroundColor DarkGray
}

if ($url2 -notmatch "localhost") {
    Pass "T2b: Pipe URL does not contain 'localhost'"
} else {
    Fail "T2b: Pipe URL does not contain 'localhost'"
    Write-Host "       got: $url2" -ForegroundColor DarkGray
}

if ($url2 -notmatch [regex]::Escape("//.//")){
    Pass "T2c: Pipe URL has no double-slash path (no malformed '//dbname' database name)"
} else {
    Fail "T2c: Pipe URL has no double-slash path (no malformed '//dbname' database name)"
    Write-Host "       got: $url2" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T3: Neither TCP nor pipe reachable → falls back to TCP URL
# ---------------------------------------------------------------------------
$url3 = Get-DatabaseUrl -DbName "guardian_posse_local" -TcpReachable $false -PipeReachable $false

if ($url3 -eq "postgresql://localhost:5432/guardian_posse_local") {
    Pass "T3: Neither reachable → fallback TCP URL"
} else {
    Fail "T3: Neither reachable → fallback TCP URL"
    Write-Host "       got: $url3" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T4: Custom DbName is embedded correctly in all URL forms
# ---------------------------------------------------------------------------
$custom = "my_custom_db"

$urlTcp  = Get-DatabaseUrl -DbName $custom -TcpReachable $true  -PipeReachable $false
$urlPipe = Get-DatabaseUrl -DbName $custom -TcpReachable $false -PipeReachable $true
$urlFall = Get-DatabaseUrl -DbName $custom -TcpReachable $false -PipeReachable $false

if ($urlTcp  -eq "postgresql://localhost:5432/$custom") {
    Pass "T4a: custom DbName in TCP URL — exact form"
} else {
    Fail "T4a: custom DbName in TCP URL — exact form"
    Write-Host "       got: $urlTcp" -ForegroundColor DarkGray
}

if ($urlPipe -eq "postgresql://./$custom") {
    Pass "T4b: custom DbName in pipe URL — exact form"
} else {
    Fail "T4b: custom DbName in pipe URL — exact form"
    Write-Host "       got: $urlPipe" -ForegroundColor DarkGray
}

if ($urlFall -eq "postgresql://localhost:5432/$custom") {
    Pass "T4c: custom DbName in fallback URL — exact form"
} else {
    Fail "T4c: custom DbName in fallback URL — exact form"
    Write-Host "       got: $urlFall" -ForegroundColor DarkGray
}

if ($urlPipe -notmatch [regex]::Escape("//.//$custom")) {
    Pass "T4d: pipe URL does not contain double-slash path for custom DbName"
} else {
    Fail "T4d: pipe URL does not contain double-slash path for custom DbName"
    Write-Host "       got: $urlPipe" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "Results: $PASS passed, $FAIL failed"
if ($FAIL -gt 0) { exit 1 }
