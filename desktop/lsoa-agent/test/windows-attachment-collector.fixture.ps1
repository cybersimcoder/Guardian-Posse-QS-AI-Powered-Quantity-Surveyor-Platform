#Requires -Version 5.1
param(
  [ValidateSet('Suite', 'Metadata')][string]$Mode = 'Suite',
  [string]$MetadataOrigin,
  [string]$MetadataTag = 'qa-model:1'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '../scripts/collect-windows-attachment-evidence.ps1')
if ($Mode -eq 'Metadata') {
  Get-ModelMetadata $MetadataOrigin $MetadataTag | ConvertTo-Json -Depth 5
  exit 0
}

function Assert-True($Condition, [string]$Label) {
  if (-not $Condition) { throw ('ASSERTION_FAILED: ' + $Label) }
  Write-Output ('PASS source fixture: ' + $Label)
}
function Assert-Fails([scriptblock]$Action, [string]$Code) {
  $caught = $null
  try { $null = & $Action } catch { $caught = $_.Exception.Message }
  Assert-True ($caught -ceq $Code) ('refused ' + $Code)
}

Add-Type -AssemblyName System.IO.Compression
$root = Join-Path ([IO.Path]::GetTempPath()) ('jacob-collector-fixture-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $root
$app = Join-Path $root 'app folder'
$null = New-Item -ItemType Directory -Path $app
$zipPath = Join-Path $root 'synthetic.zip'
$contents = [ordered]@{
  'Guardian Posse LSOA.exe' = 'SYNTHETIC NOT EXECUTABLE'
  'resources/app.asar' = 'SYNTHETIC ASAR'
  'resources/app.asar.unpacked/dist/spreadsheet-parser-worker.cjs' = 'SYNTHETIC WORKER'
  'assets/reunion notes.txt' = 'SYNTHETIC SPACED FILE'
}
function Write-FakeZip($Members) {
  $zipStream = [IO.File]::Open($zipPath, [IO.FileMode]::Create)
  $zip = [IO.Compression.ZipArchive]::new($zipStream, [IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($name in $Members.Keys) {
      $entry = $zip.CreateEntry($name)
      $writer = [IO.StreamWriter]::new($entry.Open(), [Text.UTF8Encoding]::new($false))
      try { $writer.Write($Members[$name]) } finally { $writer.Dispose() }
    }
  } finally { $zip.Dispose(); $zipStream.Dispose() }
}
function Restore-FakeApp {
  foreach ($name in $contents.Keys) {
    $file = Join-Path $app $name
    $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
    [IO.File]::WriteAllText($file, $contents[$name], [Text.UTF8Encoding]::new($false))
  }
}
function New-FakeManifest {
  return [pscustomobject]@{
    package = [pscustomobject]@{ sha256 = (Get-PlainFileDigest $zipPath); executableSha256 = (Get-PlainFileDigest (Join-Path $app 'Guardian Posse LSOA.exe')) }
    payload = [pscustomobject]@{
      archiveSha256 = (Get-PlainFileDigest (Join-Path $app 'resources/app.asar'))
      runtimeFiles = [pscustomobject]@{ 'dist/spreadsheet-parser-worker.cjs' = (Get-PlainFileDigest (Join-Path $app 'resources/app.asar.unpacked/dist/spreadsheet-parser-worker.cjs')) }
    }
  }
}
try {
  Assert-True ((Convert-EnteredQaPath ' "C:\QA folder\app.zip" ') -ceq 'C:\QA folder\app.zip') 'Explorer Copy as path quotes accepted without evaluation'
  Assert-Fails { Convert-EnteredQaPath '""' } 'NONEMPTY_QA_PATH_REQUIRED'
  Push-Location $root
  try {
    Assert-Fails { Get-QaOutputParent './app folder' './app folder/results' } 'OUTPUT_MUST_BE_OUTSIDE_APP_AND_JACOB_STATE'
    Assert-Fails { Get-QaOutputParent './app folder' './app folder' } 'OUTPUT_MUST_BE_OUTSIDE_APP_AND_JACOB_STATE'
    Assert-Fails { Get-QaOutputParent './app folder' './.lsoa/results' } 'OUTPUT_MUST_BE_OUTSIDE_APP_AND_JACOB_STATE'
    Assert-True ((Get-QaOutputParent './app folder' './outside-results') -ceq (Join-Path $root 'outside-results')) 'relative output resolved against PowerShell location'
  } finally { Pop-Location }
  Write-FakeZip $contents
  Restore-FakeApp
  $manifest = New-FakeManifest
  $before = Get-PlainFileDigest $zipPath
  $result = Test-ExtractedQaPackage $zipPath $app $manifest
  Assert-True ($result.extractedFileCount -eq 4 -and $result.workerExecution -eq 'NOT_OBSERVED') 'matching bytes never establish worker execution'
  Assert-True ((Get-PlainFileDigest $zipPath) -ceq $before) 'inspection preserved ZIP bytes'
  $worker = Join-Path $app 'resources/app.asar.unpacked/dist/spreadsheet-parser-worker.cjs'
  [IO.File]::WriteAllText($worker, 'changed')
  Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'EXTRACTED_FILE_HASH_MISMATCH'
  Restore-FakeApp
  [IO.File]::Delete($worker)
  Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'MISSING_EXTRACTED_FILE'
  Restore-FakeApp
  $extra = Join-Path $app 'unexpected.dll'
  [IO.File]::WriteAllText($extra, 'not in ZIP')
  Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'UNEXPECTED_EXTRACTED_FILE'
  [IO.File]::Delete($extra)
  $manifest.package.sha256 = '0' * 64
  Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'PACKAGE_HASH_MISMATCH'
  $manifest = New-FakeManifest
  $manifest.payload.archiveSha256 = '0' * 64
  Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'ASAR_BINDING_MISMATCH'
  $manifest = New-FakeManifest
  $manifest.payload.runtimeFiles.'dist/spreadsheet-parser-worker.cjs' = '0' * 64
  Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'WORKER_BINDING_MISMATCH'
  Write-FakeZip ([ordered]@{ '../outside.txt' = 'unsafe' })
  $manifest = New-FakeManifest
  Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'UNSAFE_ZIP_MEMBER'
  $aliases = New-Object 'System.Collections.Generic.Dictionary[string,string]' ([StringComparer]::Ordinal)
  $aliases.Add('A.txt', 'one')
  $aliases.Add('a.TXT', 'two')
  Write-FakeZip $aliases
  $manifest = New-FakeManifest
  Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'DUPLICATE_ZIP_MEMBER'
  Write-FakeZip $contents
  $manifest = New-FakeManifest
  if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    [IO.File]::Delete($worker)
    $null = [IO.File]::CreateSymbolicLink($worker, (Join-Path $app 'resources/app.asar'))
    Assert-Fails { Test-ExtractedQaPackage $zipPath $app $manifest } 'REPARSE_POINT_REFUSED'
    [IO.File]::Delete($worker)
    Restore-FakeApp
    Assert-Fails { Invoke-WindowsAttachmentCollector } 'WINDOWS_NATIVE_SESSION_REQUIRED'
  } else { Write-Output 'SKIP: creating Windows symlinks requires separately authorized privileges' }
  foreach ($bad in @('https://127.0.0.1:11434', 'http://example.com', 'http://127.0.0.2',
    'http://user:password@localhost:11434', 'http://localhost/api/chat',
    'http://localhost/?token=example', 'http://localhost/#fragment')) {
    Assert-Fails { Get-LocalModelOrigin $bad } 'LOOPBACK_HTTP_ORIGIN_REQUIRED'
  }
  Assert-True ((Get-LocalModelOrigin 'http://[::1]:11434') -ceq 'http://[::1]:11434') 'IPv6 loopback accepted'
  Assert-Fails { Read-ModelMetadataJson 'http://127.0.0.1' '/api/chat' } 'METADATA_ENDPOINT_REQUIRED'
  $evidence = Join-Path $root 'synthetic-screenshot.png'
  [IO.File]::WriteAllText($evidence, 'synthetic evidence, not an actual screenshot')
  $indexed = @(Get-SelectedEvidence @($evidence))
  Assert-True ($indexed.Count -eq 1 -and $indexed[0].name -ceq 'synthetic-screenshot.png') 'only explicitly selected evidence metadata is retained'
  Assert-Fails { Get-SelectedEvidence @($evidence, $evidence) } 'AMBIGUOUS_EVIDENCE_FILENAME'
  $observations = Join-Path $root 'observations.json'
  $inputRecord = @{ packageSha256 = ('a' * 64); cases = @(@{ id = 'deny-no-inference'; status = 'PASS'; observation = 'operator claim only'; evidence = @('synthetic-screenshot.png') }) }
  [IO.File]::WriteAllText($observations, ($inputRecord | ConvertTo-Json -Depth 5))
  $snapshot = Read-JsonSnapshot $observations
  Assert-True ($snapshot.sha256 -ceq (Get-PlainFileDigest $observations)) 'JSON parsing uses the exact hash-bound snapshot'
  $imported = @(Import-CaseObservations $snapshot ('a' * 64) $indexed)
  Assert-True ($imported[0].reviewState -ceq 'PENDING_REVIEW' -and $imported[0].operatorReportedStatus -ceq 'PASS') 'operator PASS never becomes verified acceptance'
  Assert-Fails { Import-CaseObservations $snapshot ('b' * 64) $indexed } 'OBSERVATION_PACKAGE_MISMATCH'
  Assert-Fails { Import-CaseObservations $snapshot ('a' * 64) @() } 'UNBOUND_EVIDENCE_REFERENCE'
  $inputRecord.cases[0].observedAt = '2026-11-27T20:00:00Z'
  [IO.File]::WriteAllText($observations, ($inputRecord | ConvertTo-Json -Depth 5))
  $snapshot = Read-JsonSnapshot $observations
  $imported = @(Import-CaseObservations $snapshot ('a' * 64) $indexed)
  Assert-True ($imported[0].observedAtUtc -ceq '2026-11-27T20:00:00.0000000+00:00') 'retained historical observation time is not replaced by collection time'
  $inputRecord.cases[0].observedAt = 'not a timestamp'
  [IO.File]::WriteAllText($observations, ($inputRecord | ConvertTo-Json -Depth 5))
  $snapshot = Read-JsonSnapshot $observations
  Assert-Fails { Import-CaseObservations $snapshot ('a' * 64) $indexed } 'OBSERVATION_TIMESTAMP_INVALID'
  $fixtures = Join-Path $root 'synthetic-files'
  $null = New-Item -ItemType Directory -Path $fixtures
  [IO.File]::WriteAllText((Join-Path $fixtures 'notes with spaces.txt'), 'synthetic notes')
  $fixtureManifest = [pscustomobject]@{ fixtures = [pscustomobject]@{ files = [pscustomobject]@{ 'notes with spaces.txt' = (Get-PlainFileDigest (Join-Path $fixtures 'notes with spaces.txt')) } } }
  Assert-True (@(Test-QaFixtures $fixtures $fixtureManifest).Count -eq 1) 'fixture hashes checked'
  [IO.File]::WriteAllText((Join-Path $fixtures 'notes with spaces.txt'), 'changed')
  Assert-Fails { Test-QaFixtures $fixtures $fixtureManifest } 'FIXTURE_HASH_MISMATCH'
  Write-Output 'SOURCE_FIXTURES_PASSED; WINDOWS_NATIVE_ACCEPTANCE: NOT_RUN'
} finally { Remove-Item -LiteralPath $root -Recurse -Force }
