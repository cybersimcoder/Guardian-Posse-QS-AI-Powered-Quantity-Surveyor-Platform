[CmdletBinding()]
param(
  [Parameter(Mandatory=$true, Position=0)]
  [ValidateSet("install","start","stop","restart","status","logs","uninstall")]
  [string]$Command,
  [string]$Root = "$env:ProgramData\SpiderClaw",
   [string]$Executable = "",
  [int]$Port = 8080
)
$ErrorActionPreference = "Stop"
$serviceName = "SpiderClaw"
if (-not [Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -notmatch "AMD64") {
  throw "Unsupported Windows architecture '$env:PROCESSOR_ARCHITECTURE'. SpiderClaw Windows packages support x64 only."
}
if ($Port -lt 1 -or $Port -gt 65535) { throw "Port must be 1..65535." }
$config = Join-Path $Root "config"; $state = Join-Path $Root "state"; $logs = Join-Path $Root "logs"
if (-not $Executable) { $Executable = Join-Path $Root "runtime\index.mjs" }
function Require-Admin { if (-not ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw "Run PowerShell as Administrator." } }
function Build-ServiceHost {
  $source=Join-Path $PSScriptRoot "SpiderClawServiceHost.cs"; $host=Join-Path $Root "SpiderClawServiceHost.exe"
  if(!(Test-Path $source)){throw "Verified SCM host source is absent: $source"}
  $compiler=(Get-Command csc.exe -ErrorAction SilentlyContinue).Source
  if(-not $compiler){$compiler=Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"}
  if(!(Test-Path $compiler)){throw "Offline .NET C# compiler is required to build the SCM host; no compiler was found."}
  & $compiler /nologo /target:exe /out:$host /r:System.ServiceProcess.dll $source
  if($LASTEXITCODE -ne 0 -or !(Test-Path $host)){throw "SCM host compilation failed."}
  return $host
}
function Readiness {
  $api=$false; $ollama=$false; $model=$false; $modelName=$env:SPIDERCLAW_MODEL
  try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "http://127.0.0.1:$Port/health" | Out-Null; $api=$true } catch {}
  try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "http://127.0.0.1:11434/api/version" | Out-Null; $ollama=$true } catch {}
  if ($ollama -and $modelName -and (Get-Command ollama -ErrorAction SilentlyContinue)) { $model=(ollama list | Select-String -SimpleMatch $modelName -Quiet) }
  [pscustomobject]@{service=$serviceName;apiReady=$api;ollamaReady=$ollama;modelReady=$model;ready=($api -and $ollama -and $model);model=$modelName}|ConvertTo-Json -Compress
}
switch ($Command) {
  "install" { Require-Admin; if (!(Test-Path $Executable) -or $Executable -notmatch '\.(mjs|js)$') { throw "Verified Node runtime entry is absent or invalid: $Executable" }; $node=(Get-Command node.exe -ErrorAction SilentlyContinue).Source;if(-not $node){throw "A local Node runtime is required; no node.exe was found."}; New-Item -ItemType Directory -Force $Root,$config,$state,$logs | Out-Null;$host=Build-ServiceHost;$bin="`"$host`" `"$node`" `"$Executable`"";if (Get-Service $serviceName -ErrorAction SilentlyContinue) { sc.exe config $serviceName binPath= $bin | Out-Null } else { New-Service -Name $serviceName -BinaryPathName $bin -DisplayName "SpiderClaw native service" -StartupType Automatic };$hash=(Get-FileHash $host -Algorithm SHA256).Hash.ToLowerInvariant();[pscustomobject]@{installed=$true;serviceHost=$host;serviceHostSha256=$hash;runtimeEntry=$Executable}|ConvertTo-Json -Compress }
  "start" { Require-Admin; Start-Service $serviceName }
  "stop" { Require-Admin; Stop-Service $serviceName -Force -ErrorAction SilentlyContinue } # Force asks SCM to terminate the full service process tree.
  "restart" { Require-Admin; Restart-Service $serviceName -Force }
  "status" { Get-Service $serviceName | Select-Object Name,Status; Readiness }
  "logs" { $log=Join-Path $logs "service.log"; if (Test-Path $log) { Get-Content $log -Tail 200 } else { Write-Output "no service log exists" } }
  "uninstall" { Require-Admin; Stop-Service $serviceName -Force -ErrorAction SilentlyContinue; sc.exe delete $serviceName | Out-Null; Write-Output "service removed; runtime, configuration, state, and logs intentionally retained" }
}