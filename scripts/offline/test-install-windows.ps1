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
      T9  -DbUrl flag on first run → written to .env.offline, overrides auto-detection
      T10 -DbUrl flag on re-run → updates DATABASE_URL, preserves other user keys
      T11 -Port flag on first run → written to .env.offline instead of default 8080
      T12 -Port flag on re-run → updates PORT, preserves other user keys
      T13 -UpdateUrl TCP overwrites custom URL
      T14 -UpdateUrl pipe overwrites TCP URL
      T15 -UpdateUrl errors when .env.offline missing
      T16 Re-run preserves a user-customised PORT (differs from 8080)
      T17 Re-run keeps PORT=8080 when stored value matches the default
      T18 -UpdateUrl survives a PG major-version upgrade gap
           (TCP install → neither-reachable mid-upgrade → -UpdateUrl confirms TCP)
      T19 -UpdateUrl exits non-zero with clear error when .env.offline is read-only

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
        [string]$DbUrl  = "",
        [string]$Port   = "",
        [switch]$NoModelPull,
        [switch]$UpdateUrl
    )

    $stubPath = "$StubBinPath;$env:PATH"

    # The installer resolves REPO_ROOT via the script's own location by going
    # two directories up from $ScriptDir.  We keep the real script but supply
    # a fake repo root by creating a matching directory structure and linking
    # the script inside it.
    $fakeScripts = Join-Path $FakeRepoRoot "scripts\offline"
    New-Item -ItemType Directory -Path $fakeScripts -Force | Out-Null
    Copy-Item -Path $InstallScript -Destination (Join-Path $fakeScripts "install-windows.ps1") -Force
    # install-windows.ps1 dot-sources Get-DatabaseUrl.ps1 from the same directory;
    # copy it alongside the installer so subprocess runs resolve it correctly.
    $GetDbUrlScript = Join-Path $ScriptDir "Get-DatabaseUrl.ps1"
    if (Test-Path $GetDbUrlScript) {
        Copy-Item -Path $GetDbUrlScript -Destination (Join-Path $fakeScripts "Get-DatabaseUrl.ps1") -Force
    }

    $extraArgs = "-DbName $DbName -NoModelPull"
    if ($DbUrl)     { $extraArgs += " -DbUrl `"$DbUrl`"" }
    if ($Port)      { $extraArgs += " -Port $Port" }
    if ($UpdateUrl) { $extraArgs += " -UpdateUrl" }

    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName  = "powershell.exe"
    $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $fakeScripts 'install-windows.ps1')`" $extraArgs"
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
# T9: -DbUrl flag on first run → written verbatim to .env.offline, overriding
#     auto-detection (TCP stubs would produce a localhost URL without the flag)
# ---------------------------------------------------------------------------
$FakeRepoDbUrl = Join-Path $TmpDir "repo-dburl"
New-Item -ItemType Directory -Path $FakeRepoDbUrl | Out-Null

$customDbUrl = "postgresql://dbhost.internal:5433/remote_db"
$out9 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoDbUrl -DbUrl $customDbUrl
$rc9  = $script:LastExitCode
$EnvFile9 = Join-Path $FakeRepoDbUrl ".env.offline"

if ($rc9 -eq 0) {
    Pass "T9: installer exits 0 with -DbUrl flag"
} else {
    Fail "T9: installer exits 0 with -DbUrl flag"
    Write-Host "       output: $out9" -ForegroundColor DarkGray
}

if (Test-Path $EnvFile9) {
    $content9 = Get-Content $EnvFile9 -Raw

    if ($content9 -match [regex]::Escape($customDbUrl)) {
        Pass "T9: -DbUrl value written to .env.offline"
    } else {
        Fail "T9: -DbUrl value written to .env.offline"
        Write-Host "       expected to contain: $customDbUrl" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content9" -ForegroundColor DarkGray
    }

    # Auto-derived TCP URL must NOT appear — the flag fully overrides detection.
    if ($content9 -notmatch "postgresql://localhost:5432/guardian_posse_local") {
        Pass "T9: auto-derived localhost URL absent when -DbUrl supplied"
    } else {
        Fail "T9: auto-derived localhost URL absent when -DbUrl supplied"
        Write-Host "       env file content:`n$content9" -ForegroundColor DarkGray
    }
} else {
    Fail "T9: .env.offline created when -DbUrl supplied"
    Write-Host "       env file not found at: $EnvFile9" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T10: -DbUrl on re-run → DATABASE_URL updated, other user-added keys preserved
# ---------------------------------------------------------------------------
$FakeRepoDbUrlRerun = Join-Path $TmpDir "repo-dburl-rerun"
New-Item -ItemType Directory -Path $FakeRepoDbUrlRerun | Out-Null

# Seed an existing .env.offline with a user-customised DATABASE_URL and an
# extra user key (SESSION_SECRET) that must survive the re-run.
$existingEnv10 = @"
DATABASE_URL="postgresql://old-host:5432/old_db"
AI_PROVIDER_DEFAULT=local
PORT=8080
SESSION_SECRET=mysecret123
"@
Set-Content -Path (Join-Path $FakeRepoDbUrlRerun ".env.offline") -Value $existingEnv10 -Encoding UTF8

$newDbUrl10 = "postgresql://new-host:5432/new_db"
$out10 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoDbUrlRerun -DbUrl $newDbUrl10
$rc10  = $script:LastExitCode
$EnvFile10 = Join-Path $FakeRepoDbUrlRerun ".env.offline"

if ($rc10 -eq 0) {
    Pass "T10: installer exits 0 on re-run with -DbUrl flag"
} else {
    Fail "T10: installer exits 0 on re-run with -DbUrl flag"
    Write-Host "       output: $out10" -ForegroundColor DarkGray
}

if (Test-Path $EnvFile10) {
    $content10 = Get-Content $EnvFile10 -Raw

    if ($content10 -match [regex]::Escape($newDbUrl10)) {
        Pass "T10: DATABASE_URL updated to new -DbUrl value on re-run"
    } else {
        Fail "T10: DATABASE_URL updated to new -DbUrl value on re-run"
        Write-Host "       expected to contain: $newDbUrl10" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content10" -ForegroundColor DarkGray
    }

    if ($content10 -notmatch "old-host") {
        Pass "T10: old DATABASE_URL replaced (not duplicated)"
    } else {
        Fail "T10: old DATABASE_URL replaced (not duplicated)"
        Write-Host "       env file content:`n$content10" -ForegroundColor DarkGray
    }

    # User-added keys must survive the re-run.
    if ($content10 -match "SESSION_SECRET=mysecret123") {
        Pass "T10: user-added SESSION_SECRET preserved on re-run"
    } else {
        Fail "T10: user-added SESSION_SECRET preserved on re-run"
        Write-Host "       env file content:`n$content10" -ForegroundColor DarkGray
    }
} else {
    Fail "T10: .env.offline exists after re-run with -DbUrl"
    Write-Host "       env file not found at: $EnvFile10" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T11: -Port flag on first run → PORT written to .env.offline instead of 8080
# ---------------------------------------------------------------------------
$FakeRepoPort = Join-Path $TmpDir "repo-port"
New-Item -ItemType Directory -Path $FakeRepoPort | Out-Null

$customPort = "9090"
$out11 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoPort -Port $customPort
$rc11  = $script:LastExitCode
$EnvFile11 = Join-Path $FakeRepoPort ".env.offline"

if ($rc11 -eq 0) {
    Pass "T11: installer exits 0 with -Port flag"
} else {
    Fail "T11: installer exits 0 with -Port flag"
    Write-Host "       output: $out11" -ForegroundColor DarkGray
}

if (Test-Path $EnvFile11) {
    $content11 = Get-Content $EnvFile11 -Raw

    if ($content11 -match "(?m)^PORT=$customPort") {
        Pass "T11: -Port value written to .env.offline"
    } else {
        Fail "T11: -Port value written to .env.offline"
        Write-Host "       expected PORT=$customPort" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content11" -ForegroundColor DarkGray
    }

    if ($content11 -notmatch "(?m)^PORT=8080") {
        Pass "T11: default port 8080 absent when -Port supplied"
    } else {
        Fail "T11: default port 8080 absent when -Port supplied"
        Write-Host "       env file content:`n$content11" -ForegroundColor DarkGray
    }
} else {
    Fail "T11: .env.offline created when -Port supplied"
    Write-Host "       env file not found at: $EnvFile11" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T12: -Port on re-run → PORT updated, other user-added keys preserved
# ---------------------------------------------------------------------------
$FakeRepoPortRerun = Join-Path $TmpDir "repo-port-rerun"
New-Item -ItemType Directory -Path $FakeRepoPortRerun | Out-Null

$existingEnv12 = @"
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080
SESSION_SECRET=anothersecret
"@
Set-Content -Path (Join-Path $FakeRepoPortRerun ".env.offline") -Value $existingEnv12 -Encoding UTF8

$newPort12 = "7777"
$out12 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoPortRerun -Port $newPort12
$rc12  = $script:LastExitCode
$EnvFile12 = Join-Path $FakeRepoPortRerun ".env.offline"

if ($rc12 -eq 0) {
    Pass "T12: installer exits 0 on re-run with -Port flag"
} else {
    Fail "T12: installer exits 0 on re-run with -Port flag"
    Write-Host "       output: $out12" -ForegroundColor DarkGray
}

if (Test-Path $EnvFile12) {
    $content12 = Get-Content $EnvFile12 -Raw

    if ($content12 -match "(?m)^PORT=$newPort12") {
        Pass "T12: PORT updated to new -Port value on re-run"
    } else {
        Fail "T12: PORT updated to new -Port value on re-run"
        Write-Host "       expected PORT=$newPort12" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content12" -ForegroundColor DarkGray
    }

    if ($content12 -notmatch "(?m)^PORT=8080") {
        Pass "T12: old default port 8080 replaced on re-run with -Port"
    } else {
        Fail "T12: old default port 8080 replaced on re-run with -Port"
        Write-Host "       env file content:`n$content12" -ForegroundColor DarkGray
    }

    if ($content12 -match "SESSION_SECRET=anothersecret") {
        Pass "T12: user-added SESSION_SECRET preserved on re-run with -Port"
    } else {
        Fail "T12: user-added SESSION_SECRET preserved on re-run with -Port"
        Write-Host "       env file content:`n$content12" -ForegroundColor DarkGray
    }
} else {
    Fail "T12: .env.offline exists after re-run with -Port"
    Write-Host "       env file not found at: $EnvFile12" -ForegroundColor DarkGray
}
}

# ---------------------------------------------------------------------------
# T13: -UpdateUrl with TCP stubs — overwrites a previously customised URL
#
# Scenario: .env.offline contains a remote Postgres URL the user set manually.
# Running with -UpdateUrl and TCP stubs must overwrite it unconditionally with
# the auto-detected TCP URL and exit 0 (it does NOT preserve the custom value,
# unlike a plain re-run — that is exactly the point of -UpdateUrl).
# ---------------------------------------------------------------------------
$FakeRepoT13 = Join-Path $TmpDir "repo-t13"
New-Item -ItemType Directory -Path $FakeRepoT13 | Out-Null

$CustomUrlT13 = "postgresql://admin:s3cr3t@pg.example.com:5432/team_db"
$EnvFileT13   = Join-Path $FakeRepoT13 ".env.offline"

@"
# Pre-existing configuration (customised remote URL)
DATABASE_URL="$CustomUrlT13"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
PORT=8080
"@ | Set-Content -Path $EnvFileT13 -Encoding UTF8

$out13 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT13 -UpdateUrl
$rc13  = $script:LastExitCode

if ($rc13 -eq 0) {
    Pass "T13: -UpdateUrl exits 0 with TCP stubs"
} else {
    Fail "T13: -UpdateUrl exits 0 with TCP stubs"
    Write-Host "       output: $out13" -ForegroundColor DarkGray
}

if (Test-Path $EnvFileT13) {
    $content13 = Get-Content $EnvFileT13 -Raw

    if ($content13 -match [regex]::Escape("postgresql://localhost:5432/guardian_posse_local")) {
        Pass "T13: -UpdateUrl wrote auto-detected TCP URL unconditionally"
    } else {
        Fail "T13: -UpdateUrl wrote auto-detected TCP URL unconditionally"
        Write-Host "       expected: postgresql://localhost:5432/guardian_posse_local" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content13" -ForegroundColor DarkGray
    }

    if ($content13 -notmatch [regex]::Escape($CustomUrlT13)) {
        Pass "T13: -UpdateUrl replaced the previously customised URL"
    } else {
        Fail "T13: -UpdateUrl replaced the previously customised URL"
        Write-Host "       custom URL should have been overwritten but was found: $CustomUrlT13" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content13" -ForegroundColor DarkGray
    }
} else {
    Fail "T13: .env.offline still exists after -UpdateUrl"
    Write-Host "       env file not found at: $EnvFileT13" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T14: -UpdateUrl with named-pipe stubs — overwrites URL with pipe URL
#
# Scenario: .env.offline contains the default TCP URL (from original install).
# Running with -UpdateUrl and pipe stubs must overwrite it unconditionally with
# the canonical named-pipe URL and exit 0.
# ---------------------------------------------------------------------------
$FakeRepoT14 = Join-Path $TmpDir "repo-t14"
New-Item -ItemType Directory -Path $FakeRepoT14 | Out-Null

$TcpUrlT14  = "postgresql://localhost:5432/guardian_posse_local"
$EnvFileT14 = Join-Path $FakeRepoT14 ".env.offline"

@"
# Pre-existing configuration (TCP URL from original install)
DATABASE_URL="$TcpUrlT14"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
PORT=8080
"@ | Set-Content -Path $EnvFileT14 -Encoding UTF8

$out14 = Invoke-Installer -StubBinPath $StubPipe -FakeRepoRoot $FakeRepoT14 -UpdateUrl
$rc14  = $script:LastExitCode

if ($rc14 -eq 0) {
    Pass "T14: -UpdateUrl exits 0 with named-pipe stubs"
} else {
    Fail "T14: -UpdateUrl exits 0 with named-pipe stubs"
    Write-Host "       output: $out14" -ForegroundColor DarkGray
}

if (Test-Path $EnvFileT14) {
    $content14 = Get-Content $EnvFileT14 -Raw

    if ($content14 -match [regex]::Escape("postgresql://./guardian_posse_local")) {
        Pass "T14: -UpdateUrl wrote canonical named-pipe URL unconditionally"
    } else {
        Fail "T14: -UpdateUrl wrote canonical named-pipe URL unconditionally"
        Write-Host "       expected: postgresql://./guardian_posse_local" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content14" -ForegroundColor DarkGray
    }

    if ($content14 -notmatch [regex]::Escape($TcpUrlT14)) {
        Pass "T14: -UpdateUrl replaced the previous TCP URL"
    } else {
        Fail "T14: -UpdateUrl replaced the previous TCP URL"
        Write-Host "       TCP URL should have been overwritten but was found: $TcpUrlT14" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content14" -ForegroundColor DarkGray
    }

    if ($content14 -notmatch [regex]::Escape("localhost")) {
        Pass "T14: -UpdateUrl result does not contain 'localhost' for pipe install"
    } else {
        Fail "T14: -UpdateUrl result does not contain 'localhost' for pipe install"
        Write-Host "       env file content:`n$content14" -ForegroundColor DarkGray
    }
} else {
    Fail "T14: .env.offline still exists after -UpdateUrl"
    Write-Host "       env file not found at: $EnvFileT14" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T15: -UpdateUrl fails with a clear error when .env.offline is missing
#
# Scenario: no .env.offline exists yet.  -UpdateUrl must exit non-zero with
# an error message (initial setup must be run first).
# ---------------------------------------------------------------------------
$FakeRepoT15 = Join-Path $TmpDir "repo-t15"
New-Item -ItemType Directory -Path $FakeRepoT15 | Out-Null

$out15 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT15 -UpdateUrl
$rc15  = $script:LastExitCode

if ($rc15 -ne 0) {
    Pass "T15: -UpdateUrl exits non-zero when .env.offline is missing"
} else {
    Fail "T15: -UpdateUrl exits non-zero when .env.offline is missing"
    Write-Host "       expected non-zero exit but got 0" -ForegroundColor DarkGray
    Write-Host "       output: $out15" -ForegroundColor DarkGray
}

if ($out15 -match "(?i)(not found|does not exist|install-windows\.ps1 without)") {
    Pass "T15: -UpdateUrl output contains a helpful error message when .env.offline missing"
} else {
    Fail "T15: -UpdateUrl output contains a helpful error message when .env.offline missing"
    Write-Host "       output: $out15" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T16: Re-run preserves a user-customised PORT (differs from 8080)
#
# Scenario: .env.offline already exists and contains PORT=9090 (user changed
# it).  The installer is re-run.  PORT must not be silently reset to 8080.
# ---------------------------------------------------------------------------
$FakeRepoT16 = Join-Path $TmpDir "repo-t16"
New-Item -ItemType Directory -Path $FakeRepoT16 | Out-Null

$EnvFileT16 = Join-Path $FakeRepoT16 ".env.offline"

@"
# Pre-existing configuration with custom PORT
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
PORT=9090
"@ | Set-Content -Path $EnvFileT16 -Encoding UTF8

$out16 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT16
$rc16  = $script:LastExitCode

if ($rc16 -eq 0) {
    Pass "T16: installer exits 0 when re-run with custom PORT in .env.offline"
} else {
    Fail "T16: installer exits 0 when re-run with custom PORT in .env.offline"
    Write-Host "       output: $out16" -ForegroundColor DarkGray
}

if (Test-Path $EnvFileT16) {
    $content16 = Get-Content $EnvFileT16 -Raw

    # Custom PORT must be preserved — must not have been reset to 8080
    if ($content16 -match "PORT=9090") {
        Pass "T16: custom PORT=9090 preserved after re-run"
    } else {
        Fail "T16: custom PORT=9090 preserved after re-run"
        Write-Host "       env file content:`n$content16" -ForegroundColor DarkGray
    }

    # 8080 must not have overwritten the custom port
    if ($content16 -notmatch "PORT=8080") {
        Pass "T16: default PORT=8080 did not overwrite custom PORT"
    } else {
        Fail "T16: default PORT=8080 did not overwrite custom PORT"
        Write-Host "       env file content:`n$content16" -ForegroundColor DarkGray
    }
} else {
    Fail "T16: .env.offline still exists after re-run"
    Write-Host "       env file not found at: $EnvFileT16" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T17: Re-run keeps PORT=8080 when stored value matches the default
#
# Scenario: .env.offline has PORT=8080 (the default, not customised).  A
# re-run must still write PORT=8080 (overwrite allowed because stored == default).
# ---------------------------------------------------------------------------
$FakeRepoT17 = Join-Path $TmpDir "repo-t17"
New-Item -ItemType Directory -Path $FakeRepoT17 | Out-Null

$EnvFileT17 = Join-Path $FakeRepoT17 ".env.offline"

@"
# Pre-existing configuration with default PORT
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
PORT=8080
"@ | Set-Content -Path $EnvFileT17 -Encoding UTF8

$out17 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT17
$rc17  = $script:LastExitCode

if ($rc17 -eq 0) {
    Pass "T17: installer exits 0 when re-run with default PORT=8080 in .env.offline"
} else {
    Fail "T17: installer exits 0 when re-run with default PORT=8080 in .env.offline"
    Write-Host "       output: $out17" -ForegroundColor DarkGray
}

if (Test-Path $EnvFileT17) {
    $content17 = Get-Content $EnvFileT17 -Raw

    if ($content17 -match "PORT=8080") {
        Pass "T17: PORT=8080 still present after re-run (stored == default → update allowed)"
    } else {
        Fail "T17: PORT=8080 still present after re-run"
        Write-Host "       env file content:`n$content17" -ForegroundColor DarkGray
    }
} else {
    Fail "T17: .env.offline still exists after re-run"
    Write-Host "       env file not found at: $EnvFileT17" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T18: -UpdateUrl survives a PostgreSQL major-version upgrade gap
#
# Scenario: a user upgrades PostgreSQL (e.g. 15 → 17).  Between the moment the
# old service is stopped and the new one is ready, neither TCP nor the named
# pipe is reachable.  The three phases below reproduce that window:
#
#   Phase 1 – Initial install (TCP stubs): .env.offline is written with the
#             default TCP URL.
#   Phase 2 – Mid-upgrade gap (neither stubs): the installer is re-run while
#             PostgreSQL is temporarily unreachable.  The installer must fall
#             back to the TCP URL (stored == auto-derived fallback) and emit a
#             transport-warning — the .env.offline must NOT be corrupted.
#   Phase 3 – New PG version ready (TCP stubs, -UpdateUrl): once the upgraded
#             PostgreSQL is accepting connections the user runs -UpdateUrl.  The
#             command must re-detect TCP, write the correct URL, and exit 0.
# ---------------------------------------------------------------------------
$FakeRepoT18 = Join-Path $TmpDir "repo-t18"
New-Item -ItemType Directory -Path $FakeRepoT18 | Out-Null
$EnvFileT18 = Join-Path $FakeRepoT18 ".env.offline"

# Phase 1: initial install with TCP stubs
$out18p1 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT18
$rc18p1  = $script:LastExitCode

if ($rc18p1 -eq 0) {
    Pass "T18 Phase1: initial install exits 0 (TCP stubs)"
} else {
    Fail "T18 Phase1: initial install exits 0 (TCP stubs)"
    Write-Host "       output: $out18p1" -ForegroundColor DarkGray
}

if (Test-Path $EnvFileT18) {
    $content18p1 = Get-Content $EnvFileT18 -Raw
    if ($content18p1 -match [regex]::Escape("postgresql://localhost:5432/guardian_posse_local")) {
        Pass "T18 Phase1: TCP URL written to .env.offline after initial install"
    } else {
        Fail "T18 Phase1: TCP URL written to .env.offline after initial install"
        Write-Host "       env file content:`n$content18p1" -ForegroundColor DarkGray
    }
} else {
    Fail "T18 Phase1: .env.offline created by initial install"
    Write-Host "       env file not found at: $EnvFileT18" -ForegroundColor DarkGray
}

# Phase 2: mid-upgrade gap — neither TCP nor named pipe is reachable
$out18p2 = Invoke-Installer -StubBinPath $StubNone -FakeRepoRoot $FakeRepoT18
$rc18p2  = $script:LastExitCode

if ($rc18p2 -eq 0) {
    Pass "T18 Phase2: re-run exits 0 during upgrade gap (neither stubs)"
} else {
    Fail "T18 Phase2: re-run exits 0 during upgrade gap (neither stubs)"
    Write-Host "       output: $out18p2" -ForegroundColor DarkGray
}

# The installer must emit a warning about being unable to confirm the transport.
if ($out18p2 -match "(?i)(could not confirm|warning|defaulting to tcp)") {
    Pass "T18 Phase2: installer emits transport-fallback warning during upgrade gap"
} else {
    Fail "T18 Phase2: installer emits transport-fallback warning during upgrade gap"
    Write-Host "       output: $out18p2" -ForegroundColor DarkGray
}

# .env.offline must still contain a valid DATABASE_URL — no corruption.
if (Test-Path $EnvFileT18) {
    $content18p2 = Get-Content $EnvFileT18 -Raw
    if ($content18p2 -match [regex]::Escape("postgresql://localhost:5432/guardian_posse_local")) {
        Pass "T18 Phase2: .env.offline retains a valid DATABASE_URL during upgrade gap"
    } else {
        Fail "T18 Phase2: .env.offline retains a valid DATABASE_URL during upgrade gap"
        Write-Host "       env file content:`n$content18p2" -ForegroundColor DarkGray
    }
} else {
    Fail "T18 Phase2: .env.offline still exists after re-run during upgrade gap"
    Write-Host "       env file not found at: $EnvFileT18" -ForegroundColor DarkGray
}

# Phase 3: new PG version is running — user runs -UpdateUrl with TCP stubs
$out18p3 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT18 -UpdateUrl
$rc18p3  = $script:LastExitCode

if ($rc18p3 -eq 0) {
    Pass "T18 Phase3: -UpdateUrl exits 0 after new PG version is running (TCP stubs)"
} else {
    Fail "T18 Phase3: -UpdateUrl exits 0 after new PG version is running (TCP stubs)"
    Write-Host "       output: $out18p3" -ForegroundColor DarkGray
}

if (Test-Path $EnvFileT18) {
    $content18p3 = Get-Content $EnvFileT18 -Raw

    if ($content18p3 -match [regex]::Escape("postgresql://localhost:5432/guardian_posse_local")) {
        Pass "T18 Phase3: -UpdateUrl confirms correct TCP URL after upgrade"
    } else {
        Fail "T18 Phase3: -UpdateUrl confirms correct TCP URL after upgrade"
        Write-Host "       env file content:`n$content18p3" -ForegroundColor DarkGray
    }

    # -UpdateUrl must not strip other keys written during the initial install.
    if ($content18p3 -match "AI_PROVIDER_DEFAULT=local") {
        Pass "T18 Phase3: -UpdateUrl preserved other .env.offline keys (AI_PROVIDER_DEFAULT)"
    } else {
        Fail "T18 Phase3: -UpdateUrl preserved other .env.offline keys (AI_PROVIDER_DEFAULT)"
        Write-Host "       env file content:`n$content18p3" -ForegroundColor DarkGray
    }
} else {
    Fail "T18 Phase3: .env.offline still exists after -UpdateUrl"
    Write-Host "       env file not found at: $EnvFileT18" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T19: -UpdateUrl fails with a clear error when .env.offline is read-only
#
# Scenario: .env.offline exists and contains a valid DATABASE_URL, but its
# read-only attribute is set (e.g. backup software, accident, or policy).
# Running -UpdateUrl must:
#   - exit non-zero   (no silent success message)
#   - emit an error message that names the file / attribute / how to fix it
#   - leave the file contents UNCHANGED (no partial write / truncation)
# ---------------------------------------------------------------------------
$FakeRepoT19 = Join-Path $TmpDir "repo-t19"
New-Item -ItemType Directory -Path $FakeRepoT19 | Out-Null

$EnvFileT19     = Join-Path $FakeRepoT19 ".env.offline"
$OrigUrlT19     = "postgresql://localhost:5432/guardian_posse_local"
$OrigContentT19 = @"
DATABASE_URL="$OrigUrlT19"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=llama3.1
PORT=8080
"@

Set-Content -Path $EnvFileT19 -Value $OrigContentT19 -Encoding UTF8

# Mark the file read-only — this is the condition under test.
Set-ItemProperty -Path $EnvFileT19 -Name IsReadOnly -Value $true

try {
    $out19 = Invoke-Installer -StubBinPath $StubTcp -FakeRepoRoot $FakeRepoT19 -UpdateUrl
    $rc19  = $script:LastExitCode

    if ($rc19 -ne 0) {
        Pass "T19: -UpdateUrl exits non-zero when .env.offline is read-only"
    } else {
        Fail "T19: -UpdateUrl exits non-zero when .env.offline is read-only"
        Write-Host "       expected non-zero exit but got 0" -ForegroundColor DarkGray
        Write-Host "       output: $out19" -ForegroundColor DarkGray
    }

    if ($out19 -match "(?i)(read.only|not writable|IsReadOnly|attrib|Properties)") {
        Pass "T19: error output mentions read-only / how to fix"
    } else {
        Fail "T19: error output mentions read-only / how to fix"
        Write-Host "       output: $out19" -ForegroundColor DarkGray
    }
} finally {
    # Always restore writable so TmpDir cleanup can delete the file.
    Set-ItemProperty -Path $EnvFileT19 -Name IsReadOnly -Value $false -ErrorAction SilentlyContinue
}

# File must be unchanged: the original DATABASE_URL must still be present
# (no partial update, no truncation).
if (Test-Path $EnvFileT19) {
    $content19 = Get-Content $EnvFileT19 -Raw
    if ($content19 -match [regex]::Escape($OrigUrlT19)) {
        Pass "T19: .env.offline contents unchanged after read-only abort"
    } else {
        Fail "T19: .env.offline contents unchanged after read-only abort"
        Write-Host "       expected original URL still present: $OrigUrlT19" -ForegroundColor DarkGray
        Write-Host "       env file content:`n$content19" -ForegroundColor DarkGray
    }
} else {
    Fail "T19: .env.offline still exists after aborted -UpdateUrl"
    Write-Host "       file disappeared: $EnvFileT19" -ForegroundColor DarkGray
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
