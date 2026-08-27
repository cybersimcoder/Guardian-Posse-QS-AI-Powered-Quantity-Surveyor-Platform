#Requires -Version 5.1
# Blue/green activation boundary for the Windows x86_64 Sovereign Package runtime.
[CmdletBinding()]
param(
    [Parameter(Position = 0, Mandatory = $true)][string]$Action,
    [Parameter(Mandatory = $true)][string]$RunId,
    [Parameter(Mandatory = $true)][string]$ReleaseId,
    [Parameter(Mandatory = $true)][int]$ControlPort,
    [Parameter(Mandatory = $true)][string]$Result,
    [string]$Components = ""
)
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Stop-ProcessTree([int]$ProcessId) {
    if ($ProcessId -gt 0 -and (Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)) {
        & taskkill.exe /PID $ProcessId /T /F 2>$null | Out-Null
    }
}
function Test-PortFree([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try { $async = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        if ($async.AsyncWaitHandle.WaitOne(500)) { $client.EndConnect($async); return $false }
        return $true
    } catch { return $true } finally { $client.Close() }
}
function Write-ActivationResult([string]$State, [string]$Outcome, [string]$Detail, [Nullable[int]]$Port, [Nullable[int]]$Pid) {
    $ports = $null
    if ($Port.HasValue) { $ports = @{ api = $Port.Value; nucleusEncoder = $script:EncoderPort; nucleusDecoder = $script:DecoderPort; web = $script:WebPort } }
    $value = @{ schema = "gp.sovereign-runtime-activation.v1"; state = $State; runId = $RunId; releaseId = $ReleaseId
        rollback = @{ outcome = $Outcome; detail = $Detail }; activePort = if ($Port.HasValue) { $Port.Value } else { $null }
        ports = $ports; supervisorPid = if ($Pid.HasValue) { $Pid.Value } else { $null }
        componentIds = @($Components -split "," | Where-Object { $_ }); recordedAt = [DateTime]::UtcNow.ToString("o") }
    $parent = Split-Path -Parent $Result; if ($parent) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    $tmp = "$Result.$PID.tmp"; $value | ConvertTo-Json -Depth 6 | Set-Content -Path $tmp -Encoding UTF8
    Move-Item -Force $tmp $Result
}
function Test-Identity([int]$Port, [string]$ExpectedRun, [string]$ExpectedRelease) {
    try {
        $body = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri "http://127.0.0.1:$Port/health/runtime-identity").Content | ConvertFrom-Json
        return ($body.ready -eq $true -and $body.runId -eq $ExpectedRun -and $body.releaseId -eq $ExpectedRelease)
    } catch { return $false }
}
function Test-Http([int]$Port, [string]$Path = "/health") {
    try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri "http://127.0.0.1:$Port$Path" | Out-Null; return $true } catch { return $false }
}
function Test-ReadyReceipt([string]$Path) {
    try {
        $receipt = Get-Content -Raw $Path | ConvertFrom-Json
        if ($receipt.state -eq "READY") { return $true }
        $checks = @($receipt.readiness.psobject.Properties | ForEach-Object { $_.Value } | Where-Object { $_.required -eq $true })
        return ($checks.Count -gt 0 -and @($checks | Where-Object { $_.ready -ne $true }).Count -eq 0)
    } catch { return $false }
}

if ($Action -ne "activate") { throw "Usage: sovereign-runtime-supervisor.ps1 activate -RunId ID -ReleaseId ID -ControlPort PORT -Result FILE -Components CSV" }
if ($RunId -notmatch '^[A-Za-z0-9._:-]{1,160}$' -or $ReleaseId -notmatch '^[A-Za-z0-9._:-]{1,160}$') { throw "Invalid run or release identity." }
if ($env:PROCESSOR_ARCHITECTURE -notmatch 'AMD64|x86_64' -or [Environment]::Is64BitOperatingSystem -ne $true) { throw "Only Windows x86_64 is supported; Windows ARM64 is not supported." }
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = if ($env:SOVEREIGN_REPO_ROOT) { $env:SOVEREIGN_REPO_ROOT } else { (Resolve-Path (Join-Path $scriptDir "..\..")).Path }
$entry = Join-Path $root "artifacts\api-server\dist\index.mjs"
if (-not (Test-Path $entry)) { throw "Built API runtime is unavailable: $entry" }
$state = if ($env:SOVEREIGN_RUNTIME_STATE_DIR) { $env:SOVEREIGN_RUNTIME_STATE_DIR } else { Join-Path $root ".guardian-posse\runtime-supervisor" }
New-Item -ItemType Directory -Force -Path $state | Out-Null
$lock = Join-Path $state ".activation.lock"
try { New-Item -ItemType Directory -Path $lock -ErrorAction Stop | Out-Null } catch { Write-ActivationResult "failed" "preserved_previous" "Another supervisor activation owns the host lock." $null $null; throw "Another runtime activation is already in progress." }
try {
    $activeFile = Join-Path $state "active.json"; $previous = $null
    if (Test-Path $activeFile) { try { $previous = Get-Content $activeFile -Raw | ConvertFrom-Json } catch { throw "Active runtime record is malformed." } }
    $aApi = [int]$(if ($env:SOVEREIGN_LANE_A_API_PORT) {$env:SOVEREIGN_LANE_A_API_PORT} else {18080})
    $bApi = [int]$(if ($env:SOVEREIGN_LANE_B_API_PORT) {$env:SOVEREIGN_LANE_B_API_PORT} else {18081})
    $lane = if ($previous -and $previous.activePort -eq $aApi) {"B"} else {"A"}
    $script:ApiPort = if ($lane -eq "A") {$aApi} else {$bApi}
    $encoderSetting = (Get-Item "Env:SOVEREIGN_LANE_${lane}_ENCODER_PORT" -ErrorAction SilentlyContinue).Value
    $decoderSetting = (Get-Item "Env:SOVEREIGN_LANE_${lane}_DECODER_PORT" -ErrorAction SilentlyContinue).Value
    $webSetting = (Get-Item "Env:SOVEREIGN_LANE_${lane}_WEB_PORT" -ErrorAction SilentlyContinue).Value
    $script:EncoderPort = [int]$(if ($encoderSetting) {$encoderSetting} elseif ($lane -eq "A") {17340} else {17342})
    $script:DecoderPort = [int]$(if ($decoderSetting) {$decoderSetting} elseif ($lane -eq "A") {17341} else {17343})
    $script:WebPort = [int]$(if ($webSetting) {$webSetting} elseif ($lane -eq "A") {15173} else {15174})
    foreach ($port in @($script:ApiPort,$script:EncoderPort,$script:DecoderPort,$script:WebPort)) {
        if ($port -eq $ControlPort -or -not (Test-PortFree $port)) { $outcome = if ($previous) {"preserved_previous"} else {"no_previous_runtime"}; Write-ActivationResult "failed" $outcome "Candidate lane $lane refused because port $port is occupied or owned by the control plane." $null $null; throw "Candidate runtime lane port collision: $port" }
    }
    $env:PORT = "$script:ApiPort"; $env:NUCLEUS_ENCODER_PORT = "$script:EncoderPort"; $env:NUCLEUS_DECODER_PORT = "$script:DecoderPort"; $env:GUARDIAN_PORT = "$script:WebPort"
    $candidateReceipt = Join-Path $state "$RunId-installation-readiness.json"
    $env:SOVEREIGN_RUN_ID = $RunId; $env:SOVEREIGN_RELEASE_ID = $ReleaseId; $env:SOVEREIGN_RUNTIME_ENTRYPOINT = $entry; $env:OFFLINE_NO_BROWSER = "1"; $env:GP_INSTALLATION_RECEIPT_PATH = $candidateReceipt
    $candidate = Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoProfile","-ExecutionPolicy","Bypass","-File",(Join-Path $scriptDir "start-windows.ps1"),"-NoOpen") -PassThru -WindowStyle Hidden
    $cancelled = $false
    $candidateReady = $false
    for ($i=0; $i -lt [int]$(if($env:SOVEREIGN_ACTIVATION_ATTEMPTS){$env:SOVEREIGN_ACTIVATION_ATTEMPTS}else{90}); $i++) {
        if ($candidate.HasExited) { break }
        if (Test-Identity $script:ApiPort $RunId $ReleaseId -and (Test-Http $script:EncoderPort) -and (Test-Http $script:DecoderPort) -and (Test-Http $script:WebPort "/") -and (Test-ReadyReceipt $candidateReceipt)) { $candidateReady = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $candidateReady) { Stop-ProcessTree $candidate.Id; $outcome = $(if($previous){"preserved_previous"}else{"no_previous_runtime"}); Write-ActivationResult "failed" $outcome "Candidate did not prove the requested run and release identity." $null $null; throw "Candidate identity-bound readiness failed." }
    $record = @{schema="gp.sovereign-runtime-active.v1";runId=$RunId;releaseId=$ReleaseId;lane=$lane;activePort=$script:ApiPort;ports=@{api=$script:ApiPort;nucleusEncoder=$script:EncoderPort;nucleusDecoder=$script:DecoderPort;web=$script:WebPort};supervisorPid=$candidate.Id;componentIds=@($Components -split ","|? {$_});activatedAt=[DateTime]::UtcNow.ToString("o")}
    $tmp="$activeFile.$RunId.tmp"; $record|ConvertTo-Json -Depth 5|Set-Content $tmp -Encoding UTF8; Move-Item -Force $tmp $activeFile
    $stableApi=[int]$(if($env:SOVEREIGN_STABLE_API_PORT){$env:SOVEREIGN_STABLE_API_PORT}else{18100})
    $stableEncoder=[int]$(if($env:SOVEREIGN_STABLE_ENCODER_PORT){$env:SOVEREIGN_STABLE_ENCODER_PORT}else{17400})
    $stableDecoder=[int]$(if($env:SOVEREIGN_STABLE_DECODER_PORT){$env:SOVEREIGN_STABLE_DECODER_PORT}else{17401})
    $stableWeb=[int]$(if($env:SOVEREIGN_STABLE_WEB_PORT){$env:SOVEREIGN_STABLE_WEB_PORT}else{15200})
    $proxyPidFile=Join-Path $state "proxy.pid"; $proxyAlive=$false; if(Test-Path $proxyPidFile){$p=[int](Get-Content $proxyPidFile -Raw);$proxyAlive=[bool](Get-Process -Id $p -ErrorAction SilentlyContinue)}
    if(-not $proxyAlive){
        foreach($stablePort in @($stableApi,$stableEncoder,$stableDecoder,$stableWeb)) {
            if($stablePort -eq $ControlPort -or -not(Test-PortFree $stablePort)){
                Stop-ProcessTree $candidate.Id
                if($previous){$previous|ConvertTo-Json -Depth 8|Set-Content $activeFile}else{Remove-Item $activeFile -Force}
                $outcome = $(if($previous){"preserved_previous"}else{"no_previous_runtime"})
                $script:EncoderPort=$stableEncoder;$script:DecoderPort=$stableDecoder;$script:WebPort=$stableWeb
                Write-ActivationResult "failed" $outcome "Stable runtime port $stablePort is occupied or owned by the control plane." $null $null
                throw "Stable runtime port collision: $stablePort"
            }
        }
        $env:SOVEREIGN_RUNTIME_STATE_DIR=$state; $env:SOVEREIGN_STABLE_API_PORT="$stableApi"; $env:SOVEREIGN_STABLE_ENCODER_PORT="$stableEncoder"; $env:SOVEREIGN_STABLE_DECODER_PORT="$stableDecoder"; $env:SOVEREIGN_STABLE_WEB_PORT="$stableWeb"
        Start-Process node -ArgumentList (Join-Path $scriptDir "sovereign-runtime-proxy.mjs") -WindowStyle Hidden | Out-Null
    }
    $stable=$false; for($i=0;$i -lt 10;$i++){if(Test-Identity $stableApi $RunId $ReleaseId){$stable=$true;break};Start-Sleep 1}
    if(-not $stable){Stop-ProcessTree $candidate.Id;if($previous){$previous|ConvertTo-Json -Depth 8|Set-Content $activeFile}else{Remove-Item $activeFile -Force};$outcome=$(if($previous){"preserved_previous"}else{"no_previous_runtime"});Write-ActivationResult "failed" $outcome "Stable traffic boundary did not prove the candidate." $null $null;throw "Stable cutover failed."}
    if($previous -and $previous.supervisorPid){Stop-ProcessTree ([int]$previous.supervisorPid)}
    $script:EncoderPort=$stableEncoder;$script:DecoderPort=$stableDecoder;$script:WebPort=$stableWeb
    Write-ActivationResult "ready" $(if($previous){"previous_runtime_retired_after_cutover"}else{"no_previous_runtime"}) "Candidate proved its identity through the stable traffic boundary." $stableApi $candidate.Id
    Write-Output "SOVEREIGN_RUNTIME_READY:$RunId`:$ReleaseId`:$script:ApiPort"
} finally { Remove-Item $lock -Force -ErrorAction SilentlyContinue }