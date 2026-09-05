#Requires -Version 5.1
<# Windows x86_64, offline-only Sovereign Package executor.  The API manifest
remains the package definition. Windows ARM64 remains outside this contract. #>
[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][string]$Mode,
 [Alias("Module")][string[]]$Component=@(),
 [string[]]$RegulationPack=@(), [Alias("SecretRef")][string[]]$SecretReference=@(), [Alias("SecretRefFile")][string]$SecretReferenceFile="",
 [ValidateSet("context","lora")][string]$TrainingMode="context",
 [string]$LoraData="", [string]$ApprovedCorpusMetadata="", [string]$EvaluationMetadata="",
 [switch]$PlanOnly, [switch]$SkipStart, [switch]$NonInteractive,
 [ValidateSet("none","discovery","configure")][string]$NetworkingMode="none",
 [string]$NetworkTarget="", [switch]$OperatorApproval, [switch]$RollbackAcknowledgment,
 [string]$SpiderClawExecutable="", [string]$SpiderClawServiceRoot=""
)
Set-StrictMode -Version Latest
$ErrorActionPreference="Stop"
function Fail([string]$Message) { throw $Message }
function Write-JsonAtomic($Object,[string]$Path) { $dir=Split-Path $Path -Parent;New-Item -ItemType Directory -Force $dir|Out-Null;$tmp="$Path.$PID.tmp";$Object|ConvertTo-Json -Depth 12|Set-Content $tmp -Encoding UTF8;Move-Item -Force $tmp $Path }
if($Mode -ne "offline"){Fail "Only -Mode offline is supported; this orchestrator never enables network installation."}
if($env:PROCESSOR_ARCHITECTURE -notmatch 'AMD64|x86_64' -or -not [Environment]::Is64BitOperatingSystem){Fail "Only Windows x86_64 is supported; Windows ARM64 is not supported."}
if($TrainingMode -eq "lora" -and (-not $LoraData -or -not $ApprovedCorpusMetadata -or -not $EvaluationMetadata)){Fail "LoRA requires -LoraData, -ApprovedCorpusMetadata, and -EvaluationMetadata."}
if($NetworkingMode -eq "configure"){
 if($NetworkTarget -notmatch '^[A-Za-z0-9][A-Za-z0-9._:-]{0,252}$'){Fail "-NetworkTarget must name one target when configuring networking."}
 if(-not $OperatorApproval){Fail "-NetworkingMode configure requires -OperatorApproval."}
 if(-not $RollbackAcknowledgment){Fail "-NetworkingMode configure requires -RollbackAcknowledgment."}
}
$scriptDir=Split-Path -Parent $MyInvocation.MyCommand.Path
$root=if($env:SOVEREIGN_REPO_ROOT){$env:SOVEREIGN_REPO_ROOT}else{(Resolve-Path (Join-Path $scriptDir "..\..")).Path}
$manifest=Join-Path $root "artifacts\api-server\src\data\sovereign-package-manifest.json"
if(-not(Test-Path $manifest)){Fail "Package manifest is missing: $manifest"}; if(-not(Get-Command node -ErrorAction SilentlyContinue)){Fail "Node.js is required to read the package manifest."}
$requested = @($Component | ForEach-Object { $_ -split "," } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$SecretReference = @($SecretReference | ForEach-Object { $_ -split "," } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$planScript = @'
const fs=require("fs");const [f,selected,packs]=process.argv.slice(1),m=JSON.parse(fs.readFileSync(f));
const a=x=>Array.isArray(x)?x:[], id=x=>typeof x==="string"?x:(x.id||x.name);
const cs=a(m.components), by=new Map(cs.map(x=>[id(x),x])), wants=selected?selected.split(",").filter(Boolean):[];
for(const x of wants)if(!by.has(x))throw Error("component not declared: "+x);
const have=new Set(), visit=new Set(); function add(x){if(have.has(x))return;if(visit.has(x))throw Error("component dependency cycle at: "+x);let c=by.get(x);if(!c)throw Error("component dependency not declared: "+x);visit.add(x);a(c.dependencies).forEach(add);visit.delete(x);have.add(x)}
(wants.length?wants:cs.filter(x=>!x.optional).map(id)).forEach(add);
const p=a(m.platforms).find(x=>["windows","win32"].includes(String(id(x)).toLowerCase()));if(!p)throw Error("unsupported OS: Windows");
const ar=a(p.architectures).find(x=>["x86_64","amd64"].includes(String(id(x)).toLowerCase()));if(!ar)throw Error("unsupported architecture: x86_64");
const matrix=m.supportMatrix&&m.supportMatrix[`${id(p)}/${id(ar)}`];if(!matrix)throw Error("supportMatrix entry is required for windows/x86_64");
const shared=new Set(a(matrix.sharedRuntimeComponentIds)),native=new Set(a(matrix.nativeServiceComponentIds)),unsupported=new Set(a(matrix.unsupportedComponentIds)),separate=new Set(a(matrix.separateDesktopComponentIds));
for(const componentId of have){const c=by.get(componentId),platforms=a(c.platforms).map(x=>String(id(x)).toLowerCase()),architectures=a(c.architectures||c.architecture).map(x=>String(id(x)).toLowerCase());
 if(unsupported.has(componentId)||(!separate.has(componentId)&&!shared.has(componentId)&&!native.has(componentId)))throw Error("component unsupported by supportMatrix windows/x86_64: "+componentId);
 if(platforms.length&&!platforms.some(x=>x==="windows"||x==="win32")&&!shared.has(componentId)&&!separate.has(componentId))throw Error("component unsupported on platform: "+componentId);
 if(architectures.length&&!architectures.some(x=>x==="x86_64"||x==="amd64"))throw Error("component unsupported on architecture: "+componentId);}
process.stdout.write(JSON.stringify({manifestVersion:m.manifestVersion,packageId:m.packageId||m.id||"sovereign-package",version:m.version||m.releaseVersion||"unknown",includedComponentIds:[...have].sort(),regulationPacks:(packs||"").split(",").filter(Boolean).sort(),requiredSecretRefs:[...new Set([...have].flatMap(x=>a(by.get(x).secretReferences).map(y=>typeof y==="string"?y:(y.name||y.id))).filter(Boolean))].sort()}));
'@
$plan = & node -e $planScript $manifest ($requested -join ",") ($RegulationPack -join ",")
if($LASTEXITCODE -ne 0){Fail "Manifest validation failed."}; $plan=$plan|ConvertFrom-Json
$manifestDefinition=Get-Content $manifest -Raw|ConvertFrom-Json
foreach($entry in @($SecretReference)){if($entry -notmatch '^[^=]+=(.+)$' -or $Matches[1] -notmatch '(:\/\/|\$\{|_REF)'){Fail "Secret input must be a vault/KMS/environment reference, not a value."}}
if($SecretReferenceFile){if(-not(Test-Path $SecretReferenceFile)){Fail "Secret reference file is missing."};$SecretReference+=Get-Content $SecretReferenceFile|?{$_}}
$provided=@{};foreach($entry in $SecretReference){$provided[$entry.Split("=",2)[0]]=$true};foreach($required in $plan.requiredSecretRefs){if(-not $provided.ContainsKey($required)){Fail "Required operator secret reference is missing: $required"}}
Write-Output "Sovereign Package plan: $($plan.packageId) $($plan.version)";Write-Output "Mode: offline; platform: windows/x86_64; training: $TrainingMode";Write-Output "Networking mode: $NetworkingMode$(if($NetworkTarget){"; target: $NetworkTarget"})";Write-Output "Included components: $($plan.includedComponentIds|ConvertTo-Json -Compress)"
if($PlanOnly){return}
if(-not $SpiderClawExecutable -and $env:SOVEREIGN_SPIDERCLAW_EXECUTABLE){$SpiderClawExecutable=$env:SOVEREIGN_SPIDERCLAW_EXECUTABLE}
if(-not ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){Fail "Package execution requires Administrator privileges (plan-only is unprivileged)."}
$packageMutex=New-Object -TypeName Threading.Mutex -ArgumentList $false,"Global\GuardianPosse.SovereignPackage"
if(-not $packageMutex.WaitOne(0)){Fail "Another Sovereign Package execution is already running."}
$config=if($env:SOVEREIGN_CONFIG_DIR){$env:SOVEREIGN_CONFIG_DIR}else{Join-Path $root ".guardian-posse"};$receipt=if($env:SOVEREIGN_RECEIPT_PATH){$env:SOVEREIGN_RECEIPT_PATH}else{Join-Path $config "sovereign-installation-receipt.json"};New-Item -ItemType Directory -Force $config|Out-Null
# The detached shared record is hashed first; only then are every selected
# delivery artifact hashed. This is intentionally outside a manifest bundle.
$evidenceFile=Join-Path $config ".sovereign-integrity-$PID.json"
$integrityScript = @'
const fs=require("fs"),path=require("path"),crypto=require("crypto");const [mf,pf,root,out]=process.argv.slice(1),m=JSON.parse(fs.readFileSync(mf)),p=JSON.parse(pf),sha=f=>crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
let shared=null;if(m.sharedRuntimeDeliveryIntegrityPath){const f=path.resolve(root,m.sharedRuntimeDeliveryIntegrityPath);if(!fs.existsSync(f)||sha(f)!==String(m.sharedRuntimeDeliveryIntegritySha256||"").toLowerCase())throw Error("Shared runtime integrity record does not match the manifest trust root");shared=JSON.parse(fs.readFileSync(f))}
 let ok=true,rows=[];for(const c of m.components||[])if(p.includedComponentIds.includes(c.id)){let d=(shared&&Array.isArray(shared.componentIds)&&shared.componentIds.includes(c.id))?shared:c.deliveryIntegrity;for(const a of (d&&d.artifacts)||[]){if(a.platform&&a.platform!=="windows")continue;let file=path.resolve(root,a.path||""),actual=null,status="failed";if(typeof a.sha256==="string"&&/^[a-f0-9]{64}$/i.test(a.sha256)&&file.startsWith(path.resolve(root)+path.sep)&&fs.existsSync(file)){actual=sha(file);status=actual===a.sha256.toLowerCase()?"passed":"failed"}if(status!=="passed")ok=false;rows.push({componentId:c.id,kind:a.kind||null,path:a.path||null,expectedSha256:a.sha256||null,actualSha256:actual,status})}if(!d||!Array.isArray(d.artifacts)||!d.artifacts.length){ok=false;rows.push({componentId:c.id,status:"failed",detail:"missing deliveryIntegrity.artifacts declaration"})}}
fs.writeFileSync(out,JSON.stringify(rows));process.exit(ok?0:1);
'@
& node -e $integrityScript $manifest ($plan|ConvertTo-Json -Compress) $root $evidenceFile
$integrityOk=$LASTEXITCODE -eq 0;$evidence=Get-Content $evidenceFile -Raw|ConvertFrom-Json
$manifestHash = (Get-FileHash $manifest -Algorithm SHA256).Hash.ToLowerInvariant()
if(-not $integrityOk){Write-JsonAtomic @{schema="sovereign-installation-receipt-v1";state="NOT_READY";reason="Declared component delivered-artifact integrity verification failed; no stages were run.";networking=@{mode=$NetworkingMode;target=$(if($NetworkTarget){$NetworkTarget}else{$null});operatorApproval=[bool]$OperatorApproval;rollbackAcknowledgment=[bool]$RollbackAcknowledgment;deviceChangesApplied=$false};networkDeviceChanges=$false;integrity=@{manifestSha256="sha256:"+$manifestHash;artifacts=$evidence;verified=$false}} $receipt;Remove-Item $evidenceFile -Force;Fail "Component delivered-artifact integrity verification failed; no installer was run. See $receipt."}
$template=Join-Path $config "sovereign-package.env.template";("# Non-secret references only`r`n"+(($plan.requiredSecretRefs|%{"$($_)_REF="}) -join "`r`n")+"`r`n")|Set-Content $template -Encoding UTF8
$run=if($env:SOVEREIGN_RUN_ID){$env:SOVEREIGN_RUN_ID}else{"spr_"+[Guid]::NewGuid().ToString("N")};$release=if($env:SOVEREIGN_RELEASE_ID){$env:SOVEREIGN_RELEASE_ID}else{"spr_"+$manifestHash.Substring(0,32)}
$mezaReport=$null
$mezaReady=$true
if($plan.includedComponentIds -contains "gp-meza-critical-demo"){
  $mezaReportPath=Join-Path $config ".gp-meza-critical-demo-$PID.json"
  $mezaModule=Join-Path $root "lib\gp-meza-critical-demo\index.mjs"
  if(-not(Test-Path $mezaModule)){Fail "GP-MEZA critical demonstration runtime is missing: $mezaModule"}
  & node $mezaModule --output $mezaReportPath | Out-Null
  if($LASTEXITCODE -ne 0 -or -not(Test-Path $mezaReportPath)){Fail "GP-MEZA critical demonstration did not produce a valid report."}
  $mezaVerifyScript=@'
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const [reportFile,moduleFile]=process.argv.slice(1);
const {verifyReport}=await import(pathToFileURL(path.resolve(moduleFile)).href);
const report=JSON.parse(fs.readFileSync(reportFile,"utf8"));
const decisions=new Map([["GP-MEZA-01","EXECUTABLE"],["GP-MEZA-02","ACCEPTED"],["GP-MEZA-03","AGREED"],["GP-MEZA-04","COMPOSED"]]);
const valid=report.passed===true && verifyReport(report) &&
  report.targetReadinessEstablished===false && report.independentCertification===false &&
  report.receipts.every(item=>decisions.get(item.candidateId)===item.decision);
process.exit(valid?0:1);
'@
  & node --input-type=module -e $mezaVerifyScript $mezaReportPath $mezaModule | Out-Null
  $mezaReady=$LASTEXITCODE -eq 0
  if($mezaReady){$mezaReport=Get-Content $mezaReportPath -Raw|ConvertFrom-Json}
  $mezaDetail=if($mezaReady){"Exact GP-MEZA-01 through GP-MEZA-04 report and receipt hashes verified."}else{"GP-MEZA report or receipt integrity verification failed; readiness remains NOT_READY."}
}
$stagedComponents=@("kojie-tools-calculator-library","mint-home-networking-appliance","mint-industrial-network-gateway","gp-rtos-posix-proof-runtime")
$runtimeComponents=@($plan.includedComponentIds|Where-Object{$_ -ne "lsoa" -and $_ -ne "spiderclaw" -and $_ -ne "gp-meza-critical-demo" -and $_ -notin $stagedComponents})
$stages=@();$readinessProbes=@();$desktopReady=$true
foreach($componentId in $stagedComponents){
  if($plan.includedComponentIds -contains $componentId){
    $stages+=@{id=$componentId;status="pending";detail="Verified archive staged only; no host activation or live readiness is claimed."}
  }
}
if($plan.includedComponentIds -contains "gp-meza-critical-demo"){
  $stages+=@{id="gp-meza-critical-demo";status=$(if($mezaReady){"passed"}else{"failed"});detail=$mezaDetail}
  $readinessProbes+=@{componentId="gp-meza-critical-demo";type="command";ready=$mezaReady;live=$true;detail=$mezaDetail}
}
if($plan.includedComponentIds -contains "lsoa"){
  try{& (Join-Path $scriptDir "install-lsoa-windows.ps1");$stages+=@{id="lsoa";status="passed";detail="Verified Windows x86_64 desktop archive installed with Start Menu and desktop launchers."};$readinessProbes+=@{componentId="lsoa";type="command";ready=$true;live=$false;detail="Install verification passed, but no live GUI/session readiness probe exists; this component cannot establish READY."}}
  catch{$desktopReady=$false;$stages+=@{id="lsoa";status="failed";detail=$_.Exception.Message};$readinessProbes+=@{componentId="lsoa";type="command";ready=$false;live=$false;detail=$_.Exception.Message}}
}
$networkDeviceChanges=$false
switch($NetworkingMode){
 "none" {$stages+=@{id="networking";status="passed";detail="No network discovery or configuration requested."}}
 "discovery" {
   try { Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop|Out-Null;$stages+=@{id="networking";status="passed";detail="Read-only local network discovery completed; no device configuration was applied."} }
   catch {$stages+=@{id="networking";status="failed";detail="Read-only local network discovery did not complete; no device configuration was applied."}}
 }
 "configure" {$stages+=@{id="networking";status="failed";detail="Configuration for named target $NetworkTarget was approved and rollback acknowledged, but this native-service package has no network-device configurator; no changes were applied."}}
}
if($plan.includedComponentIds -contains "spiderclaw"){
 $spiderLiveReady=$false;$spiderLiveDetail="Native service was not started or did not report live readiness."
 $controller=Join-Path $root "scripts\spiderclaw-service\windows\SpiderClawService.ps1"
 if(-not(Test-Path $controller)){$stages+=@{id="spiderclaw";status="failed";detail="Verified native service controller is unavailable."}}
 elseif(-not $SpiderClawExecutable -or -not(Test-Path $SpiderClawExecutable)){$stages+=@{id="spiderclaw";status="failed";detail="SpiderClawExecutable must name an executable native SpiderClaw runtime."}}
 else {
   $serviceArgs=@("install","-Executable",$SpiderClawExecutable,"-Port",([int]$(if($env:SPIDERCLAW_PORT){$env:SPIDERCLAW_PORT}else{8080})))
   if($SpiderClawServiceRoot){$serviceArgs+=@("-Root",$SpiderClawServiceRoot)}
   & $controller @serviceArgs
   if($SkipStart){$stages+=@{id="spiderclaw";status="pending";detail="Native service installed; start and live readiness probes skipped by operator."}}
   else {
     $serviceArgs[0]="start";& $controller @serviceArgs
     $serviceArgs[0]="status";$live=& $controller @serviceArgs 2>$null
     $liveJson=@($live|Where-Object{$_ -match '"ready"'}|Select-Object -Last 1)
      if($liveJson -and (($liveJson|ConvertFrom-Json).ready -eq $true)){$spiderLiveReady=$true;$spiderLiveDetail="Native service status reported live API/Ollama/model readiness.";$stages+=@{id="spiderclaw";status="passed";detail="Native service installed, started, and passed live API/Ollama/model probes."}}
     else{$stages+=@{id="spiderclaw";status="passed";detail="Native service installed but did not pass live API/Ollama/model probes; readiness remains NOT_READY."}}
   }
 }
  $readinessProbes+=@{componentId="spiderclaw";type="native-service-status";ready=$spiderLiveReady;live=$true;detail=$spiderLiveDetail}
}
$controlPort=[int]$(if($env:PORT){$env:PORT}else{8080})
$result=Join-Path $config ".sovereign-activation-$PID.json"
$activation=@{state=$(if($runtimeComponents.Count -eq 0){"not_applicable"}else{"pending"});runId=$run;releaseId=$release;rollback=@{outcome=$(if($runtimeComponents.Count -eq 0){"not_applicable"}else{"not_attempted"});detail=$(if($runtimeComponents.Count -eq 0){"Selected components do not use the shared runtime."}else{"Activation skipped by operator."})}}
if(-not $SkipStart -and $runtimeComponents.Count -gt 0){& (Join-Path $scriptDir "sovereign-runtime-supervisor.ps1") activate -RunId $run -ReleaseId $release -ControlPort $controlPort -Result $result -Components ($runtimeComponents -join ",");if(Test-Path $result){$activation=Get-Content $result -Raw|ConvertFrom-Json}}
Write-JsonAtomic $activation $result
$runtimeReady=($activation.state -eq "ready" -or $activation.state -eq "not_applicable")
$stages+=@($runtimeComponents|ForEach-Object{@{id=$_;status=$(if($runtimeReady){"passed"}else{"failed"});detail=$(if($runtimeReady){"Declared artifacts verified and component activated through the identity-bound shared runtime."}else{"Runtime activation did not reach READY."})}})
$stages+=@{id="runtime-start";status=$(if($runtimeReady){"passed"}else{"failed"});detail=$(if($activation.state -eq "not_applicable"){"Shared runtime activation is not applicable to the selected desktop-only scope."}elseif($runtimeReady){"Candidate proved the requested run/release identity through stable ingress."}else{"Candidate activation failed or was skipped."})}
$readinessProbes+=@{componentId="runtime-activation";type="supervisor-identity";ready=$runtimeReady;live=$true;runId=$activation.runId;releaseId=$activation.releaseId;detail=$(if($activation.state -eq "not_applicable"){"Supervisor activation is not applicable to the selected desktop-only scope."}elseif($runtimeReady){"Supervisor proved exact run/release identity and a READY candidate receipt before cutover."}else{"Supervisor activation state: "+$activation.state})}
$componentProbeFile=Join-Path $config ".sovereign-component-probes-$PID.json"
$componentProbeScript=@'
const fs=require("fs"),http=require("http"),https=require("https");
const [manifestFile,activationFile,componentCsv,out]=process.argv.slice(1);
const manifest=JSON.parse(fs.readFileSync(manifestFile)),activation=JSON.parse(fs.readFileSync(activationFile));
const components=new Set(componentCsv.split(",").filter(Boolean)),localHosts=new Set(["localhost","127.0.0.1","::1"]);
const apiPort=Number(activation.activePort),ports=activation.ports||{};
const nucleusEncoder=Number(ports.nucleusEncoder||17400),nucleusDecoder=Number(ports.nucleusDecoder||17401);
const requestStatus=(url,headers)=>new Promise((resolve,reject)=>{
  const client=url.protocol==="https:"?https:http,request=client.request(url,{method:"GET",headers,timeout:3000},response=>{response.resume();resolve(response.statusCode)});
  request.on("timeout",()=>request.destroy(new Error("timeout")));request.on("error",reject);request.end();
});
(async()=>{
  const rows=[];
  for(const component of manifest.components||[])if(components.has(component.id)){
    const probes=(component.readinessProbes||[]).filter(probe=>(!probe.platform||probe.platform==="windows")&&(!probe.architecture||probe.architecture==="x86_64"));
    let ready=activation.state==="ready"&&Number.isInteger(apiPort)&&apiPort>0&&apiPort<65536&&probes.length>0;
    for(const probe of probes){
      let target=null;
      try{
        if(typeof probe.path==="string"&&/^\/[^/]/.test(probe.path))target=new URL(`http://localhost:${apiPort}${probe.path}`);
        else if(typeof probe.url==="string"){
          const url=new URL(probe.url);
          if(localHosts.has(url.hostname)&&url.port==="7340")url.port=String(nucleusEncoder);
          if(localHosts.has(url.hostname)&&url.port==="7341")url.port=String(nucleusDecoder);
          if(localHosts.has(url.hostname)&&!url.username&&!url.password&&["http:","https:"].includes(url.protocol))target=url;
        }
        const expected=Number(probe.expectedStatus);
        if(!target||!Number.isInteger(expected)||expected<100||expected>599)ready=false;
        else {
          const headers={};if(probe.authRequired===true&&process.env.SOVEREIGN_PROBE_AUTH_TOKEN)headers.Authorization=`Bearer ${process.env.SOVEREIGN_PROBE_AUTH_TOKEN}`;
          if(probe.authRequired===true&&!headers.Authorization)ready=false;
          else if(await requestStatus(target,headers)!==expected)ready=false;
        }
      }catch{ready=false}
    }
    rows.push({componentId:component.id,type:"component-local-readiness",ready,live:true,detail:ready?"All declared local HTTP readiness checks passed on supervisor-activated ports.":"One or more declared local HTTP readiness checks failed on supervisor-activated ports."});
  }
  fs.writeFileSync(out,JSON.stringify(rows));
})().catch(error=>{console.error(error);process.exit(1)});
'@
& node -e $componentProbeScript $manifest $result ($runtimeComponents -join ",") $componentProbeFile
if($LASTEXITCODE -ne 0 -or -not(Test-Path $componentProbeFile)){Fail "Component readiness probe evaluation failed."}
$componentProbeResults=@(Get-Content $componentProbeFile -Raw|ConvertFrom-Json)
$readinessProbes+=@($componentProbeResults)
foreach($componentProbe in $componentProbeResults) {
  if(-not $componentProbe.ready){(@($stages|Where-Object{$_.id -eq $componentProbe.componentId})|ForEach-Object{$_.status="failed";$_.detail+=" Component-specific live readiness did not pass."})}
}
Remove-Item $componentProbeFile -Force -ErrorAction SilentlyContinue
$stageReady=(@($stages|Where-Object{$_.status -ne "passed"}).Count -eq 0)
$included=@($plan.includedComponentIds|Select-Object -Unique)
$componentsWithoutLiveProbe=@()
foreach($includedComponentId in $included) {
  if(@($readinessProbes|Where-Object{$_.componentId -eq $includedComponentId -and $_.ready -eq $true -and $_.live -eq $true}).Count -eq 0) {
    $componentsWithoutLiveProbe+=$includedComponentId
  }
}
$componentLiveReady=$included.Count -gt 0 -and $componentsWithoutLiveProbe.Count -eq 0
$ready=$desktopReady -and $runtimeReady -and $stageReady -and $mezaReady -and $componentLiveReady
Write-JsonAtomic @{schema="sovereign-installation-receipt-v1";manifestVersion=$plan.manifestVersion;packageId=$plan.packageId;version=$plan.version;mode="offline";runId=$run;runtimeReleaseId=$release;includedComponentIds=$plan.includedComponentIds;gpMezaCriticalDemonstration=$mezaReport;networking=@{mode=$NetworkingMode;target=$(if($NetworkTarget){$NetworkTarget}else{$null});operatorApproval=[bool]$OperatorApproval;rollbackAcknowledgment=[bool]$RollbackAcknowledgment;deviceChangesApplied=$networkDeviceChanges};networkDeviceChanges=$networkDeviceChanges;secretValuesStored=$false;activation=$activation;stages=$stages;readinessProbes=$readinessProbes;integrity=@{manifestSha256="sha256:"+$manifestHash;artifacts=$evidence;verified=$true};signed=$false;signatureReason="No real package receipt signature was provided.";state=$(if($ready){"READY"}else{"NOT_READY"});reason=$(if($ready){"All selected Windows stages, applicable readiness probes, and GP-MEZA evidence checks passed."}else{"One or more selected Windows stages, readiness probes, or GP-MEZA evidence checks failed."})} $receipt
Remove-Item $evidenceFile -Force -ErrorAction SilentlyContinue;Write-Output "Installation receipt: $receipt"