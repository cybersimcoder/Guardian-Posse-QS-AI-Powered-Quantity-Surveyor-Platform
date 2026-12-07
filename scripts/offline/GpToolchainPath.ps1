# Shared module (ASCII only): makes the Windows tools the installer and the start
# script need findable even when the inherited PATH is incomplete.
$script:GpNodeVersion = "22.23.5"
$script:GpNodeZipSha256 = "4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3"

$script:GpPgVersion = "16.10-1"
$script:GpPgZipSha256 = "ebb3b6af4fa69dea9951b66855bc4d42dc04e56ccb9aa7024ce3c58bd89d6b0c"

function Get-GpPgRoot {
    return (Join-Path $env:LOCALAPPDATA "GuardianPosse\toolchains\postgresql-$($script:GpPgVersion)")
}

function Get-GpPgData {
    return (Join-Path $env:LOCALAPPDATA "GuardianPosse\postgres-data")
}

# Expand-Archive in Windows PowerShell 5.1 takes many minutes on large zips.
function Expand-GpZip([string]$Zip, [string]$Dest) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory($Zip, $Dest)
}

function Get-GpNodeRoot {
    return (Join-Path $env:LOCALAPPDATA "GuardianPosse\toolchains\node-v$($script:GpNodeVersion)-win-x64")
}

function Initialize-GpPath {
    $parts = New-Object System.Collections.Generic.List[string]
    $sysRoot = if ($env:SystemRoot) { $env:SystemRoot } else { "C:\Windows" }
    foreach ($d in @(
        (Join-Path $sysRoot "System32"),
        $sysRoot,
        (Join-Path $sysRoot "System32\WindowsPowerShell\v1.0"),
        (Join-Path $env:LOCALAPPDATA "Microsoft\WindowsApps"),
        (Get-GpNodeRoot),
        (Join-Path (Get-GpPgRoot) "bin"),
        (Join-Path $env:LOCALAPPDATA "GuardianPosse\toolchains\pnpm-10.26.1\node_modules\.bin")
    )) { if ($d -and (Test-Path -LiteralPath $d)) { $parts.Add($d) } }
    foreach ($scope in @("Machine", "User")) {
        $v = [System.Environment]::GetEnvironmentVariable("PATH", $scope)
        if ($v) { foreach ($p in $v.Split(";")) { if ($p) { $parts.Add($p) } } }
    }
    foreach ($p in $env:PATH.Split(";")) { if ($p) { $parts.Add($p) } }
    $seen = @{}
    $out = foreach ($p in $parts) { $k = $p.TrimEnd("\").ToLowerInvariant(); if (-not $seen.ContainsKey($k)) { $seen[$k] = $true; $p } }
    $env:PATH = ($out -join ";")
}

# Installs the pinned official Node.js zip for the current user (no admin rights,
# no package manager). The download is checked against a pinned SHA-256.
function Install-GpNode {
    $root = Get-GpNodeRoot
    if (Test-Path -LiteralPath (Join-Path $root "node.exe")) { return }
    $tool = Split-Path -Parent $root
    New-Item -ItemType Directory -Force -Path $tool | Out-Null
    $name = "node-v$($script:GpNodeVersion)-win-x64"
    $zip = Join-Path $tool "$name.zip"
    [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072
    Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/v$($script:GpNodeVersion)/$name.zip" -OutFile $zip
    $actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $script:GpNodeZipSha256) {
        Remove-Item -LiteralPath $zip -Force
        throw "Downloaded Node.js did not match the pinned SHA-256 ($actual)."
    }
    $stage = Join-Path $tool "$name.staging"
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    Expand-GpZip $zip $stage
    Move-Item -LiteralPath (Join-Path $stage $name) -Destination $root
    Remove-Item -LiteralPath $stage -Recurse -Force
    Remove-Item -LiteralPath $zip -Force
}

# Installs the pinned official PostgreSQL binaries for the current user (no admin
# rights, no Windows service). The download is checked against a pinned SHA-256.
function Install-GpPostgres {
    $root = Get-GpPgRoot
    if (Test-Path -LiteralPath (Join-Path $root "bin\pg_ctl.exe")) { return }
    $tool = Split-Path -Parent $root
    New-Item -ItemType Directory -Force -Path $tool | Out-Null
    $zip = Join-Path $tool "postgresql-$($script:GpPgVersion).zip"
    [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072
    $ProgressPreference = "SilentlyContinue"
    Invoke-WebRequest -UseBasicParsing -Uri "https://get.enterprisedb.com/postgresql/postgresql-$($script:GpPgVersion)-windows-x64-binaries.zip" -OutFile $zip
    $actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $script:GpPgZipSha256) {
        Remove-Item -LiteralPath $zip -Force
        throw "Downloaded PostgreSQL did not match the pinned SHA-256 ($actual)."
    }
    $stage = Join-Path $tool "postgresql-$($script:GpPgVersion).staging"
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    Expand-GpZip $zip $stage
    Move-Item -LiteralPath (Join-Path $stage "pgsql") -Destination $root
    Remove-Item -LiteralPath $stage -Recurse -Force
    Remove-Item -LiteralPath $zip -Force
}

# Creates (first run) and starts the per-user PostgreSQL server on localhost:5432.
# Trust authentication is limited to this machine's loopback; the superuser is the
# current Windows user, matching the passwordless DATABASE_URL the app uses.
function Start-GpPostgres {
    $bin = Join-Path (Get-GpPgRoot) "bin"
    $data = Get-GpPgData
    if (-not (Test-Path -LiteralPath (Join-Path $data "PG_VERSION"))) {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $data) | Out-Null
        & (Join-Path $bin "initdb.exe") -D $data -U $env:USERNAME -A trust -E UTF8 --locale=C | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "initdb failed (exit $LASTEXITCODE)." }
    }
    $ready = Join-Path $bin "pg_isready.exe"
    & $ready -h localhost -p 5432 | Out-Null
    if ($LASTEXITCODE -eq 0) { return }
    # A server left over from a killed run (or a stale lock file) would block a new start.
    $root = (Get-GpPgRoot)
    Get-Process -Name postgres -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    $pidFile = Join-Path $data "postmaster.pid"
    if (Test-Path -LiteralPath $pidFile) { Remove-Item -LiteralPath $pidFile -Force -ErrorAction SilentlyContinue }
    $log = Join-Path (Split-Path -Parent $data) "postgres.log"
    # Started directly (not through pg_ctl): a pipeline waiting on pg_ctl never returns
    # because the server inherits its output handle.
    Start-Process -FilePath (Join-Path $bin "postgres.exe") -ArgumentList @("-D", "`"$data`"", "-p", "5432", "-c", "listen_addresses=localhost") -WindowStyle Hidden -RedirectStandardError $log | Out-Null
    for ($i = 1; $i -le 30; $i++) {
        Start-Sleep -Seconds 1
        & $ready -h localhost -p 5432 | Out-Null
        if ($LASTEXITCODE -eq 0) { return }
    }
    throw "PostgreSQL did not start within 30 seconds; see $log"
}
