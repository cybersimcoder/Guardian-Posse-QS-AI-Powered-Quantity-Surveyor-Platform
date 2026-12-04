# Shared module (ASCII only): makes the Windows tools the installer and the start
# script need findable even when the inherited PATH is incomplete.
$script:GpNodeVersion = "22.23.5"
$script:GpNodeZipSha256 = "4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3"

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
    Expand-Archive -LiteralPath $zip -DestinationPath $stage -Force
    Move-Item -LiteralPath (Join-Path $stage $name) -Destination $root
    Remove-Item -LiteralPath $stage -Recurse -Force
    Remove-Item -LiteralPath $zip -Force
}
