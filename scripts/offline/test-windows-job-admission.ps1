# Native, disposable helper checks only. Does not start installed services.
#Requires -Version 5.1
param([Parameter(Mandatory=$true)][string]$FixtureDirectory)
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "lifecycle\windows-job-admission.ps1")
function Assert-True([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw $Message }
}
function Assert-Refused([scriptblock]$Action, [string]$Code) {
    try { & $Action | Out-Null } catch {
        if ($_.Exception.Message -like "*$Code*") { return }
        throw
    }
    throw "Expected refusal: $Code"
}
$env:GP_WINDOWS_MANAGED_SESSION = "0"
Assert-True (Test-ManagedJobAdmission) "Legacy launcher behavior changed"
$env:GP_WINDOWS_MANAGED_SESSION = "1"
$env:GP_WINDOWS_CONTROL_TOKEN = ""
Assert-Refused { Test-ManagedJobAdmission } "MANAGED_SESSION_BINDING_MISSING"
$env:GP_WINDOWS_CONTROL_TOKEN = ("a" * 64)
$env:GP_WINDOWS_STOP_FILE = Join-Path $FixtureDirectory "stop-request"
Assert-True (Test-ManagedJobAdmission) "Fresh synthetic session refused"
[IO.File]::WriteAllText($env:GP_WINDOWS_STOP_FILE, $env:GP_WINDOWS_CONTROL_TOKEN)
Assert-True (-not (Test-ManagedJobAdmission)) "Authenticated stop was ignored"
[IO.File]::WriteAllText($env:GP_WINDOWS_STOP_FILE, ("b" * 64))
Assert-Refused { Test-ManagedJobAdmission } "STOP_MARKER_BINDING_CHANGED"
Assert-True ([IO.File]::ReadAllText($env:GP_WINDOWS_STOP_FILE) -ceq ("b" * 64)) "Foreign marker changed"
$env:GP_WINDOWS_STOP_FILE = $FixtureDirectory
Assert-Refused { Test-ManagedJobAdmission } "UNSAFE_STOP_MARKER"
Write-Output "WINDOWS_JOB_ADMISSION_CHECKS_PASSED"
