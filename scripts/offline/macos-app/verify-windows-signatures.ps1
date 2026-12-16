param(
  [Parameter(Mandatory=$true)][string]$Root,
  [string]$ExpectedSubject = "",
  [string]$ExpectedPublisher = "",
  [string]$MainExecutable = "",
  [switch]$NsisInstaller
)
$ErrorActionPreference = "Stop"
if ($NsisInstaller -and $MainExecutable -cne 'Jacob-1.1.0-win-x64.exe') {
  throw "NSIS bootstrapper exception is restricted to the exact Jacob installer"
}
# Verify every PE regardless of filename extension. No signing, execution,
# certificate import, trust repair, or installer extraction happens here.
$base = Get-Item -LiteralPath $Root
if (-not $base.PSIsContainer -or ($base.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw "A real signature-verification directory is required"
}
$count = 0
$mainVerified = $false
Get-ChildItem -LiteralPath $base.FullName -Recurse -Force | ForEach-Object {
  if ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unreviewed Windows reparse point" }
  if (-not $_.PSIsContainer) {
    $stream = [IO.File]::OpenRead($_.FullName)
    try { $isPE = ($stream.ReadByte() -eq 77) -and ($stream.ReadByte() -eq 90) }
    finally { $stream.Dispose() }
    if ($isPE) {
      $signature = Get-AuthenticodeSignature -LiteralPath $_.FullName
      if ($signature.Status -ne "Valid" -or $null -eq $signature.TimeStamperCertificate) {
        throw "A Windows payload signature or timestamp could not be verified"
      }
      if ($MainExecutable -and $_.FullName -eq (Join-Path $base.FullName $MainExecutable)) {
        $stream = [IO.File]::OpenRead($_.FullName)
        $reader = [IO.BinaryReader]::new($stream)
        try {
          $stream.Position = 60
          $offset = $reader.ReadUInt32()
          if ($offset -gt $stream.Length - 6) { throw "Invalid Windows executable header" }
          $stream.Position = $offset
          if ($reader.ReadUInt32() -ne 17744) { throw "Invalid PE signature" }
          $machine = $reader.ReadUInt16()
          # NSIS can use an x86 bootstrapper for the separately verified x64 app.
          # This exception never applies to the Hub or native-agent main.
          if ($machine -ne 34404 -and !($NsisInstaller -and $machine -eq 332)) {
            throw "Windows application/installer architecture mismatch"
          }
        } finally { $reader.Dispose(); $stream.Dispose() }
        if ($ExpectedSubject -and $signature.SignerCertificate.Subject -cne $ExpectedSubject) {
          throw "The main executable publisher does not match the approved subject"
        }
        $cn = $signature.SignerCertificate.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false)
        if ($ExpectedPublisher -and $cn -cne $ExpectedPublisher) { throw "Approved publisher CN mismatch" }
        if (!$ExpectedSubject -and !$ExpectedPublisher) { throw "An approved publisher is required for the main executable" }
        $mainVerified = $true
      }
      $count++
    }
  }
}
if ($count -eq 0) { throw "No Windows executable signatures were observed" }
if ($MainExecutable -and -not $mainVerified) {
  throw "Main executable publisher, timestamp or architecture was not verified"
}
@{status="WINDOWS_SIGNATURES_OBSERVED_NOT_RELEASE_ACCEPTED"; verifiedPEFiles=$count; releaseReady=$false} |
  ConvertTo-Json -Compress
