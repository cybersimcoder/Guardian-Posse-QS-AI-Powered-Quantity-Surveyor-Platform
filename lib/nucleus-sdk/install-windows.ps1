# Windows production installer. Run in a normal elevated PowerShell session.
# The Scheduled Task intentionally runs as the installing user: CurrentUser DPAPI
# cannot be read by LocalSystem or another account.
[CmdletBinding()] param(
  [string]$InstallDir = "$env:ProgramFiles\NucleusField",
  [string]$StateDir = "$env:LOCALAPPDATA\NucleusField",
  [Parameter(Mandatory=$true)][string]$ApiUrl,
  [string]$NodeId = $env:COMPUTERNAME,
  [ValidateSet("encoder", "decoder")][string]$Mode = "encoder"
)
$ErrorActionPreference = "Stop"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 20 or later is required." }
$source = Split-Path -Parent $PSCommandPath
New-Item -ItemType Directory -Force -Path $InstallDir, $StateDir | Out-Null
robocopy $source $InstallDir /MIR /XD node_modules dist state /XF .env | Out-Null
if ($LASTEXITCODE -gt 7) { throw "Unable to copy Nucleus Field files." }
Push-Location $InstallDir
try {
  if (Test-Path (Join-Path $InstallDir "dist\bin\nucleus-field.js")) {
    npm install --omit=dev
  } else {
    npm install
    npm run build
    npm prune --omit=dev
  }
} finally { Pop-Location }
$envFile = Join-Path $StateDir "nucleus-field.env"
$newEnv = -not (Test-Path $envFile)
if ($newEnv) { Copy-Item (Join-Path $InstallDir ".env.example") $envFile }
function Set-EnvValue([string]$Name, [string]$Value) {
  $lines = @(Get-Content $envFile -ErrorAction SilentlyContinue)
  $found = $false
  $lines = foreach ($line in $lines) { if ($line -match "^$([regex]::Escape($Name))=") { $found=$true; "$Name=$Value" } else { $line } }
  if (-not $found) { $lines += "$Name=$Value" }
  [IO.File]::WriteAllLines($envFile, [string[]]$lines)
}
if ($newEnv) {
  Set-EnvValue NUCLEUS_API_URL $ApiUrl
  Set-EnvValue NUCLEUS_NODE_ID $NodeId
  Set-EnvValue NUCLEUS_NODE_LABEL "Nucleus Field Node"
  Set-EnvValue NUCLEUS_MODE $Mode
  Set-EnvValue NUCLEUS_CREDENTIAL_BACKEND "dpapi"
  Set-EnvValue NUCLEUS_ALLOW_FILE_KEY_FALLBACK "false"
  Set-EnvValue NUCLEUS_ED25519_PRIVATE_KEY_FILE (Join-Path $StateDir "nucleus-private-key.blob")
  Set-EnvValue NUCLEUS_CREDENTIAL_STATE_FILE (Join-Path $StateDir "nucleus-credential-state.json")
  Set-EnvValue NUCLEUS_ENROLLMENT_REQUEST_FILE (Join-Path $StateDir "nucleus-enrollment-request.json")
  Set-EnvValue NUCLEUS_OFFLINE_QUEUE_FILE (Join-Path $StateDir "nucleus-offline-queue.enc")
  Set-EnvValue NUCLEUS_OFFLINE_QUEUE_KEY_FILE (Join-Path $StateDir "nucleus-offline-queue.key")
}
$enrollmentFile = ((Get-Content $envFile | Where-Object { $_ -match '^NUCLEUS_ENROLLMENT_REQUEST_FILE=' } | Select-Object -Last 1) -replace '^NUCLEUS_ENROLLMENT_REQUEST_FILE=', '')
if (-not (Test-Path $enrollmentFile)) {
  Push-Location $InstallDir; try { node --env-file=$envFile dist/bin/nucleus-field.js init-credential | Out-Null } finally { Pop-Location }
}
$enrollment = Get-Content $enrollmentFile -Raw | ConvertFrom-Json
if ([string]::IsNullOrWhiteSpace($enrollment.credentialId)) { throw "Enrollment JSON has no credentialId." }
Set-EnvValue NUCLEUS_CREDENTIAL_ID $enrollment.credentialId
$me = [Security.Principal.WindowsIdentity]::GetCurrent().Name
icacls $StateDir /inheritance:r /grant:r "$me:(OI)(CI)F" | Out-Null
icacls $envFile /inheritance:r /grant:r "$me:F" | Out-Null
$task = New-ScheduledTaskAction -Execute (Get-Command node).Source -Argument "--env-file=`"$envFile`" `"$InstallDir\dist\bin\nucleus-field.js`""
Register-ScheduledTask -TaskName "Nucleus Field" -Action $task -Trigger (New-ScheduledTaskTrigger -AtLogOn) -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName "Nucleus Field"
Write-Host "Installed. Enrollment request is retained for administrator-only Hub enrollment."