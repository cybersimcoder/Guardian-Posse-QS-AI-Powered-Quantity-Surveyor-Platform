#Requires -Version 5.1
# Shared implementation used by the installers and their regression tests.
function Protect-InstallSecretFile([string]$File) {
    if ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT) {
        $acl = New-Object Security.AccessControl.FileSecurity
        $acl.SetAccessRuleProtection($true, $false)
        $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
        $acl.SetOwner($sid)
        foreach ($principal in @($sid, (New-Object Security.Principal.SecurityIdentifier("S-1-5-18")),
            (New-Object Security.Principal.SecurityIdentifier("S-1-5-32-544")))) {
            $rule = New-Object Security.AccessControl.FileSystemAccessRule($principal, "FullControl", "Allow")
            $acl.AddAccessRule($rule)
        }
        Set-Acl -LiteralPath $File -AclObject $acl -ErrorAction Stop
    }
}

function Write-InstallUtf8([string]$File, [string]$Content, [switch]$Private) {
    $fullPath = [IO.Path]::GetFullPath($File)
    if (Test-Path -LiteralPath $fullPath) {
        $item = Get-Item -LiteralPath $fullPath -Force
        if ($item.IsReadOnly -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Installation file is read-only or a reparse point; no change made."
        }
    }
    $temporary = "$fullPath.$([guid]::NewGuid().ToString('N')).tmp"
    try {
        $handle = [IO.File]::Open($temporary, "CreateNew", "Write", "None")
        $handle.Dispose()
        if ($Private) { Protect-InstallSecretFile $temporary }
        [IO.File]::WriteAllText($temporary, $Content, (New-Object Text.UTF8Encoding($false)))
        if (Test-Path -LiteralPath $fullPath) {
            [IO.File]::Replace($temporary, $fullPath, [NullString]::Value)
        } else {
            [IO.File]::Move($temporary, $fullPath)
        }
        if ($Private) { Protect-InstallSecretFile $fullPath }
    } finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force }
    }
}

function Get-InstallEnv([string]$File, [string]$Key) {
    if (-not (Test-Path -LiteralPath $File)) { return "" }
    $text = [IO.File]::ReadAllText([IO.Path]::GetFullPath($File))
    $matchesForKey = [regex]::Matches($text, "(?m)^$([regex]::Escape($Key))=([^\r\n]*)")
    if ($matchesForKey.Count -gt 1) { throw "Duplicate configuration key: $Key. Resolve it before installation." }
    if ($matchesForKey.Count -eq 0) { return "" }
    $value = $matchesForKey[0].Groups[1].Value.Trim()
    if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or
        ($value.StartsWith("'") -and $value.EndsWith("'")))) {
        return $value.Substring(1, $value.Length - 2)
    }
    return $value
}

function Set-InstallEnv([string]$File, [string]$Key, [string]$Value) {
    if ($Key -notmatch '^[A-Z][A-Z0-9_]*$' -or $Value -match '[\r\n\0]') {
        throw "Invalid single-line configuration setting."
    }
    $text = ""
    if (Test-Path -LiteralPath $File) { $text = [IO.File]::ReadAllText([IO.Path]::GetFullPath($File)) }
    $pattern = "(?m)^$([regex]::Escape($Key))=[^\r\n]*"
    if ([regex]::Matches($text, $pattern).Count -gt 1) { throw "Duplicate configuration key: $Key." }
    # MatchEvaluator preserves literal dollar signs and backslashes in values.
    $replacement = "$Key=$Value"
    if ([regex]::IsMatch($text, $pattern)) {
        $text = [regex]::Replace($text, $pattern, [Text.RegularExpressions.MatchEvaluator]{ param($match) $replacement })
    } else {
        if ($text.Length -gt 0 -and -not $text.EndsWith("`n")) { $text += "`r`n" }
        $text += "$replacement`r`n"
    }
    Write-InstallUtf8 $File $text -Private
}

function Protect-InstallOutput([string]$Text) {
    # Redact the entire URL, including credentials and query-string parameters.
    return [regex]::Replace($Text, '(?i)postgres(?:ql)?://[^\s''"<>]+', '[database URL redacted]')
}

function Invoke-InstallNative {
    param([string]$FilePath, [string[]]$Arguments = @(), [string]$Label = "Command", [switch]$Capture)
    $savedPreference = $ErrorActionPreference
    try {
        # Native stderr must not become a terminating NativeCommandError on PS 5.1.
        $ErrorActionPreference = "Continue"
        if (-not (Get-Command $FilePath -ErrorAction SilentlyContinue)) { throw "$Label executable is unavailable." }
        $output = @(& $FilePath @Arguments 2>&1)
        $code = $LASTEXITCODE
    } finally { $ErrorActionPreference = $savedPreference }
    if ($code -ne 0 -or $null -eq $code) { throw "$Label failed (exit code $code). Installation stopped." }
    $safeOutput = @($output | ForEach-Object { Protect-InstallOutput ([string]$_) })
    if ($Capture) { return ($safeOutput -join "`n").Trim() }
    $safeOutput | ForEach-Object { Write-Host $_ }
}

function Get-InstallPort([string]$Value, [string]$Name = "PORT") {
    $number = 0
    if ($Value -notmatch '^\d{1,5}$' -or -not [int]::TryParse($Value, [ref]$number) -or
        $number -lt 1 -or $number -gt 65535) { throw "$Name must be an integer from 1 through 65535." }
    return $number
}

function Assert-InstallWindows {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw "This installer requires Windows." }
    if (-not [Environment]::Is64BitProcess -or $env:PROCESSOR_ARCHITECTURE -ne "AMD64") {
        throw "This Windows installer requires native x64 PowerShell; ARM64 is not qualified."
    }
}

function Assert-InstallAdministrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw "Run Windows PowerShell as Administrator for package installation or firewall changes."
    }
}

function Test-InstallModel([string]$Model) {
    $models = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 5 -ErrorAction Stop
    $exactName = if ($Model.Contains(":")) { $Model } else { "${Model}:latest" }
    return @($models.models | Where-Object { $_.name -ceq $exactName }).Count -gt 0
}
