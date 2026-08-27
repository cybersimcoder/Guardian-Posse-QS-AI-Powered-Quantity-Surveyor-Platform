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
 [switch]$PlanOnly, [switch]$SkipStart, [switch]$NonInteractive
)
Set-StrictMode -Version Latest
$ErrorActionPreference="Stop"
function Fail([string]$Message) { throw $Message }
function Write-JsonAtomic($Object,[string]$Path) { $dir=Split-Path $Path -Parent;New-Item -ItemType Directory -Force $dir|Out-Null;$tmp="$Path.$PID.tmp";$Object|ConvertTo-Json -Depth 12|Set-Content $tmp -Encoding UTF8;Move-Item -Force $tmp $Path }
if($Mode -ne "offline"){Fail "Only -Mode offline is supported; this orchestrator never enables network installation."}
if($env:PROCESSOR_ARCHITECTURE -notmatch 'AMD64|x86_64' -or -not [Environment]::Is64BitOperatingSystem){Fail "Only Windows x86_64 is supported; Windows ARM64 is not supported."}
if($TrainingMode -eq "lora" -and (-not $LoraData -or -not $ApprovedCorpusMetadata -or -not $EvaluationMetadata)){Fail "LoRA requires -LoraData, -ApprovedCorpusMetadata, and -EvaluationMetadata."}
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
const shared=new Set(a(matrix.sharedRuntimeComponentIds)),unsupported=new Set(a(matrix.unsupportedComponentIds)),separate=new Set(a(matrix.separateDesktopComponentIds));
for(const componentId of have){const c=by.get(componentId),platforms=a(c.platforms).map(x=>String(id(x)).toLowerCase()),architectures=a(c.architectures||c.architecture).map(x=>String(id(x)).toLowerCase());
 if(unsupported.has(componentId)||(!separate.has(componentId)&&!shared.has(componentId)))throw Error("component unsupported by supportMatrix windows/x86_64: "+componentId);
 if(platforms.length&&!platforms.some(x=>x==="windows"||x==="win32")&&!shared.has(componentId)&&!separate.has(componentId))throw Error("component unsupported on platform: "+componentId);
 if(architectures.length&&!architectures.some(x=>x==="x86_64"||x==="amd64"))throw Error("component unsupported on architecture: "+componentId);}
process.stdout.write(JSON.stringify({manifestVersion:m.manifestVersion,packageId:m.packageId||m.id||"sovereign-package",version:m.version||m.releaseVersion||"unknown",includedComponentIds:[...have].sort(),regulationPacks:(packs||"").split(",").filter(Boolean).sort(),requiredSecretRefs:[...new Set([...have].flatMap(x=>a(by.get(x).secretReferences).map(y=>typeof y==="string"?y:(y.name||y.id))).filter(Boolean))].sort()}));
'@
$plan = & node -e $planScript $manifest ($requested -join ",") ($RegulationPack -join ",")
if($LASTEXITCODE -ne 0){Fail "Manifest validation failed."}; $plan=$plan|ConvertFrom-Json
foreach($entry in @($SecretReference)){if($entry -notmatch '^[^=]+=(.+)$' -or $Matches[1] -notmatch '(:\/\/|\$\{|_REF)'){Fail "Secret input must be a vault/KMS/environment reference, not a value."}}
if($SecretReferenceFile){if(-not(Test-Path $SecretReferenceFile)){Fail "Secret reference file is missing."};$SecretReference+=Get-Content $SecretReferenceFile|?{$_}}
$provided=@{};foreach($entry in $SecretReference){$provided[$entry.Split("=",2)[0]]=$true};foreach($required in $plan.requiredSecretRefs){if(-not $provided.ContainsKey($required)){Fail "Required operator secret reference is missing: $required"}}
Write-Output "Sovereign Package plan: $($plan.packageId) $($plan.version)";Write-Output "Mode: offline; platform: windows/x86_64; training: $TrainingMode";Write-Output "Included components: $($plan.includedComponentIds|ConvertTo-Json -Compress)"
if($PlanOnly){return}
$config=if($env:SOVEREIGN_CONFIG_DIR){$env:SOVEREIGN_CONFIG_DIR}else{Join-Path $root ".guardian-posse"};$receipt=if($env:SOVEREIGN_RECEIPT_PATH){$env:SOVEREIGN_RECEIPT_PATH}else{Join-Path $config "sovereign-installation-receipt.json"};New-Item -ItemType Directory -Force $config|Out-Null
# The detached shared record is hashed first; only then are every selected
# delivery artifact hashed. This is intentionally outside a manifest bundle.
$evidenceFile=Join-Path $config ".sovereign-integrity-$PID.json"
$integrityScript = @'
const fs=require("fs"),path=require("path"),crypto=require("crypto");const [mf,pf,root,out]=process.argv.slice(1),m=JSON.parse(fs.readFileSync(mf)),p=JSON.parse(pf),sha=f=>crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
let shared=null;if(m.sharedRuntimeDeliveryIntegrityPath){const f=path.resolve(root,m.sharedRuntimeDeliveryIntegrityPath);if(!fs.existsSync(f)||sha(f)!==String(m.sharedRuntimeDeliveryIntegritySha256||"").toLowerCase())throw Error("Shared runtime integrity record does not match the manifest trust root");shared=JSON.parse(fs.readFileSync(f))}
let ok=true,rows=[];for(const c of m.components||[])if(p.includedComponentIds.includes(c.id)){let d=(shared&&Array.isArray(shared.componentIds)&&shared.componentIds.includes(c.id))?shared:c.deliveryIntegrity;for(const a of (d&&d.artifacts)||[]){let file=path.resolve(root,a.path||""),actual=null,status="failed";if(typeof a.sha256==="string"&&/^[a-f0-9]{64}$/i.test(a.sha256)&&file.startsWith(path.resolve(root)+path.sep)&&fs.existsSync(file)){actual=sha(file);status=actual===a.sha256.toLowerCase()?"passed":"failed"}if(status!=="passed")ok=false;rows.push({componentId:c.id,kind:a.kind||null,path:a.path||null,expectedSha256:a.sha256||null,actualSha256:actual,status})}if(!d||!Array.isArray(d.artifacts)||!d.artifacts.length){ok=false;rows.push({componentId:c.id,status:"failed",detail:"missing deliveryIntegrity.artifacts declaration"})}}
fs.writeFileSync(out,JSON.stringify(rows));process.exit(ok?0:1);
'@
& node -e $integrityScript $manifest ($plan|ConvertTo-Json -Compress) $root $evidenceFile
$integrityOk=$LASTEXITCODE -eq 0;$evidence=Get-Content $evidenceFile -Raw|ConvertFrom-Json
$manifestHash = (Get-FileHash $manifest -Algorithm SHA256).Hash.ToLowerInvariant()
if(-not $integrityOk){Write-JsonAtomic @{schema="sovereign-installation-receipt-v1";state="NOT_READY";reason="Declared component delivered-artifact integrity verification failed; no stages were run.";integrity=@{manifestSha256="sha256:"+$manifestHash;artifacts=$evidence;verified=$false}} $receipt;Remove-Item $evidenceFile -Force;Fail "Component delivered-artifact integrity verification failed; no installer was run. See $receipt."}
$template=Join-Path $config "sovereign-package.env.template";("# Non-secret references only`r`n"+(($plan.requiredSecretRefs|%{"$($_)_REF="}) -join "`r`n")+"`r`n")|Set-Content $template -Encoding UTF8
$run=if($env:SOVEREIGN_RUN_ID){$env:SOVEREIGN_RUN_ID}else{"spr_"+[Guid]::NewGuid().ToString("N")};$release=if($env:SOVEREIGN_RELEASE_ID){$env:SOVEREIGN_RELEASE_ID}else{"spr_"+$manifestHash.Substring(0,32)}
$runtimeComponents=@($plan.includedComponentIds|Where-Object{$_ -ne "lsoa"})
$stages=@();$readinessProbes=@();$desktopReady=$true
if($plan.includedComponentIds -contains "lsoa"){
  try{& (Join-Path $scriptDir "install-lsoa-windows.ps1");$stages+=@{id="lsoa";status="passed";detail="Verified Windows x86_64 desktop archive installed with Start Menu and desktop launchers."};$readinessProbes+=@{componentId="lsoa";type="command";ready=$true;detail="Installed PE executable and both user launchers were verified."}}
  catch{$desktopReady=$false;$stages+=@{id="lsoa";status="failed";detail=$_.Exception.Message};$readinessProbes+=@{componentId="lsoa";type="command";ready=$false;detail=$_.Exception.Message}}
}
$activation=@{state=$(if($runtimeComponents.Count -eq 0){"not_applicable"}else{"pending"});runId=$run;releaseId=$release;rollback=@{outcome=$(if($runtimeComponents.Count -eq 0){"not_applicable"}else{"not_attempted"});detail=$(if($runtimeComponents.Count -eq 0){"Selected components do not use the shared runtime."}else{"Activation skipped by operator."})}}
if(-not $SkipStart -and $runtimeComponents.Count -gt 0){$result=Join-Path $config ".sovereign-activation-$PID.json";& (Join-Path $scriptDir "sovereign-runtime-supervisor.ps1") activate -RunId $run -ReleaseId $release -ControlPort ([int]$(if($env:PORT){$env:PORT}else{8080})) -Result $result -Components ($runtimeComponents -join ",");if(Test-Path $result){$activation=Get-Content $result -Raw|ConvertFrom-Json}}
$runtimeReady=($activation.state -eq "ready" -or $activation.state -eq "not_applicable")
$stages+=@($runtimeComponents|ForEach-Object{@{id=$_;status=$(if($runtimeReady){"passed"}else{"failed"});detail=$(if($runtimeReady){"Declared artifacts verified and component activated through the identity-bound shared runtime."}else{"Runtime activation did not reach READY."})}})
$stages+=@{id="runtime-start";status=$(if($runtimeReady){"passed"}else{"failed"});detail=$(if($activation.state -eq "not_applicable"){"Shared runtime activation is not applicable to the selected desktop-only scope."}elseif($runtimeReady){"Candidate proved the requested run/release identity through stable ingress."}else{"Candidate activation failed or was skipped."})}
$readinessProbes+=@{componentId="runtime-activation";type="supervisor-identity";ready=$runtimeReady;runId=$activation.runId;releaseId=$activation.releaseId;detail=$(if($activation.state -eq "not_applicable"){"Supervisor activation is not applicable to the selected desktop-only scope."}elseif($runtimeReady){"Supervisor proved exact run/release identity and a READY candidate receipt before cutover."}else{"Supervisor activation state: "+$activation.state})}
$ready=$desktopReady -and $runtimeReady
Write-JsonAtomic @{schema="sovereign-installation-receipt-v1";manifestVersion=$plan.manifestVersion;packageId=$plan.packageId;version=$plan.version;mode="offline";runId=$run;runtimeReleaseId=$release;includedComponentIds=$plan.includedComponentIds;networkDeviceChanges=$false;secretValuesStored=$false;activation=$activation;stages=$stages;readinessProbes=$readinessProbes;integrity=@{manifestSha256="sha256:"+$manifestHash;artifacts=$evidence;verified=$true};signed=$false;signatureReason="No real package receipt signature was provided.";state=$(if($ready){"READY"}else{"NOT_READY"});reason=$(if($ready){"All selected Windows stages and applicable readiness probes passed."}else{"One or more selected Windows stages or readiness probes failed."})} $receipt
Remove-Item $evidenceFile -Force -ErrorAction SilentlyContinue;Write-Output "Installation receipt: $receipt"