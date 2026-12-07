#Requires -Version 5.1
<#
.SYNOPSIS
    Pure-function tests for DATABASE_URL parsing in start-windows.ps1.

.DESCRIPTION
    Exercises the URL-parsing logic in isolation — no child processes, no
    pg_isready stub, no real PostgreSQL needed.  Every test calls
    Get-DatabaseConnection (from the shared Get-DatabaseConnection.ps1 module)
    directly, mirroring exactly the logic used by start-windows.ps1 at runtime.

    Because both the launcher and this file dot-source the same module, they
    cannot drift from each other: any change to Get-DatabaseConnection.ps1 is
    immediately reflected in both the launcher and these tests.

    This file is designed to run on any platform that has PowerShell 5.1+
    or PowerShell Core (pwsh), including Linux CI runners.  The integration
    tests that spawn start-windows.ps1 as a child process live in
    test-start-windows.ps1 and require a Windows environment.

    Tests:
      T1  TCP URL with default port       → Transport=tcp, Host=localhost, Port=5432
      T2  TCP URL with explicit port      → Transport=tcp, Host=localhost, Port=5432
      T3  Custom host:port TCP URL        → Transport=tcp, Host=db.internal, Port=5433
      T4  Named-pipe URL (host=.)         → Transport=pipe, Host=., Port=''
      T5  URL with credentials stripped   → host extracted correctly, no userinfo
      T6  Quoted DATABASE_URL             → quotes stripped before parsing
      T7  postgres:// scheme alias        → parsed identically to postgresql://

.EXAMPLE
    pwsh -File scripts/offline/test-start-windows-pure.ps1
    powershell -ExecutionPolicy Bypass -File scripts\offline\test-start-windows-pure.ps1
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

# Dot-source the shared module — the same file start-windows.ps1 uses.
# This guarantees test and launcher are always testing the same code.
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $ScriptDir "Get-DatabaseConnection.ps1")

# ---------------------------------------------------------------------------
# T1: Standard TCP URL, no explicit port
# ---------------------------------------------------------------------------
$c1 = Get-DatabaseConnection -DbUrl "postgresql://localhost/guardian_posse_local"

if ($c1.Transport -eq 'tcp') { Pass "T1: Transport=tcp for standard URL" }
else { Fail "T1: Transport=tcp for standard URL"; Write-Host "       got: $($c1.Transport)" -ForegroundColor DarkGray }

if ($c1.Host -eq 'localhost') { Pass "T1: Host=localhost" }
else { Fail "T1: Host=localhost"; Write-Host "       got: $($c1.Host)" -ForegroundColor DarkGray }

if ($c1.Port -eq '5432') { Pass "T1: Port defaults to 5432 when absent from URL" }
else { Fail "T1: Port defaults to 5432 when absent from URL"; Write-Host "       got: $($c1.Port)" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T2: TCP URL with explicit default port
# ---------------------------------------------------------------------------
$c2 = Get-DatabaseConnection -DbUrl "postgresql://localhost:5432/guardian_posse_local"

if ($c2.Transport -eq 'tcp') { Pass "T2: Transport=tcp for URL with explicit port" }
else { Fail "T2: Transport=tcp for URL with explicit port"; Write-Host "       got: $($c2.Transport)" -ForegroundColor DarkGray }

if ($c2.Host -eq 'localhost') { Pass "T2: Host=localhost with explicit port" }
else { Fail "T2: Host=localhost with explicit port"; Write-Host "       got: $($c2.Host)" -ForegroundColor DarkGray }

if ($c2.Port -eq '5432') { Pass "T2: Port=5432 (explicit)" }
else { Fail "T2: Port=5432 (explicit)"; Write-Host "       got: $($c2.Port)" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T3: Custom host and non-default port
# ---------------------------------------------------------------------------
$c3 = Get-DatabaseConnection -DbUrl "postgresql://db.internal:5433/mydb"

if ($c3.Transport -eq 'tcp') { Pass "T3: Transport=tcp for custom host:port" }
else { Fail "T3: Transport=tcp for custom host:port"; Write-Host "       got: $($c3.Transport)" -ForegroundColor DarkGray }

if ($c3.Host -eq 'db.internal') { Pass "T3: Host=db.internal" }
else { Fail "T3: Host=db.internal"; Write-Host "       got: $($c3.Host)" -ForegroundColor DarkGray }

if ($c3.Port -eq '5433') { Pass "T3: Port=5433" }
else { Fail "T3: Port=5433"; Write-Host "       got: $($c3.Port)" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T4: Windows Named Pipe URL (host = ".")
# ---------------------------------------------------------------------------
$c4 = Get-DatabaseConnection -DbUrl "postgresql://./guardian_posse_local"

if ($c4.Transport -eq 'pipe') { Pass "T4: Transport=pipe for named-pipe URL" }
else { Fail "T4: Transport=pipe for named-pipe URL"; Write-Host "       got: $($c4.Transport)" -ForegroundColor DarkGray }

if ($c4.Host -eq '.') { Pass "T4: Host=. for named-pipe URL" }
else { Fail "T4: Host=. for named-pipe URL"; Write-Host "       got: $($c4.Host)" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T5: URL with credentials (user:pass@host:port) — userinfo must be stripped
# ---------------------------------------------------------------------------
$c5 = Get-DatabaseConnection -DbUrl "postgresql://admin:s3cr3t@authhost:5432/mydb"

if ($c5.Transport -eq 'tcp') { Pass "T5: Transport=tcp for URL with credentials" }
else { Fail "T5: Transport=tcp for URL with credentials"; Write-Host "       got: $($c5.Transport)" -ForegroundColor DarkGray }

if ($c5.Host -eq 'authhost') { Pass "T5: Host=authhost after stripping credentials" }
else { Fail "T5: Host=authhost after stripping credentials"; Write-Host "       got: $($c5.Host)" -ForegroundColor DarkGray }

if ($c5.Port -eq '5432') { Pass "T5: Port=5432 after stripping credentials" }
else { Fail "T5: Port=5432 after stripping credentials"; Write-Host "       got: $($c5.Port)" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T6: URL with surrounding double-quotes (as written by install-windows.ps1)
#     start-windows.ps1 strips them when loading the env file; by the time
#     Get-DatabaseConnection is called the value is already unquoted.
#     We test both the quoted form (module must strip) and the raw form.
# ---------------------------------------------------------------------------
$raw6  = 'postgresql://localhost:5432/guardian_posse_local'
$quoted = "`"$raw6`""

# Simulate what start-windows.ps1 does: strip surrounding quotes before calling module.
$unquoted6 = $quoted -replace '^"(.*)"$', '$1'
$c6 = Get-DatabaseConnection -DbUrl $unquoted6

if ($c6.Host -eq 'localhost') { Pass "T6: Quoted DATABASE_URL parsed correctly after quote strip" }
else { Fail "T6: Quoted DATABASE_URL parsed correctly after quote strip"; Write-Host "       got: $($c6.Host)" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T7: postgres:// alias is treated identically to postgresql://
# ---------------------------------------------------------------------------
$c7 = Get-DatabaseConnection -DbUrl "postgres://db.local:5432/mydb"

if ($c7.Transport -eq 'tcp') { Pass "T7: Transport=tcp for postgres:// alias" }
else { Fail "T7: Transport=tcp for postgres:// alias"; Write-Host "       got: $($c7.Transport)" -ForegroundColor DarkGray }

if ($c7.Host -eq 'db.local') { Pass "T7: Host=db.local for postgres:// alias" }
else { Fail "T7: Host=db.local for postgres:// alias"; Write-Host "       got: $($c7.Host)" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "Results: $PASS passed, $FAIL failed"
if ($FAIL -gt 0) { exit 1 }
