#Requires -Version 5.1
[CmdletBinding()]param([Parameter(Mandatory=$true)][string]$Installer,[Parameter(Mandatory=$true)][string]$TimestampUrl)
Set-StrictMode -Version Latest;$ErrorActionPreference="Stop"
if($TimestampUrl -notmatch '^https://'){throw "RFC3161 TimestampUrl must be HTTPS"}
if($env:WIN_SIGN_CMD){& $env:WIN_SIGN_CMD $Installer $TimestampUrl;if($LASTEXITCODE -ne 0){throw "WIN_SIGN_CMD failed"}}else{
  $signtool=(Get-Command signtool.exe -ErrorAction Stop).Source
  & $signtool sign /fd SHA256 /tr $TimestampUrl /td SHA256 $Installer
  if($LASTEXITCODE -ne 0){throw "signtool failed"}
}
$s=Get-AuthenticodeSignature $Installer
if($s.Status -ne "Valid" -or -not $s.TimeStamperCertificate){throw "signed bootstrap must have a valid timestamped Authenticode signature"}
Write-Output "Timestamped Authenticode bootstrap verified: $($s.SignerCertificate.Thumbprint)"