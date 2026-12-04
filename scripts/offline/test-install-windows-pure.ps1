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

# Abort stub — in the pure-test context Abort throws so tests can catch
# the error with try/catch.  The real installer calls exit 1 instead.
function Abort([string]$msg) { throw "ABORT: $msg" }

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
# -UpdateUrl / -Repair repair-path tests (W-U1, W-U2)
#
# These tests exercise the env-file update logic that mirrors the
# -UpdateUrl early-exit block in install-windows.ps1.  Set-EnvVarInFile
# below is a parameter-ised replica of Set-EnvVar from install-windows.ps1
# so tests run without touching the real .env.offline or spawning a child
# process.
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — Set-EnvVarInFile body MUST stay identical to the
# Set-EnvVar body in install-windows.ps1 (except the $File param replaces
# the module-level $EnvFile variable).
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# ---------------------------------------------------------------------------

# SYNC-MARKER-BEGIN: set-env-var-win (source: install-windows.ps1 Set-EnvVar — keep identical logic)
function Set-EnvVarInFile([string]$File, [string]$Key, [string]$Value) {
    if (Test-Path $File) {
        $fileInfo = Get-Item $File
        if ($fileInfo.IsReadOnly) {
            Abort ".env.offline is read-only and cannot be updated.`nClear the read-only attribute and re-run:`n  attrib -R `"$File`"`nOr right-click the file → Properties → uncheck 'Read-only'."
        }
        $content = Get-Content $File -Raw
        if ($content -match "(?m)^$([regex]::Escape($Key))=") {
            $content = $content -replace "(?m)^$([regex]::Escape($Key))=.*", "$Key=$Value"
            try {
                Set-Content -Path $File -Value $content -NoNewline -ErrorAction Stop
            } catch {
                Abort "Failed to write '$Key' to .env.offline: $_`nCheck file permissions and try again."
            }
        } else {
            try {
                Add-Content -Path $File -Value "$Key=$Value" -ErrorAction Stop
            } catch {
                Abort "Failed to append '$Key' to .env.offline: $_`nCheck file permissions and try again."
            }
        }
    }
}
# SYNC-MARKER-END: set-env-var-win

# Helper: mirrors the -UpdateUrl block — re-detects the URL and writes it.
# Accepts the new URL as a parameter so no real pg_isready call is needed.
function Invoke-UpdateUrlInFile([string]$File, [string]$NewDatabaseUrl) {
    Set-EnvVarInFile -File $File -Key "DATABASE_URL" -Value "`"$NewDatabaseUrl`""
}

$TmpDir = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), [System.IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Path $TmpDir | Out-Null

$OldSocketUrl = "postgresql://./guardian_posse_local_pg16"
$NewSocketUrl  = "postgresql://./guardian_posse_local_pg17"
$TcpCustomUrl  = "postgresql://localhost:5432/guardian_posse_local"

# ---------------------------------------------------------------------------
# W-U1: -UpdateUrl overwrites a previously customised DATABASE_URL
#       Simulates a PG major-version upgrade: the user had a custom/old URL;
#       -UpdateUrl MUST replace it with the freshly detected value.
# ---------------------------------------------------------------------------
$envFile1 = Join-Path $TmpDir "env_wu1.offline"
Set-Content -Path $envFile1 -Value ("DATABASE_URL=`"$OldSocketUrl`"`n" +
    "AI_PROVIDER_DEFAULT=local`n" +
    "PORT=8080`n") -NoNewline

Invoke-UpdateUrlInFile -File $envFile1 -NewDatabaseUrl $NewSocketUrl

$content1 = Get-Content $envFile1 -Raw
if ($content1 -match [regex]::Escape("DATABASE_URL=`"$NewSocketUrl`"")) {
    Pass "W-U1: -UpdateUrl writes newly detected DATABASE_URL"
} else {
    Fail "W-U1: -UpdateUrl writes newly detected DATABASE_URL"
    Write-Host "       expected: DATABASE_URL=`"$NewSocketUrl`"" -ForegroundColor DarkGray
    Write-Host "       file: $content1" -ForegroundColor DarkGray
}
if ($content1 -notmatch [regex]::Escape($OldSocketUrl)) {
    Pass "W-U1: old DATABASE_URL is replaced (not present after -UpdateUrl)"
} else {
    Fail "W-U1: old DATABASE_URL is replaced (not present after -UpdateUrl)"
    Write-Host "       still contains: $OldSocketUrl" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# W-U2: -UpdateUrl leaves SESSION_SECRET, custom PORT, and other keys untouched
#       Regression guard: only DATABASE_URL should change; no other lines in
#       .env.offline should be added, removed, or rewritten.
# ---------------------------------------------------------------------------
$envFile2 = Join-Path $TmpDir "env_wu2.offline"
Set-Content -Path $envFile2 -Value ("DATABASE_URL=`"$OldSocketUrl`"`n" +
    "AI_PROVIDER_DEFAULT=local`n" +
    "SESSION_SECRET=supersecret999`n" +
    "MY_CUSTOM_KEY=keepme`n" +
    "PORT=3001`n") -NoNewline

Invoke-UpdateUrlInFile -File $envFile2 -NewDatabaseUrl $TcpCustomUrl

$content2 = Get-Content $envFile2 -Raw
if ($content2 -match [regex]::Escape("DATABASE_URL=`"$TcpCustomUrl`"")) {
    Pass "W-U2: -UpdateUrl writes the new DATABASE_URL"
} else {
    Fail "W-U2: -UpdateUrl writes the new DATABASE_URL"
    Write-Host "       file: $content2" -ForegroundColor DarkGray
}
if ($content2 -notmatch [regex]::Escape($OldSocketUrl)) {
    Pass "W-U2: old DATABASE_URL is gone after -UpdateUrl"
} else {
    Fail "W-U2: old DATABASE_URL still present"
    Write-Host "       file: $content2" -ForegroundColor DarkGray
}
if ($content2 -match "SESSION_SECRET=supersecret999") {
    Pass "W-U2: SESSION_SECRET untouched by -UpdateUrl"
} else {
    Fail "W-U2: SESSION_SECRET untouched by -UpdateUrl"
    Write-Host "       file: $content2" -ForegroundColor DarkGray
}
if ($content2 -match "MY_CUSTOM_KEY=keepme") {
    Pass "W-U2: MY_CUSTOM_KEY untouched by -UpdateUrl"
} else {
    Fail "W-U2: MY_CUSTOM_KEY untouched by -UpdateUrl"
    Write-Host "       file: $content2" -ForegroundColor DarkGray
}
if ($content2 -match "PORT=3001") {
    Pass "W-U2: customised PORT untouched by -UpdateUrl"
} else {
    Fail "W-U2: customised PORT untouched by -UpdateUrl"
    Write-Host "       file: $content2" -ForegroundColor DarkGray
}

Remove-Item -Recurse -Force $TmpDir

# ---------------------------------------------------------------------------
# W-RO1: Set-EnvVar aborts when .env.offline is read-only (existing key)
#
# Simulates the hub installer trying to write DATABASE_URL (or any other
# key it always writes, such as SESSION_SECRET or AI_PROVIDER_DEFAULT) when
# the user's .env.offline already has that key but the file is read-only.
#
# Expected:
#   • Abort is called  → the function throws (caught here by try/catch)
#   • The error message contains "read-only"
#   • The file content is byte-for-byte unchanged
# ---------------------------------------------------------------------------
$TmpDirRO = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), [System.IO.Path]::GetRandomFileName())
New-Item -ItemType Directory -Path $TmpDirRO | Out-Null

$roFile1 = Join-Path $TmpDirRO "env_ro1.offline"
$roContent1 = "DATABASE_URL=`"postgresql://localhost:5432/guardian_posse_local`"`nSESSION_SECRET=abc123`n"
Set-Content -Path $roFile1 -Value $roContent1 -NoNewline
Set-ItemProperty -Path $roFile1 -Name IsReadOnly -Value $true

$abortFired1 = $false
try {
    Set-EnvVarInFile -File $roFile1 -Key "DATABASE_URL" -Value "`"postgresql://./guardian_posse_local`""
} catch {
    if ("$_" -match "read-only") { $abortFired1 = $true }
}

if ($abortFired1) {
    Pass "W-RO1: Set-EnvVar aborts with read-only error when file is read-only (existing key)"
} else {
    Fail "W-RO1: Set-EnvVar aborts with read-only error when file is read-only (existing key)"
}

# Reset read-only so we can read/compare without triggering a second guard
Set-ItemProperty -Path $roFile1 -Name IsReadOnly -Value $false
$afterRO1 = Get-Content $roFile1 -Raw
if ($afterRO1 -eq $roContent1) {
    Pass "W-RO1: read-only .env.offline is byte-for-byte unchanged after aborted write"
} else {
    Fail "W-RO1: read-only .env.offline is byte-for-byte unchanged after aborted write"
    Write-Host "       expected: $roContent1" -ForegroundColor DarkGray
    Write-Host "       got:      $afterRO1" -ForegroundColor DarkGray
}

# ---------------------------------------------------------------------------
# W-RO2: Set-EnvVar aborts when .env.offline is read-only (new/append key)
#
# Simulates the hub installer trying to append a key that does not yet exist
# (e.g. KOJIE_API_KEY added on first run) when the file is read-only.  This
# exercises the Add-Content branch, which must also fail fast rather than
# silently leaving the key unset.
#
# Expected:
#   • Abort is called  → the function throws
#   • The error message contains "read-only"
#   • The file content is byte-for-byte unchanged (key was NOT appended)
# ---------------------------------------------------------------------------
$roFile2 = Join-Path $TmpDirRO "env_ro2.offline"
$roContent2 = "AI_PROVIDER_DEFAULT=local`nPORT=8080`n"
Set-Content -Path $roFile2 -Value $roContent2 -NoNewline
Set-ItemProperty -Path $roFile2 -Name IsReadOnly -Value $true

$abortFired2 = $false
try {
    Set-EnvVarInFile -File $roFile2 -Key "KOJIE_API_KEY" -Value "test-key-value"
} catch {
    if ("$_" -match "read-only") { $abortFired2 = $true }
}

if ($abortFired2) {
    Pass "W-RO2: Set-EnvVar aborts with read-only error for new key (append path)"
} else {
    Fail "W-RO2: Set-EnvVar aborts with read-only error for new key (append path)"
}

Set-ItemProperty -Path $roFile2 -Name IsReadOnly -Value $false
$afterRO2 = Get-Content $roFile2 -Raw
if ($afterRO2 -eq $roContent2) {
    Pass "W-RO2: read-only .env.offline is byte-for-byte unchanged after aborted append"
} else {
    Fail "W-RO2: read-only .env.offline is byte-for-byte unchanged after aborted append"
    Write-Host "       expected: $roContent2" -ForegroundColor DarkGray
    Write-Host "       got:      $afterRO2" -ForegroundColor DarkGray
}

Remove-Item -Recurse -Force $TmpDirRO

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
Write-Host ""
Write-Host "Results: $PASS passed, $FAIL failed"
if ($FAIL -gt 0) { exit 1 }
