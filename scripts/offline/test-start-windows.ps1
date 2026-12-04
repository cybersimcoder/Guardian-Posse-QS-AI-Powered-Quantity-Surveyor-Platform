#Requires -Version 5.1
<#
.SYNOPSIS
    Test suite: .env.offline validation in start-windows.ps1.

.DESCRIPTION
    Exercises the guard blocks in start-windows.ps1:
      1. File-absent guard  — exits with "not found" + install hint
      2. DATABASE_URL-absent guard — exits with "DATABASE_URL is not set"
      3. DATABASE_URL-empty guard  — exits with "DATABASE_URL is not set"
      4. Valid TCP URL            — validation passes, Database is reachable
      5. Valid named-pipe URL     — validation passes, "named pipe" in output

    Tests run in complete isolation — no real PostgreSQL, Ollama, or pnpm
    needed.  OFFLINE_ENV_FILE points at a temp file so start-windows.ps1
    never touches the real workspace root.  pg_isready is stubbed via a
    temp directory prepended to PATH that contains a pg_isready.cmd
    returning exit 0.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\offline\test-start-windows.ps1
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

$ScriptDir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$StartScript = Join-Path $ScriptDir "start-windows.ps1"

# Temp workspace — cleaned up on exit.
$TmpDir = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), [System.IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Path $TmpDir | Out-Null

# Stub bin directory — pg_isready.cmd always returns 0 here.
$StubBinOk  = Join-Path $TmpDir "stubs-ok"
$StubBinFail = Join-Path $TmpDir "stubs-fail"
New-Item -ItemType Directory -Path $StubBinOk  | Out-Null
New-Item -ItemType Directory -Path $StubBinFail | Out-Null

# pg_isready stub that exits 0 (reachable)
Set-Content -Path (Join-Path $StubBinOk "pg_isready.cmd") -Value "@exit /b 0"
# pg_isready stub that exits 1 (not reachable) — used by failure tests below
Set-Content -Path (Join-Path $StubBinFail "pg_isready.cmd") -Value "@exit /b 1"

try {

# ---------------------------------------------------------------------------
# run_start ENV_FILE_PATH [STUB_BIN_PATH]
#   Runs start-windows.ps1 with OFFLINE_ENV_FILE pointing at ENV_FILE_PATH.
#   Returns combined stdout+stderr.  Exit code is in $LASTEXITCODE.
#   When STUB_BIN_PATH is provided it is prepended to PATH so external
#   commands (pg_isready, pnpm, etc.) are stubbed.
# ---------------------------------------------------------------------------
function Invoke-StartScript {
    param(
        [string]$EnvFilePath,
        [string]$StubBinPath = $StubBinOk,
        # Optional extra env vars injected into the child process before the script
        # starts.  Used by regression tests that simulate an inherited DATABASE_URL.
        [hashtable]$ExtraEnv = @{}
    )

    # Build a PATH that includes our stubs first, so pg_isready is satisfied.
    $stubPath = if ($StubBinPath) { "$StubBinPath;$env:PATH" } else { $env:PATH }

    # Run start-windows.ps1 in a child process so it cannot kill our test
    # session when it calls exit 1.  We capture all output and the exit code.
    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName  = "powershell.exe"
    $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$StartScript`" -NoOpen"
    $psi.EnvironmentVariables["OFFLINE_ENV_FILE"]    = $EnvFilePath
    $psi.EnvironmentVariables["OFFLINE_NO_BROWSER"]  = "1"
    $psi.EnvironmentVariables["PATH"]                = $stubPath
    $psi.EnvironmentVariables["GP_PARENT_PID"]       = ""
    foreach ($kv in $ExtraEnv.GetEnumerator()) {
        $psi.EnvironmentVariables[$kv.Key] = $kv.Value
    }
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
# T1: .env.offline absent → clear error, exits non-zero, mentions install
# ---------------------------------------------------------------------------
$AbsentFile = Join-Path $TmpDir "does_not_exist.env"
$out = Invoke-StartScript -EnvFilePath $AbsentFile
$rc  = $script:LastExitCode

if ($rc -ne 0) { Pass "T1: exits non-zero when .env.offline is absent" }
else           { Fail "T1: exits non-zero when .env.offline is absent" }

if ($out -match "not found") { Pass "T1: 'not found' appears in error output" }
else                         { Fail "T1: 'not found' appears in error output"; Write-Host "       output: $out" -ForegroundColor DarkGray }

if ($out -imatch "install") { Pass "T1: 'install' mentioned in error output" }
else                        { Fail "T1: 'install' mentioned in error output"; Write-Host "       output: $out" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T2: .env.offline exists but DATABASE_URL key is absent → error, non-zero
# ---------------------------------------------------------------------------
$Env2 = Join-Path $TmpDir "env2.env"
Set-Content -Path $Env2 -Value @"
AI_PROVIDER_DEFAULT=local
PORT=8080
"@

$out2 = Invoke-StartScript -EnvFilePath $Env2
$rc2  = $script:LastExitCode

if ($rc2 -ne 0) { Pass "T2: exits non-zero when DATABASE_URL key is absent" }
else            { Fail "T2: exits non-zero when DATABASE_URL key is absent" }

if ($out2 -match "DATABASE_URL") { Pass "T2: error mentions DATABASE_URL" }
else                             { Fail "T2: error mentions DATABASE_URL"; Write-Host "       output: $out2" -ForegroundColor DarkGray }

if ($out2 -imatch "install") { Pass "T2: mentions install in error output" }
else                         { Fail "T2: mentions install in error output"; Write-Host "       output: $out2" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T3: .env.offline exists but DATABASE_URL is explicitly empty → non-zero
# ---------------------------------------------------------------------------
$Env3 = Join-Path $TmpDir "env3.env"
Set-Content -Path $Env3 -Value @"
DATABASE_URL=
AI_PROVIDER_DEFAULT=local
PORT=8080
"@

$out3 = Invoke-StartScript -EnvFilePath $Env3
$rc3  = $script:LastExitCode

if ($rc3 -ne 0) { Pass "T3: exits non-zero when DATABASE_URL is explicitly empty" }
else            { Fail "T3: exits non-zero when DATABASE_URL is explicitly empty" }

if ($out3 -match "DATABASE_URL") { Pass "T3: error mentions DATABASE_URL" }
else                             { Fail "T3: error mentions DATABASE_URL"; Write-Host "       output: $out3" -ForegroundColor DarkGray }

# ---------------------------------------------------------------------------
# T4: Valid TCP URL → DATABASE_URL validation passes
#     pg_isready stub exits 0, so the pre-flight check succeeds.
#     pnpm is not on PATH so start-windows.ps1 will eventually error when
#     it tries to launch services — but that is AFTER validation, which is
#     what we are testing here.  We check the output for the "reachable"
#     confirmation message written before the pnpm launch.
# ---------------------------------------------------------------------------
$Env4 = Join-Path $TmpDir "env4.env"
Set-Content -Path $Env4 -Value @"
DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080
"@

$out4 = Invoke-StartScript -EnvFilePath $Env4 -StubBinPath $StubBinOk
# We do NOT assert exit code 0 here because pnpm is absent in the stub env
# and the script will fail after validation.  We only assert that:
#   (a) the DATABASE_URL error block was NOT triggered, and
#   (b) the "reachable" confirmation was printed.

if ($out4 -notmatch "DATABASE_URL is not set") {
    Pass "T4: DATABASE_URL error NOT triggered for valid TCP URL"
} else {
    Fail "T4: DATABASE_URL error NOT triggered for valid TCP URL"
    Write-Host "       output: $out4" -ForegroundColor DarkGray
}

if ($out4 -imatch "reachable|verifying") {
    Pass "T4: 'reachable' or 'verifying' confirmation printed for TCP URL"
} else {
    Fail "T4: 'reachable' or 'verifying' confirmation printed for TCP URL"
    Write-Host "       output: $out4" -ForegroundColor DarkGray
}

if ($out4 -match "localhost") {
    Pass "T4: hostname 'localhost' appears in verification output"
} else {
    Fail "T4: hostname 'localhost' appears in verification output"
    Write-Host "       output: $out4" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T5: Valid named-pipe URL → DATABASE_URL validation passes
#     Host is "." (Windows libpq named-pipe convention).
#     pg_isready stub exits 0.
# ---------------------------------------------------------------------------
$Env5 = Join-Path $TmpDir "env5.env"
Set-Content -Path $Env5 -Value @"
DATABASE_URL="postgresql://./guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080
"@

$out5 = Invoke-StartScript -EnvFilePath $Env5 -StubBinPath $StubBinOk

if ($out5 -notmatch "DATABASE_URL is not set") {
    Pass "T5: DATABASE_URL error NOT triggered for named-pipe URL"
} else {
    Fail "T5: DATABASE_URL error NOT triggered for named-pipe URL"
    Write-Host "       output: $out5" -ForegroundColor DarkGray
}

if ($out5 -imatch "named pipe|reachable|verifying") {
    Pass "T5: named-pipe verification message appears in output"
} else {
    Fail "T5: named-pipe verification message appears in output"
    Write-Host "       output: $out5" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T6: TCP URL with custom host:port → correct host:port in verification output
# ---------------------------------------------------------------------------
$Env6 = Join-Path $TmpDir "env6.env"
Set-Content -Path $Env6 -Value @"
DATABASE_URL="postgresql://db.internal:5433/mydb"
AI_PROVIDER_DEFAULT=local
PORT=8080
"@

$out6 = Invoke-StartScript -EnvFilePath $Env6 -StubBinPath $StubBinOk

if ($out6 -notmatch "DATABASE_URL is not set") {
    Pass "T6: DATABASE_URL error NOT triggered for custom host:port TCP URL"
} else {
    Fail "T6: DATABASE_URL error NOT triggered for custom host:port TCP URL"
    Write-Host "       output: $out6" -ForegroundColor DarkGray
}

if ($out6 -match "db\.internal" -and $out6 -match "5433") {
    Pass "T6: custom host 'db.internal' and port '5433' appear in verification output"
} else {
    Fail "T6: custom host 'db.internal' and port '5433' appear in verification output"
    Write-Host "       output: $out6" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T7: URL with credentials (user:pass@host:port) → userinfo stripped, host shown
# ---------------------------------------------------------------------------
$Env7 = Join-Path $TmpDir "env7.env"
Set-Content -Path $Env7 -Value @"
DATABASE_URL="postgresql://admin:s3cr3t@authhost:5432/mydb"
AI_PROVIDER_DEFAULT=local
PORT=8080
"@

$out7 = Invoke-StartScript -EnvFilePath $Env7 -StubBinPath $StubBinOk

if ($out7 -notmatch "DATABASE_URL is not set") {
    Pass "T7: DATABASE_URL error NOT triggered for URL with credentials"
} else {
    Fail "T7: DATABASE_URL error NOT triggered for URL with credentials"
    Write-Host "       output: $out7" -ForegroundColor DarkGray
}

if ($out7 -match "authhost") {
    Pass "T7: host 'authhost' appears in verification output after stripping credentials"
} else {
    Fail "T7: host 'authhost' appears in verification output after stripping credentials"
    Write-Host "       output: $out7" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T8: Quoted DATABASE_URL (with surrounding double-quotes in .env) → parsed OK
#     install-windows.ps1 writes DATABASE_URL="postgresql://..." with quotes;
#     start-windows.ps1 strips them when loading the env file.
# ---------------------------------------------------------------------------
$Env8 = Join-Path $TmpDir "env8.env"
Set-Content -Path $Env8 -Value 'DATABASE_URL="postgresql://localhost:5432/guardian_posse_local"
AI_PROVIDER_DEFAULT=local
PORT=8080'

$out8 = Invoke-StartScript -EnvFilePath $Env8 -StubBinPath $StubBinOk

if ($out8 -notmatch "DATABASE_URL is not set") {
    Pass "T8: Quoted DATABASE_URL parsed correctly (no false empty-value error)"
} else {
    Fail "T8: Quoted DATABASE_URL parsed correctly (no false empty-value error)"
    Write-Host "       output: $out8" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# T9: Regression — inherited DATABASE_URL must not bypass .env.offline check
#
# start-windows.ps1 must clear any inherited DATABASE_URL BEFORE loading the
# env file.  Without the `Remove-Item Env:DATABASE_URL` guard, a parent
# process that exports DATABASE_URL would cause validation to silently pass
# even when the env file omits or empties the key.
#
# This test simulates that scenario by:
#   - injecting DATABASE_URL into the child process environment directly
#     (via ExtraEnv, which sets it in ProcessStartInfo.EnvironmentVariables)
#   - providing an .env.offline that does NOT contain DATABASE_URL
#   - asserting that start-windows.ps1 still exits non-zero and prints
#     the "DATABASE_URL is not set" error
# ---------------------------------------------------------------------------
$Env9 = Join-Path $TmpDir "env9.env"
Set-Content -Path $Env9 -Value @"
AI_PROVIDER_DEFAULT=local
PORT=8080
"@

$out9 = Invoke-StartScript `
    -EnvFilePath $Env9 `
    -ExtraEnv @{ DATABASE_URL = "postgresql://inherited-host:5432/should_not_use" }
$rc9  = $script:LastExitCode

if ($rc9 -ne 0) {
    Pass "T9: exits non-zero even when DATABASE_URL is inherited from parent process"
} else {
    Fail "T9: exits non-zero even when DATABASE_URL is inherited from parent process"
    Write-Host "       output: $out9" -ForegroundColor DarkGray
}

if ($out9 -match "DATABASE_URL") {
    Pass "T9: error message mentions DATABASE_URL (not silently passing on inherited value)"
} else {
    Fail "T9: error message mentions DATABASE_URL (not silently passing on inherited value)"
    Write-Host "       output: $out9" -ForegroundColor DarkGray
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
