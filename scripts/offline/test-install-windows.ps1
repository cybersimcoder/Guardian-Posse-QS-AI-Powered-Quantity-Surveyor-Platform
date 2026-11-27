#Requires -Version 5.1
# Runs the actual installer entry points only in disposable, fully mocked copies.
# No package manager, database, service, network or firewall is changed.
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:GP_TEST_POWERSHELL = (Get-Process -Id $PID).Path
try {
    & node --test (Join-Path $ScriptDir "test-windows-installer-flow.mjs")
    exit $LASTEXITCODE
} finally { Remove-Item Env:GP_TEST_POWERSHELL -ErrorAction SilentlyContinue }
