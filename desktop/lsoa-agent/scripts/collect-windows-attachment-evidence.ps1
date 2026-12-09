#Requires -Version 5.1
<#
Read-only package inspection plus NEW evidence output. Never installs, launches,
signs, edits policy, reads Jacob state, or sends inference. Run in the already
approved separate Windows test account. Dot-sourcing loads helpers for fixtures.
#>
[CmdletBinding()]
param(
  [string]$PackagePath,
  [string]$AppDirectory,
  [string]$CandidateManifest = (Join-Path $PSScriptRoot 'candidate.json'),
  [string]$FixturesDirectory = (Join-Path $PSScriptRoot 'synthetic-files'),
  [string]$OutputParent = (Join-Path $PSScriptRoot 'results'),
  [switch]$SeparateTestAccount,
  [switch]$CheckLocalModel,
  [string]$ModelOrigin = 'http://127.0.0.1:11434',
  [string]$ModelTag,
  [string]$ObservationsFile,
  [string[]]$EvidenceFiles = @()
)

$script:ApprovedPackageHash = 'a43799f33c52419d8a07e52dc51da93a3f8c3c516c9e147237e1ed4d0a082934'
$script:ApprovedManifestHash = '2a8fb89532335521501892efcb369a96139ca73cc1f875c2da71fea993b11d64'
$script:CaseIds = @('attach-text', 'cancel-empty', 'cancel-selected',
  'unicode-and-spaces', 'remove', 'deny-no-inference', 'approved-model-content',
  'close-reopen-clears', 'packaged-xlsx-worker')

function Convert-EnteredQaPath([string]$Value) {
  $value = $Value.Trim()
  if ($value.StartsWith('"') -and $value.EndsWith('"') -and $value.Length -ge 2) {
    $value = $value.Substring(1, $value.Length - 2)
  }
  if ([string]::IsNullOrWhiteSpace($value)) { throw 'NONEMPTY_QA_PATH_REQUIRED' }
  return $value
}

function Get-PlainItem([string]$LiteralPath) {
  $item = Get-Item -LiteralPath $LiteralPath -Force -ErrorAction Stop
  $cursor = $item
  while ($null -ne $cursor) {
    if (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
      throw 'REPARSE_POINT_REFUSED'
    }
    if ($cursor -is [IO.FileInfo]) { $cursor = $cursor.Directory }
    else { $cursor = $cursor.Parent }
  }
  return $item
}

function Get-StreamDigest([IO.Stream]$Stream) {
  $hash = [Security.Cryptography.SHA256]::Create()
  try { return ([BitConverter]::ToString($hash.ComputeHash($Stream))).Replace('-', '').ToLowerInvariant() }
  finally { $hash.Dispose() }
}

function Get-PlainFileDigest([string]$LiteralPath) {
  $item = Get-PlainItem $LiteralPath
  if ($item -isnot [IO.FileInfo]) { throw 'REGULAR_FILE_REQUIRED' }
  $stream = [IO.File]::Open($item.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
  try { return Get-StreamDigest $stream } finally { $stream.Dispose() }
}

function Read-JsonSnapshot([string]$LiteralPath) {
  $item = Get-PlainItem $LiteralPath
  if ($item -isnot [IO.FileInfo]) { throw 'REGULAR_FILE_REQUIRED' }
  $stream = [IO.File]::Open($item.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
  try {
    if ($stream.Length -gt 1MB) { throw 'JSON_FILE_SIZE_LIMIT' }
    $bytes = New-Object byte[] ([int]$stream.Length)
    $offset = 0
    while ($offset -lt $bytes.Length) {
      $count = $stream.Read($bytes, $offset, $bytes.Length - $offset)
      if ($count -eq 0) { throw 'JSON_FILE_CHANGED' }
      $offset += $count
    }
    if ($stream.ReadByte() -ne -1) { throw 'JSON_FILE_CHANGED' }
    $memory = [IO.MemoryStream]::new($bytes, $false)
    try { $digest = Get-StreamDigest $memory } finally { $memory.Dispose() }
    $text = [Text.UTF8Encoding]::new($false, $true).GetString($bytes).TrimStart([char]0xfeff)
    return [ordered]@{ sha256 = $digest; text = $text }
  } finally { $stream.Dispose() }
}

function Get-PackageFiles([string]$Root) {
  $rootItem = Get-PlainItem $Root
  if ($rootItem -isnot [IO.DirectoryInfo]) { throw 'APP_DIRECTORY_REQUIRED' }
  $stack = New-Object 'System.Collections.Generic.Stack[System.IO.DirectoryInfo]'
  $stack.Push($rootItem)
  while ($stack.Count -gt 0) {
    foreach ($item in $stack.Pop().EnumerateFileSystemInfos()) {
      if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'REPARSE_POINT_REFUSED' }
      if ($item -is [IO.DirectoryInfo]) { $stack.Push($item) }
      else { $item }
    }
  }
}

function Test-ExtractedQaPackage([string]$ZipPath, [string]$AppRoot, $Manifest) {
  Add-Type -AssemblyName System.IO.Compression
  $zipItem = Get-PlainItem $ZipPath
  $appItem = Get-PlainItem $AppRoot
  if ($zipItem -isnot [IO.FileInfo] -or $appItem -isnot [IO.DirectoryInfo]) { throw 'PACKAGE_INPUT_TYPE_INVALID' }
  # Hold the ZIP open against writes/deletion through digest and member checks.
  $stream = [IO.File]::Open($zipItem.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
  try {
    $digest = Get-StreamDigest $stream
    if ($digest -cne $Manifest.package.sha256) { throw 'PACKAGE_HASH_MISMATCH' }
    $stream.Position = 0
    $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Read, $true)
    try {
      if ($zip.Entries.Count -gt 10000) { throw 'ZIP_ENTRY_LIMIT' }
      $expected = New-Object 'System.Collections.Generic.Dictionary[string,string]' ([StringComparer]::OrdinalIgnoreCase)
      $names = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
      [long]$expanded = 0
      foreach ($entry in $zip.Entries) {
        $name = $entry.FullName.Replace('\', '/')
        $cleanName = $name.TrimEnd('/')
        if ([string]::IsNullOrWhiteSpace($cleanName) -or $name.StartsWith('/') -or
          $cleanName -match '[:\x00-\x1f]' -or $cleanName -match '(^|/)(\.{1,2}|)(/|$)' -or
          $cleanName -match '[. ](/|$)' -or (($entry.ExternalAttributes -shr 16) -band 61440) -eq 40960) {
          throw 'UNSAFE_ZIP_MEMBER'
        }
        if (-not $names.Add($cleanName)) { throw 'DUPLICATE_ZIP_MEMBER' }
        if ($name.EndsWith('/')) { continue }
        $expanded += $entry.Length
        if ($entry.Length -gt 1GB -or $expanded -gt 2GB) { throw 'ZIP_EXPANSION_LIMIT' }
        $entryStream = $entry.Open()
        try { $expected.Add($name, (Get-StreamDigest $entryStream)) }
        finally { $entryStream.Dispose() }
      }
      $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
      foreach ($file in @(Get-PackageFiles $appItem.FullName)) {
        $relative = $file.FullName.Substring($appItem.FullName.TrimEnd('\', '/').Length + 1).Replace('\', '/')
        if (-not $seen.Add($relative)) { throw 'DUPLICATE_EXTRACTED_FILE' }
        if (-not $expected.ContainsKey($relative)) { throw 'UNEXPECTED_EXTRACTED_FILE' }
        if ((Get-PlainFileDigest $file.FullName) -cne $expected[$relative]) { throw 'EXTRACTED_FILE_HASH_MISMATCH' }
      }
      if ($seen.Count -ne $expected.Count) { throw 'MISSING_EXTRACTED_FILE' }
      $exe = 'Guardian Posse LSOA.exe'
      $asar = 'resources/app.asar'
      $worker = 'resources/app.asar.unpacked/dist/spreadsheet-parser-worker.cjs'
      if (-not $expected.ContainsKey($exe) -or $expected[$exe] -cne $Manifest.package.executableSha256) { throw 'EXECUTABLE_BINDING_MISMATCH' }
      if (-not $expected.ContainsKey($asar) -or $expected[$asar] -cne $Manifest.payload.archiveSha256) { throw 'ASAR_BINDING_MISMATCH' }
      if (-not $expected.ContainsKey($worker) -or $expected[$worker] -cne $Manifest.payload.runtimeFiles.'dist/spreadsheet-parser-worker.cjs') { throw 'WORKER_BINDING_MISMATCH' }
      return [ordered]@{
        status = 'MATCHED_APPROVED_BYTES'; packageSha256 = $digest
        extractedFileCount = $seen.Count; executableSha256 = $expected[$exe]
        asarSha256 = $expected[$asar]; unpackedWorkerSha256 = $expected[$worker]
        workerExecution = 'NOT_OBSERVED'
      }
    } finally { $zip.Dispose() }
  } finally { $stream.Dispose() }
}

function Test-QaFixtures([string]$Root, $Manifest) {
  $rootItem = Get-PlainItem $Root
  if ($rootItem -isnot [IO.DirectoryInfo]) { throw 'FIXTURE_DIRECTORY_REQUIRED' }
  $result = @()
  foreach ($entry in $Manifest.fixtures.files.PSObject.Properties) {
    if ($entry.Name -ne [IO.Path]::GetFileName($entry.Name) -or $entry.Name -match '[\\/:]') { throw 'UNSAFE_FIXTURE_NAME' }
    $digest = Get-PlainFileDigest (Join-Path $rootItem.FullName $entry.Name)
    if ($digest -cne $entry.Value) { throw 'FIXTURE_HASH_MISMATCH' }
    $result += [ordered]@{ name = $entry.Name; sha256 = $digest }
  }
  if ($result.Count -eq 0) { throw 'MISSING_FIXTURE_INVENTORY' }
  return $result
}

function Get-LocalModelOrigin([string]$Origin) {
  $uri = $null
  if (-not [Uri]::TryCreate($Origin, [UriKind]::Absolute, [ref]$uri) -or
    $uri.Scheme -cne 'http' -or $uri.DnsSafeHost -notin @('127.0.0.1', 'localhost', '::1') -or
    $uri.UserInfo -or $uri.Query -or $uri.Fragment -or $uri.AbsolutePath -ne '/') {
    throw 'LOOPBACK_HTTP_ORIGIN_REQUIRED'
  }
  return $uri.GetLeftPart([UriPartial]::Authority)
}

function Read-ModelMetadataJson([string]$Origin, [string]$Endpoint) {
  if ($Endpoint -notin @('/api/version', '/api/tags')) { throw 'METADATA_ENDPOINT_REQUIRED' }
  $originOnly = Get-LocalModelOrigin $Origin
  Add-Type -AssemblyName System.Net.Http
  $handler = [Net.Http.HttpClientHandler]::new()
  $handler.AllowAutoRedirect = $false
  $handler.UseProxy = $false
  $handler.UseCookies = $false
  $handler.UseDefaultCredentials = $false
  $client = [Net.Http.HttpClient]::new($handler)
  $cancel = [Threading.CancellationTokenSource]::new(5000)
  $response = $null
  try {
    $response = $client.GetAsync(($originOnly + $Endpoint), [Net.Http.HttpCompletionOption]::ResponseHeadersRead, $cancel.Token).GetAwaiter().GetResult()
    if ([int]$response.StatusCode -ne 200) { throw 'MODEL_METADATA_HTTP_ERROR' }
    $body = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
    $memory = [IO.MemoryStream]::new()
    try {
      $buffer = New-Object byte[] 8192
      while ($true) {
        $count = $body.ReadAsync($buffer, 0, $buffer.Length, $cancel.Token).GetAwaiter().GetResult()
        if ($count -eq 0) { break }
        if ($memory.Length + $count -gt 1MB) { throw 'MODEL_METADATA_SIZE_LIMIT' }
        $memory.Write($buffer, 0, $count)
      }
      return ([Text.Encoding]::UTF8.GetString($memory.ToArray()) | ConvertFrom-Json)
    } finally { $memory.Dispose(); $body.Dispose() }
  } finally {
    if ($null -ne $response) { $response.Dispose() }
    $cancel.Dispose(); $client.Dispose()
  }
}

function Get-ModelMetadata([string]$Origin, [string]$Tag) {
  $originOnly = Get-LocalModelOrigin $Origin
  if ([string]::IsNullOrWhiteSpace($Tag) -or $Tag.Length -gt 256 -or $Tag -match '[\x00-\x1f]') { throw 'EXACT_MODEL_TAG_REQUIRED' }
  $version = Read-ModelMetadataJson $originOnly '/api/version'
  $catalog = Read-ModelMetadataJson $originOnly '/api/tags'
  $selectedModels = @($catalog.models | Where-Object { $_.name -ceq $Tag })
  if ($selectedModels.Count -ne 1 -or $selectedModels[0].digest -cnotmatch '^(sha256:)?[a-fA-F0-9]{64}$') { throw 'MODEL_IDENTITY_UNVERIFIED' }
  if (-not ($version.version -is [string]) -or $version.version.Length -gt 128 -or $version.version -match '[\x00-\x1f]') { throw 'MODEL_VERSION_INVALID' }
  return [ordered]@{
    status = 'METADATA_OBSERVED_NOT_ATTESTED'; origin = $originOnly
    tag = $Tag; digest = $selectedModels[0].digest.ToLowerInvariant().Replace('sha256:', '')
    runtimeVersion = $version.version; observedAtUtc = [DateTime]::UtcNow.ToString('o')
    inference = 'NOT_REQUESTED'; modelInput = 'NOT_OBSERVED'; approval = 'NOT_ESTABLISHED_BY_METADATA'
  }
}

function Get-SelectedEvidence([string[]]$Files) {
  if ($Files.Count -gt 20) { throw 'EVIDENCE_FILE_LIMIT' }
  $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
  foreach ($file in $Files) {
    $item = Get-PlainItem $file
    if ($item -isnot [IO.FileInfo] -or $item.Length -gt 25MB -or
      $item.Extension.ToLowerInvariant() -notin @('.png', '.jpg', '.jpeg', '.webp', '.json', '.txt')) { throw 'EVIDENCE_FILE_REFUSED' }
    if (-not $seen.Add($item.Name)) { throw 'AMBIGUOUS_EVIDENCE_FILENAME' }
    [ordered]@{ name = $item.Name; bytes = $item.Length; sha256 = (Get-PlainFileDigest $item.FullName) }
  }
}

function Import-CaseObservations($Snapshot, [string]$PackageHash, $Evidence) {
  $source = $Snapshot.text | ConvertFrom-Json
  if ($source.packageSha256 -cne $PackageHash) { throw 'OBSERVATION_PACKAGE_MISMATCH' }
  $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::Ordinal)
  foreach ($case in @($source.cases)) {
    if ($case.id -cnotin $script:CaseIds -or -not $seen.Add($case.id) -or
      $case.status -cnotin @('PASS', 'FAIL', 'BLOCKED', 'NOT_RUN')) { throw 'INVALID_OBSERVATION_CASE' }
    if ($null -ne $case.observation -and
      (-not ($case.observation -is [string]) -or $case.observation.Length -gt 2000)) { throw 'OBSERVATION_TEXT_LIMIT' }
    $references = @($case.evidence)
    if ($references.Count -gt 20) { throw 'EVIDENCE_REFERENCE_LIMIT' }
    foreach ($reference in $references) {
      if (-not ($reference -is [string]) -or $reference -cnotin @($Evidence | ForEach-Object { $_.name })) { throw 'UNBOUND_EVIDENCE_REFERENCE' }
    }
    $observed = $null
    if ($case.observedAt) {
      $parsed = [DateTimeOffset]::MinValue
      # Windows PowerShell leaves JSON dates as strings; newer PowerShell can
      # materialize them as DateTime. Preserve the instant in either runtime.
      if ($case.observedAt -is [DateTime]) {
        if ($case.observedAt.Kind -eq [DateTimeKind]::Unspecified) { throw 'OBSERVATION_TIMESTAMP_INVALID' }
        $parsed = [DateTimeOffset]$case.observedAt
      } elseif (-not ($case.observedAt -is [string]) -or $case.observedAt.Length -gt 40 -or
        $case.observedAt -notmatch 'T.*(Z|[+-][0-9]{2}:[0-9]{2})$' -or
        -not [DateTimeOffset]::TryParse($case.observedAt, [ref]$parsed)) { throw 'OBSERVATION_TIMESTAMP_INVALID' }
      $observed = $parsed.ToUniversalTime().ToString('o')
    }
    # Explicitly reported observations are not automatically verified outcomes.
    [ordered]@{
      id = $case.id; operatorReportedStatus = $case.status
      observation = $case.observation; evidence = $references
      observedAtUtc = $observed; reviewState = 'PENDING_REVIEW'
    }
  }
}

function Get-QaOutputParent([string]$AppRoot, [string]$DesiredOutput) {
  $appItem = Get-PlainItem $AppRoot
  if ($appItem -isnot [IO.DirectoryInfo]) { throw 'APP_DIRECTORY_REQUIRED' }
  $appFull = $appItem.FullName.TrimEnd('\', '/')
  # Resolve against PowerShell's location, not the .NET process working directory.
  $providerPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($DesiredOutput)
  $parentFull = [IO.Path]::GetFullPath($providerPath).TrimEnd('\', '/')
  if ($parentFull.Equals($appFull, [StringComparison]::OrdinalIgnoreCase) -or
    $parentFull.StartsWith($appFull + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) -or
    $parentFull -match '(^|[\\/])\.lsoa([\\/]|$)') { throw 'OUTPUT_MUST_BE_OUTSIDE_APP_AND_JACOB_STATE' }
  return $parentFull
}

function Invoke-WindowsAttachmentCollector {
  $ErrorActionPreference = 'Stop'
  if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'WINDOWS_NATIVE_SESSION_REQUIRED' }
  if (-not $SeparateTestAccount) { throw 'SEPARATE_TEST_ACCOUNT_FLAG_REQUIRED' }
  if (-not $PackagePath) { $script:PackagePath = Read-Host 'Full path to the assembled approved QA ZIP' }
  if (-not $AppDirectory) { $script:AppDirectory = Read-Host 'Full path to the separately extracted QA app folder' }
  $script:PackagePath = Convert-EnteredQaPath $PackagePath
  $script:AppDirectory = Convert-EnteredQaPath $AppDirectory
  $parentFull = Get-QaOutputParent $AppDirectory $OutputParent
  if (Test-Path -LiteralPath $parentFull) { $null = Get-PlainItem $parentFull }
  else {
    $null = Get-PlainItem ([IO.Path]::GetDirectoryName($parentFull))
    $null = New-Item -ItemType Directory -Path $parentFull -ErrorAction Stop
  }
  $output = Join-Path $parentFull ('windows-attachment-' + [Guid]::NewGuid().ToString('N'))
  $null = New-Item -ItemType Directory -Path $output -ErrorAction Stop
  $report = [ordered]@{
    schema = 'jacob-windows-attachment-collection/v1'
    packageSha256 = $script:ApprovedPackageHash
    startedAtUtc = [DateTime]::UtcNow.ToString('o')
    acceptance = 'NOT_ACCEPTED'; collectionStatus = 'STARTED'
    review = 'OPERATOR_APPROVED_ISOLATED_TESTING_IN_CHAT'
    custody = [ordered]@{ separateAccountOperatorAttested = $true; isolationIndependentlyVerified = $false; installedAppOrStateChanged = $false }
    cases = @($script:CaseIds | ForEach-Object { [ordered]@{ id = $_; status = 'NOT_RUN'; reviewState = 'AWAITING_NATIVE_EVIDENCE' } })
    limitations = @('Static byte checks are not GUI, worker-execution, model-input or denial evidence.',
      'Model metadata is not model approval or runtime attestation.',
      'Operator reports and evidence checksums require independent reconciliation.',
      'No app launch, install, signing, policy change, inference or publication was performed.')
  }
  $failed = $false
  try {
    $manifestSnapshot = Read-JsonSnapshot $CandidateManifest
    if ($manifestSnapshot.sha256 -cne $script:ApprovedManifestHash) { throw 'APPROVED_MANIFEST_HASH_MISMATCH' }
    $manifest = $manifestSnapshot.text | ConvertFrom-Json
    if ($manifest.package.sha256 -cne $script:ApprovedPackageHash) { throw 'APPROVED_PACKAGE_BINDING_MISMATCH' }
    $os = Get-CimInstance -ClassName Win32_OperatingSystem -Property Version, BuildNumber, OSArchitecture
    $report.windows = [ordered]@{ version = $os.Version; build = $os.BuildNumber; architecture = $os.OSArchitecture; nativeCollector = $true }
    $report.package = Test-ExtractedQaPackage $PackagePath $AppDirectory $manifest
    $report.fixtures = @(Test-QaFixtures $FixturesDirectory $manifest)
    $report.selectedEvidence = @(Get-SelectedEvidence $EvidenceFiles)
    $report.operatorReports = @()
    if ($ObservationsFile) {
      $snapshot = Read-JsonSnapshot $ObservationsFile
      $report.operatorObservationFileSha256 = $snapshot.sha256
      $report.operatorReports = @(Import-CaseObservations $snapshot $script:ApprovedPackageHash $report.selectedEvidence)
    }
    $report.model = [ordered]@{ status = 'NOT_CHECKED'; inference = 'NOT_REQUESTED' }
    if ($CheckLocalModel) {
      if (-not $ModelTag) { $script:ModelTag = Read-Host 'Exact already-approved local model tag (not a new model selection)' }
      try { $report.model = Get-ModelMetadata $ModelOrigin $ModelTag }
      catch {
        $report.model = [ordered]@{ status = 'BLOCKED'; reason = 'MODEL_METADATA_UNAVAILABLE_OR_UNVERIFIED'; inference = 'NOT_REQUESTED' }
        $failed = $true
        $report.failure = 'MODEL_METADATA_UNAVAILABLE_OR_UNVERIFIED'
      }
    }
    $report.collectionStatus = 'STATIC_CHECKS_PASSED_NATIVE_CASES_UNVERIFIED'
    if ($failed) { $report.collectionStatus = 'STATIC_CHECKS_PASSED_MODEL_METADATA_BLOCKED' }
  } catch {
    $failed = $true
    $message = $_.Exception.Message
    $report.collectionStatus = 'FAILED'
    $report.failure = 'COLLECTION_FAILED'
    if ($message -cmatch '^[A-Z][A-Z0-9_]{1,100}$') { $report.failure = $message }
  }
  $report.completedAtUtc = [DateTime]::UtcNow.ToString('o')
  $reportPath = Join-Path $output 'windows-attachment-report.json'
  $json = $report | ConvertTo-Json -Depth 15
  $writer = [IO.StreamWriter]::new([IO.File]::Open($reportPath, [IO.FileMode]::CreateNew), [Text.UTF8Encoding]::new($false))
  try { $writer.WriteLine($json) } finally { $writer.Dispose() }
  $sumPath = Join-Path $output 'SHA256SUMS.txt'
  $sum = (Get-PlainFileDigest $reportPath) + '  windows-attachment-report.json'
  $sumWriter = [IO.StreamWriter]::new([IO.File]::Open($sumPath, [IO.FileMode]::CreateNew), [Text.UTF8Encoding]::new($false))
  try { $sumWriter.WriteLine($sum) } finally { $sumWriter.Dispose() }
  Write-Output ('Report saved: ' + $reportPath)
  Write-Output ('Collection: ' + $report.collectionStatus + '; Windows attachment acceptance: NOT_ACCEPTED')
  if ($failed) { throw ('Collector stopped: ' + $report.failure) }
}

if ($MyInvocation.InvocationName -ne '.') { Invoke-WindowsAttachmentCollector }
