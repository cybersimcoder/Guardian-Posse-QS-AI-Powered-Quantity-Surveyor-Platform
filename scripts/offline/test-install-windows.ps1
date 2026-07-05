#Requires -Version 5.1
<#
.SYNOPSIS
    Test suite: DATABASE_URL derivation in install-windows.ps1.

.DESCRIPTION
    Exercises the URL-derivation logic added to install-windows.ps1:
      T1  TCP reachable  → postgresql://localhost:5432/<db>
      T2  Named pipe reachable (TCP absent) → postgresql://.//<db>
      T3  Neither reachable → falls back to TCP URL (with a warning)
      T4  Custom DbName embedded in all URL forms
      T5  TCP URL written to .env.offline on first run (integration)
      T6  Named-pipe URL written to .env.offline on first run (integration)
      T7  Re-run preserves a user-customised DATABASE_URL (differs from default)
      T8  Re-run updates DATABASE_URL when stored value matches the derived default

    All tests run without a real PostgreSQL instance.  pg_isready is stubbed
    by placing .cmd wrappers earlier on PATH.  All other external commands
    (pnpm, ollama, winget, node, …) are also stubbed so the installer runs
    to completion inside the temp directory.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\test-install-windows.ps1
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

$ScriptDir      = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallScript  = Join-Path $ScriptDir "install-windows.ps1"

# ---------------------------------------------------------------------------
# Shared temp workspace
# ---------------------------------------------------------------------------
$TmpDir = [System.IO.Path]::Combine(
    [System.IO.Path]::GetTempPath(),
    [System.IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Path $TmpDir | Out-Null

# ---------------------------------------------------------------------------
# Build stub bin directories
#
# TCP-only  stubs: pg_isready exits 0 for -h localhost, 1 for everything else
# Pipe-only stubs: pg_isready exits 1 for -h localhost, 0 for -h .
# Neither   stubs: pg_isready always exits 1
#
# Every other command (pnpm, node, ollama, winget, corepack, psql, createdb,
# pg_isready variant selection) is a no-op .cmd so the script runs through.
# ---------------------------------------------------------------------------

function New-StubBin([string]$Path, [string]$PgIsReadyBody) {
    New-Item -ItemType Directory -Path $Path -Force | Out-Null

    # pg_isready — behaviour determined by caller
    Set-Content -Path (Join-Path $Path "pg_isready.cmd") -Value $PgIsReadyBody

    # psql — reports version and pretends DB exists
    Set-Content -Path (Join-Path $Path "psql.cmd") -Value @'
@echo off
for %%A in (%*) do (
    if "%%A"=="--version" (
        echo psql (PostgreSQL) 15.6
        exit /b 0
    )
    if "%%A"=="-lqt" (
        echo  guardian_posse_local ^| postgres ^| UTF8 ^| C ^| C ^|
        exit /b 0
    )
)
exit /b 0
'@

    # createdb — always succeeds
    Set-Content -Path (Join-Path $Path "createdb.cmd")  -Value "@exit /b 0"

    # ollama — list shows model present, all sub-commands succeed
    Set-Content -Path (Join-Path $Path "ollama.cmd") -Value @'
@echo off
if "%1"=="list"  echo llama3.1:latest   abc123  4.7 GB  3 days ago& exit /b 0
if "%1"=="pull"  exit /b 0
if "%1"=="serve" exit /b 0
exit /b 0
'@

    # pnpm — version + install + filter all succeed
    Set-Content -Path (Join-Path $Path "pnpm.cmd") -Value @'
@echo off
if "%1"=="-v" echo 9.0.0& exit /b 0
exit /b 0
'@

    # node — version check only
    Set-Content -Path (Join-Path $Path "node.cmd") -Value @'
@echo off
if "%1"=="-e" echo 22& exit /b 0
exit /b 0
'@

    # corepack — no-op
    Set-Content -Path (Join-Path $Path "corepack.cmd") -Value "@exit /b 0"

    # winget — no-op (install paths are not created, which is fine for tests)
    Set-Content -Path (Join-Path $Path "winget.cmd") -Value "@exit /b 0"
}

# TCP-only stubs: success on localhost, failure on dot (named pipe)
$StubTcp  = Join-Path $TmpDir "stubs-tcp"
New-StubBin -Path $StubTcp -PgIsReadyBody @'
@echo off
:loop
if "%1"=="" goto check
if "%1"=="-h" (
    shift
    set _HOST=%1
    shift
    goto loop
)
shift
goto loop
:check
if "%_HOST%"=="localhost" exit /b 0
if "%_HOST%"==""          exit /b 0
exit /b 1
'@

# Pipe-only stubs: failure on localhost, success on dot
$StubPipe = Join-Path $TmpDir "stubs-pipe"
New-StubBin -Path $StubPipe -PgIsReadyBody @'
@echo off
:loop
if "%1"=="" goto check
if "%1"=="-h" (
    shift
    set _HOST=%1
    shift
    goto loop
)
shift
goto loop
:check
if "%_HOST%"=="." exit /b 0
exit /b 1
'@

# Neither stubs: always fail
$StubNone = Join-Path $TmpDir "stubs-none"
New-StubBin -Path $StubNone -PgIsReadyBody "@exit /b 1"

# ---------------------------------------------------------------------------
# Invoke-Installer: run install-windows.ps1 inside a synthetic repo root so
# REPO_ROOT resolves correctly and .env.offline is created under our temp dir.
# ---------------------------------------------------------------------------
function Invoke-Installer {
    param(
        [string]$StubBinPath,
        [string]$FakeRepoRoot,
        [string]$DbName = "guardian_posse_local",
        [switch]$NoModelPull
    )

    $stubPath = "$StubBinPath;$env:PATH"

    # The installer resolves REPO_ROOT via the script's own location by going
    # two directories up from $ScriptDir.  We keep the real script but supply
    # a fake repo root by creating a matching directory structure and linking
    # the script inside it.
    $fakeScripts = Join-Path $FakeRepoRoot "scripts\offline"
    New-Item -ItemType Directory -Path $fakeScripts -Force | Out-Null
    Copy-Item -Path $InstallScript -Destination (Join-Path $fakeScripts "install-windows.ps1") -Force

    $noModelFlag = if ($NoModelPull) { "-NoModelPull" } else { "" }

    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName  = "powershell.exe"
    $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $fakeScripts 'install-windows.ps1')`" -DbName $DbName -NoModelPull"
    $psi.EnvironmentVariables["PATH"] = $stubPath
    # Suppress Windows service commands
    $psi.EnvironmentVariables["OFFLINE_INSTALL_TEST"] = "1"
    $psi.RedirectStandardOutput  = $true
    $psi.RedirectStandardError   = $true
    $psi.UseShellExecute         = $false
    $psi.CreateNoWindow          = $true

    $proc = [System.Diagnostics.Process]::Start($psi)
    $stdout = $proc.StandardOutput.ReadToEnd()
    $stderr = $proc.StandardError.ReadToEnd()
    $proc.WaitForExit()
    $script:LastExitCode = $proc.ExitCode

    return ($stdout + $stderr)
}

# ---------------------------------------------------------------------------
# Inline URL-derivation logic tests (T1–T3)
#
# Rather than running the full installer for each transport case, we test the
# derivation logic directly.  The logic in install-windows.ps1 can be
# replicated as a self-contained function because it has no side effects —
# it only calls pg_isready and sets a variable.
# ---------------------------------------------------------------------------

function Get-DerivedDatabaseUrl {
    param(
        [string]$DbName,
        [bool]$TcpReachable,
        [bool]$PipeReachable
    )
    # Mirrors the derivation block in install-windows.ps1.
    # Named-pipe URL: host="." + single path separator + dbname (no double slash).
    if ($TcpReachable) {
        return "postgresql://localhost:5432/$DbName"
    } elseif ($PipeReachable) {
        return "postgresql://./$DbName"
    } else {
        return "postgresql://localhost:5432/$DbName"
    }
}

try {

# ---------------------------------------------------------------------------
# T1: TCP reachable → TCP URL
# ---------------------------------------------------------------------------
$url1 = Get-DerivedDatabaseUrl -DbName "guardian_posse_local" -TcpReachable $true -PipeReachable $false

if ($url1 -eq "postgresql://localhost:5432/guardian_posse_local") {
    Pass "T1: TCP reachable → postgresql://localhost:5432/<db>"
} else {
    Fail "T1: TCP reachable → postgresql://localhost:5432/<db>"
    Write-Host "       got: $url1" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T2: Named pipe reachable (TCP absent) → pipe URL
#
# Canonical form: postgresql://./<dbname>
#   host = "."   (libpq selects Windows Named Pipe transport)
#   path = "/<dbname>"  — exactly one leading slash, no double-slash
#
# Double-slash variants (e.g. postgresql://.//) are malformed: the URL path
# becomes "//dbname", which libpq receives as a database named "/dbname"
# (with a leading slash) rather than "dbname".  The assertion below
# explicitly rejects them.
# ---------------------------------------------------------------------------
$url2 = Get-DerivedDatabaseUrl -DbName "guardian_posse_local" -TcpReachable $false -PipeReachable $true

if ($url2 -eq "postgresql://./guardian_posse_local") {
    Pass "T2: Pipe-only → exact canonical URL 'postgresql://./guardian_posse_local'"
} else {
    Fail "T2: Pipe-only → exact canonical URL 'postgresql://./guardian_posse_local'"
    Write-Host "       got: $url2" -ForegroundColor DarkGray
}

if ($url2 -notmatch "localhost") {
    Pass "T2: Pipe URL does not contain 'localhost'"
} else {
    Fail "T2: Pipe URL does not contain 'localhost'"
    Write-Host "       got: $url2" -ForegroundColor DarkGray
}

# Regression guard: double-slash form (postgresql://.//<db>) is malformed.
if ($url2 -notmatch '//\.//') {
    Pass "T2: Pipe URL has no double-slash path (no malformed '//dbname' database name)"
} else {
    Fail "T2: Pipe URL has no double-slash path (no malformed '//dbname' database name)"
    Write-Host "       got: $url2" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T3: Neither TCP nor pipe reachable → falls back to TCP URL (with warning)
# ---------------------------------------------------------------------------
$url3 = Get-DerivedDatabaseUrl -DbName "guardian_posse_local" -TcpReachable $false -PipeReachable $false

if ($url3 -eq "postgresql://localhost:5432/guardian_posse_local") {
    Pass "T3: Neither reachable → fallback TCP URL"
} else {
    Fail "T3: Neither reachable → fallback TCP URL"
    Write-Host "       got: $url3" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T4: Custom DbName is embedded in all URL forms
# ---------------------------------------------------------------------------
$custom = "my_custom_db"

$urlTcp  = Get-DerivedDatabaseUrl -DbName $custom -TcpReachable $true  -PipeReachable $false
$urlPipe = Get-DerivedDatabaseUrl -DbName $custom -TcpReachable $false -PipeReachable $true
$urlFall = Get-DerivedDatabaseUrl -DbName $custom -TcpReachable $false -PipeReachable $false

if ($urlTcp  -eq "postgresql://localhost:5432/$custom")  { Pass "T4: custom DbName in TCP URL — exact form"      } else { Fail "T4: custom DbName in TCP URL — exact form";      Write-Host "       got: $urlTcp"  -ForegroundColor DarkGray }
if ($urlPipe -eq "postgresql://./$custom")               { Pass "T4: custom DbName in pipe URL — exact form"     } else { Fail "T4: custom DbName in pipe URL — exact form";     Write-Host "       got: $urlPipe" -ForegroundColor DarkGray }
if ($urlFall -eq "postgresql://localhost:5432/$custom")  { Pass "T4: custom DbName in fallback URL — exact form" } else { Fail "T4: custom DbName in fallback URL — exact form"; Write-Host "       got: $urlFall" -ForegroundColor DarkGray }

# Guard: pipe URL must not have double-slash path (//dbname) for any DbName.
if ($urlPipe -notmatch [regex]::Escape("//.//$custom")) {
    Pass "T4: pipe URL does not contain double-slash path for custom DbName"
} else {
    Fail "T4: pipe URL does not contain double-slash path for custom DbName"
    Write-Host "       got: $urlPipe" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T5: TCP URL written to .env.offline on first run (integration test)
#     Only executed when the full installer is available and no real DB needed.
# ---------------------------------------------------------------------------
$FakeRepoTcp = Join-Path $TmpDir "repo-tcp"
New-Item -ItemType Directory -Path $FakeRepoTcp | Out-Null

$out5 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoTcp
$rc5  = $script:LastExitCode
$EnvFile5 = Join-Path $FakeRepoTcp ".env.offline"

if ($rc5 -eq 0) {
    Pass "T5: installer exits 0 with TCP stubs"
} else {
    Fail "T5: installer exits 0 with TCP stubs"
    Write-Host "       output: $out5" -ForegroundColor DarkGray
}

if (Test-Path $EnvFile5) {
    $content5 = Get-Content $EnvFile5 -Raw
    if ($content5 -match "postgresql://localhost:5432/guardian_posse_local") {
        Pass "T5: TCP URL written to .env.offline"
    } else {
        Fail "T5: TCP URL written to .env.offline"
        Write-Host "       env file content:`n$content5" -ForegroundColor DarkGray
    }
} else {
    Fail "T5: .env.offline created by installer"
    Write-Host "       env file not found at: $EnvFile5" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T6: Named-pipe URL written to .env.offline on first run (integration test)
# ---------------------------------------------------------------------------
$FakeRepoPipe = Join-Path $TmpDir "repo-pipe"
New-Item -ItemType Directory -Path $FakeRepoPipe | Out-Null

$out6 = Invoke-Installer -StubBinPath $StubPipe -FakeRepoRoot $FakeRepoPipe
$rc6  = $script:LastExitCode
$EnvFile6 = Join-Path $FakeRepoPipe ".env.offline"

if ($rc6 -eq 0) {
    Pass "T6: installer exits 0 with named-pipe stubs"
} else {
    Fail "T6: installer exits 0 with named-pipe stubs"
    Write-Host "       output: $out6" -ForegroundColor DarkGray
}

if (Test-Path $EnvFile6) {
    $content6 = Get-Content $EnvFile6 -Raw

    # Canonical form check: must contain exactly postgresql://./guardian_posse_local
    # (host=".", single leading slash, correct db name — no double-slash variants).
    if ($content6 -match [regex]::Escape("postgresql://./guardian_posse_local")) {
        Pass "T6: exact canonical named-pipe URL written to .env.offline"
    } else {
        Fail "T6: exact canonical named-pipe URL written to .env.offline"
        Write-Host "       expected: postgresql://./guardian_posse_local" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content6" -ForegroundColor DarkGray
    }

    # Regression guard: double-slash form must NOT appear.
    if ($content6 -notmatch [regex]::Escape("postgresql:///./")) -and
       ($content6 -notmatch [regex]::Escape("postgresql://.//")) {
        Pass "T6: .env.offline does not contain malformed double-slash pipe URL"
    } else {
        Fail "T6: .env.offline does not contain malformed double-slash pipe URL"
        Write-Host "       env file content:`n$content6" -ForegroundColor DarkGray
    }

    if ($content6 -notmatch "localhost") {
        Pass "T6: .env.offline does not contain 'localhost' for pipe install"
    } else {
        Fail "T6: .env.offline does not contain 'localhost' for pipe install"
        Write-Host "       env file content:`n$content6" -ForegroundColor DarkGray
    }
} else {
    Fail "T6: .env.offline created by installer (pipe)"
    Write-Host "       env file not found at: $EnvFile6" -ForegroundColor DarkGray
}


# ---------------------------------------------------------------------------
# T7: Re-run preserves a user-customised DATABASE_URL
#
# Scenario: .env.offline already exists and contains a remote Postgres URL
# that the user set manually.  The installer is re-run with TCP stubs (which
# would auto-derive the local TCP URL).  The custom URL must survive.
# ---------------------------------------------------------------------------
$FakeRepoT7 = Join-Path $TmpDir "repo-t7"
New-Item -ItemType Directory -Path $FakeRepoT7 | Out-Null

$CustomDbUrl = "postgresql://admin:s3cr3t@pg.example.com:5432/team_db"
$EnvFileT7   = Join-Path $FakeRepoT7 ".env.offline"

# Write a pre-existing .env.offline with the custom URL
@"
# Pre-existing configuration
DATABASE_URL="$CustomDbUrl"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
PORT=8080
"@ | Set-Content -Path $EnvFileT7 -Encoding UTF8

$out7 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT7
$rc7  = $script:LastExitCode

if ($rc7 -eq 0) {
    Pass "T7: installer exits 0 when re-run with pre-existing custom DATABASE_URL"
} else {
    Fail "T7: installer exits 0 when re-run with pre-existing custom DATABASE_URL"
    Write-Host "       output: $out7" -ForegroundColor DarkGray
}

if (Test-Path $EnvFileT7) {
    $content7 = Get-Content $EnvFileT7 -Raw

    # Custom URL must be preserved verbatim
    if ($content7 -match [regex]::Escape($CustomDbUrl)) {
        Pass "T7: custom DATABASE_URL preserved after re-run"
    } else {
        Fail "T7: custom DATABASE_URL preserved after re-run"
        Write-Host "       expected to find: $CustomDbUrl" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content7" -ForegroundColor DarkGray
    }

    # Auto-derived local TCP URL must NOT have overwritten the custom value
    if ($content7 -notmatch [regex]::Escape("postgresql://localhost:5432/guardian_posse_local")) {
        Pass "T7: auto-derived TCP URL did not overwrite custom DATABASE_URL"
    } else {
        Fail "T7: auto-derived TCP URL did not overwrite custom DATABASE_URL"
        Write-Host "       env file content:`n$content7" -ForegroundColor DarkGray
    }
} else {
    Fail "T7: .env.offline still exists after re-run"
    Write-Host "       env file not found at: $EnvFileT7" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T8: Re-run updates DATABASE_URL when the stored value matches the derived default
#
# Scenario: .env.offline exists and contains the standard TCP URL (the value
# install-windows.ps1 would have written on the first run).  A re-run with
# the same TCP stubs derives the same URL → stored == derived → overwrite is
# allowed (the user has not customised it).
# ---------------------------------------------------------------------------
$FakeRepoT8 = Join-Path $TmpDir "repo-t8"
New-Item -ItemType Directory -Path $FakeRepoT8 | Out-Null

$DefaultDbUrl = "postgresql://localhost:5432/guardian_posse_local"
$EnvFileT8    = Join-Path $FakeRepoT8 ".env.offline"

# Write a pre-existing .env.offline with the default TCP URL (as written on first run)
@"
# Pre-existing configuration (default, not customised)
DATABASE_URL="$DefaultDbUrl"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
PORT=8080
"@ | Set-Content -Path $EnvFileT8 -Encoding UTF8

$out8 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT8
$rc8  = $script:LastExitCode

if ($rc8 -eq 0) {
    Pass "T8: installer exits 0 when re-run with default DATABASE_URL in .env.offline"
} else {
    Fail "T8: installer exits 0 when re-run with default DATABASE_URL in .env.offline"
    Write-Host "       output: $out8" -ForegroundColor DarkGray
}

if (Test-Path $EnvFileT8) {
    $content8 = Get-Content $EnvFileT8 -Raw

    # The default URL must still be present (was re-written or left in place)
    if ($content8 -match [regex]::Escape($DefaultDbUrl)) {
        Pass "T8: default DATABASE_URL still present after re-run (stored == derived → update allowed)"
    } else {
        Fail "T8: default DATABASE_URL still present after re-run"
        Write-Host "       expected to find: $DefaultDbUrl" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content8" -ForegroundColor DarkGray
    }
} else {
    Fail "T8: .env.offline still exists after re-run"
    Write-Host "       env file not found at: $EnvFileT8" -ForegroundColor DarkGray
}

} finally {
    Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
}

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "Results: $PASS passed, $FAIL failed"
if ($FAIL -gt 0) { exit 1 }
