#Requires -Version 5.1
# Source preparation only: no install, service activation, signing or key changes.
[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$keys = @("NODE_ENV", "BASE_PATH", "VITE_GP_AUTH_MODE", "VITE_GP_LOCAL_OPERATOR_ACCESS")
$before = @{}
foreach ($key in $keys) { $before[$key] = [Environment]::GetEnvironmentVariable($key, "Process") }
Push-Location $root
try {
    $env:NODE_ENV = "production"
    $env:BASE_PATH = "/"
    $env:VITE_GP_AUTH_MODE = "local"
    $env:VITE_GP_LOCAL_OPERATOR_ACCESS = "disabled"
    # Shared outputs precede frontend provenance; never re-seal existing dist.
    & pnpm --filter "@guardian-posse/nucleus-sdk" run build
    if ($LASTEXITCODE -ne 0) { throw "NUCLEUS_SDK_BUILD_FAILED" }
    & pnpm --filter "@workspace/guardian-qs" run build
    if ($LASTEXITCODE -ne 0) { throw "WINDOWS_FRONTEND_BUILD_FAILED" }
    & node (Join-Path $PSScriptRoot "lifecycle\managed-frontend.mjs") --verify
    if ($LASTEXITCODE -ne 0) { throw "WINDOWS_FRONTEND_VERIFICATION_FAILED" }
    Write-Host "Prebuilt frontend verified. Checksums are not release approval; managed execution remains gated."
} finally {
    foreach ($key in $keys) { [Environment]::SetEnvironmentVariable($key, $before[$key], "Process") }
    Pop-Location
}
