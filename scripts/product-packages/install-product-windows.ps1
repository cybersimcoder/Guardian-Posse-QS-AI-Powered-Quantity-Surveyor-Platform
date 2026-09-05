#Requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory=$true)][ValidateSet("verified-legal-ai","kojie-talent-scout")][string]$Product,
  [string]$Version = $env:GP_PRODUCT_VERSION, [string]$Root = $env:GP_PRODUCT_ROOT,
  [ValidateSet("Install","Status","Rollback","Deactivate","Verify","Uninstall")][string]$Action = "Install",
  [switch]$DevelopmentFixture, [switch]$ConfirmUninstall)
Set-StrictMode -Version Latest; $ErrorActionPreference="Stop"
if (-not $Version) {$Version="1.0.0"}; if (-not $Root) {$Root=Join-Path $env:ProgramData "GuardianPosse\$Product"}
if (-not [Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -notmatch "AMD64") { throw "Windows x86_64 is required." }
$repo=(Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path; $archive=Join-Path $repo "releases\standalone-products\$Product-$Version-windows-x86_64.zip"
function Assert-Authenticode([string]$Path) {
  if ($DevelopmentFixture) { return }
  $s=Get-AuthenticodeSignature $Path
  if ($s.Status -ne "Valid" -or -not $s.TimeStamperCertificate) { throw "Production mode rejects unsigned/untimestamped Authenticode bootstrap. Use -DevelopmentFixture only in tests." }
  if (-not $env:WIN_SIGN_CMD) { Write-Verbose "Authenticode verified; WIN_SIGN_CMD is only required when building/signing." }
}
function Assert-TrustedRelease([string]$Dir) {
  & node (Join-Path $PSScriptRoot "verify-product-release.mjs") $Dir
  if($LASTEXITCODE -ne 0){throw "exact manifest verification failed"}
  if(-not $DevelopmentFixture){
    & node (Join-Path $PSScriptRoot "verify-release-signature.mjs") $Dir $env:GP_RELEASE_TRUST_REGISTRY_PATH $env:GP_RELEASE_EXPECTED_KEY_ID
    if($LASTEXITCODE -ne 0){throw "pinned Ed25519 release signature verification failed"}
  }
}
function Get-LiveState {
  $port=$env:GP_PORT;if(-not $port){$port="8788"};$health=$null
  for($i=0;$i -lt 20 -and -not $health;$i++){try{$health=Invoke-RestMethod "http://127.0.0.1:$port/__gp/health" -TimeoutSec 2}catch{Start-Sleep -Seconds 1}}
  if(-not $health){throw "static health probe failed"}
  try{$readiness=Invoke-RestMethod "http://127.0.0.1:$port/__gp/readiness" -TimeoutSec 3}catch{$readiness=@{state="NOT_READY";ready=$false}}
  return @{health=$health;readiness=$readiness;state=if($readiness.state -in @("READY","STAGED")){$readiness.state}else{"NOT_READY"}}
}
$self=$PSCommandPath
if(-not $DevelopmentFixture){Assert-Authenticode $self;if(-not $env:GP_RELEASE_TRUST_REGISTRY_PATH -or -not $env:GP_RELEASE_EXPECTED_KEY_ID){throw "Production requires pinned Ed25519 release trust registry and key ID"}}
$current=Join-Path $Root "current";$previous=Join-Path $Root "previous";$task="GuardianPosse-$Product"
if($Action -eq "Verify"){Assert-TrustedRelease ((Get-Item $current).Target);Write-Output "verified";exit}
if($Action -eq "Status"){ $target=(Get-Item $current).Target;Assert-TrustedRelease $target;$live=Get-LiveState;@{currentTarget=$target;immutableVerification="passed";serviceState=(Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue).State;health=$live.health;readiness=$live.readiness}|ConvertTo-Json -Depth 8;exit}
if($Action -eq "Deactivate"){Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue;Remove-Item $current -Force -ErrorAction SilentlyContinue;Write-Output "deactivated; releases retained";exit}
if($Action -eq "Uninstall"){if(-not $ConfirmUninstall){throw "Uninstall deletes immutable releases, configuration, and receipts; rerun with -ConfirmUninstall"};Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue;Remove-Item $Root -Recurse -Force -ErrorAction SilentlyContinue;Write-Output "uninstalled immutable releases and configuration";exit}
if($Action -eq "Rollback"){$old=(Get-Item $current).Target;$target=(Get-Item $previous).Target;Assert-TrustedRelease $target;Remove-Item $current -Force;New-Item -ItemType SymbolicLink -Path $current -Target $target|Out-Null;try{Start-ScheduledTask $task;$null=Get-LiveState;Remove-Item $previous -Force;New-Item -ItemType SymbolicLink -Path $previous -Target $old|Out-Null}catch{Remove-Item $current -Force;New-Item -ItemType SymbolicLink -Path $current -Target $old|Out-Null;Start-ScheduledTask $task;throw "rollback health failed; prior release restored: $_"};exit}
if(-not(Test-Path $archive)){throw "archive required: $archive"}
$tmp=Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString());New-Item -ItemType Directory $tmp|Out-Null
try { Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip=[IO.Compression.ZipFile]::OpenRead($archive);try{foreach($e in $zip.Entries){$n=$e.FullName;if($n -match '(^[/\\]|^[A-Za-z]:|(^|[/\\])\.\.([/\\]|$)|:)' ){throw "unsafe ZIP entry: $n"}}}finally{$zip.Dispose()}; Expand-Archive -LiteralPath $archive -DestinationPath $tmp -Force; $candidate=Get-ChildItem $tmp -Directory; if(@($candidate).Count -ne 1){throw "unsafe archive layout"};Assert-TrustedRelease $candidate.FullName;New-Item -ItemType Directory -Force (Join-Path $Root "releases")|Out-Null;$target=Join-Path $Root "releases\$Product-$Version";if(Test-Path $target){Assert-TrustedRelease $target}else{Move-Item $candidate.FullName $target}
  $old=$null;if(Test-Path $current){$old=(Get-Item $current).Target;Remove-Item $current -Force};New-Item -ItemType SymbolicLink -Path $current -Target $target|Out-Null;if($old -and $old -ne $target){Remove-Item $previous -Force -ErrorAction SilentlyContinue;New-Item -ItemType SymbolicLink -Path $previous -Target $old|Out-Null}
  $node=(Get-Command node -ErrorAction Stop).Source;$a=New-ScheduledTaskAction -Execute $node -Argument "`"$current\runtime\server.mjs`"";$t=New-ScheduledTaskTrigger -AtStartup;Register-ScheduledTask -TaskName $task -Action $a -Trigger $t -RunLevel Highest -Force|Out-Null;try{Start-ScheduledTask $task;$live=Get-LiveState}catch{if($old){Remove-Item $current -Force;New-Item -ItemType SymbolicLink -Path $current -Target $old|Out-Null;Start-ScheduledTask $task};throw "activation health failed; previous release restored: $_"}
  $manifestHash=(Get-FileHash (Join-Path $target "release-manifest.json") -Algorithm SHA256).Hash.ToLower();$envelopeHash=(Get-FileHash (Join-Path $target "release-signature.json") -Algorithm SHA256).Hash.ToLower();$keyId=((Get-Content -Raw (Join-Path $target "release-signature.json")|ConvertFrom-Json).keyId)
  @{product=$Product;version=$Version;platform="windows";arch="x86_64";archiveSha256=(Get-FileHash $archive -Algorithm SHA256).Hash.ToLower();manifestSha256=$manifestHash;releaseSignatureEnvelopeSha256=$envelopeHash;signerKeyId=$keyId;fixture=[bool]$DevelopmentFixture;activatedReleasePath=$target;healthResult=$live.health;readinessState=$live.state;timestamp=(Get-Date).ToUniversalTime().ToString("o");firewall="No firewall rule created; runtime binds loopback only.";authenticode=(!$DevelopmentFixture)}|ConvertTo-Json -Depth 8|Set-Content (Join-Path $Root "receipt.json")
} finally {Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue}