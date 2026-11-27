#Requires -Version 5.1
# Real shared helpers, synthetic temporary files only. No host installation.
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $ScriptDir "Get-DatabaseUrl.ps1")
. (Join-Path $ScriptDir "windows-install-common.ps1")
$script:passed = 0
$script:failed = 0

function Case([string]$Name, [scriptblock]$Body) {
    try { & $Body; $script:passed++; Write-Host "PASS $Name" }
    catch { $script:failed++; Write-Host "FAIL ${Name}: $_" }
}
function Assert([bool]$Condition, [string]$Message = "Assertion failed") {
    if (-not $Condition) { throw $Message }
}
function Refuses([scriptblock]$Body) {
    $refused = $false
    try { & $Body | Out-Null } catch { $refused = $true }
    Assert $refused "Expected operation to be refused"
}

# SYNC-MARKER-BEGIN: set-env-var-win
function Set-EnvVarInFile([string]$File, [string]$Key, [string]$Value) {
    Set-InstallEnv $File $Key $Value
}
# SYNC-MARKER-END: set-env-var-win

$temp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $temp | Out-Null
try {
    Case "TCP URL has an explicit role" {
        Assert ((Get-DatabaseUrl "guardian_posse_local" $true) -eq "postgresql://postgres@localhost:5432/guardian_posse_local")
    }
    Case "Role is URL encoded" {
        Assert ((Get-DatabaseUrl -DbName "gp" -TcpReachable $true -DbUser 'user@name') -eq "postgresql://user%40name@localhost:5432/gp")
    }
    Case "Pipe-only and unavailable TCP fail closed" {
        Refuses { Get-DatabaseUrl "gp" $false $true }
        Refuses { Get-DatabaseUrl "gp" $false $false }
    }
    Case "Database identifiers reject injection and paths" {
        Refuses { Get-DatabaseUrl 'gp;DROP DATABASE x' $true }
        Refuses { Get-DatabaseUrl 'gp/x' $true }
    }
    Case "Update followed by append preserves distinct lines and Unicode" {
        $file = Join-Path $temp "newlines.env"
        Write-InstallUtf8 $file "NOTE=Guardian Posse $([char]0x2122)`r`nPORT=8080"
        Set-EnvVarInFile $file "PORT" "9090"
        Set-EnvVarInFile $file "NODE_ROLE" "hub"
        Assert ((Get-InstallEnv $file "PORT") -eq "9090")
        Assert ((Get-InstallEnv $file "NODE_ROLE") -eq "hub")
        Assert ((Get-InstallEnv $file "NOTE") -eq "Guardian Posse $([char]0x2122)")
    }
    Case "Values containing dollar regex tokens are literal" {
        $file = Join-Path $temp "literal.env"
        Set-InstallEnv $file "VALUE" "old"
        Set-InstallEnv $file "VALUE" 'abc$1${name}\path'
        Assert ((Get-InstallEnv $file "VALUE") -ceq 'abc$1${name}\path')
    }
    Case "Quoted values and CRLF parse without trailing quotes" {
        $file = Join-Path $temp "quotes.env"
        Write-InstallUtf8 $file "NODE_ROLE=`"hub`"`r`nEMPTY=`"`"`r`nPORT=9090`r`n"
        Assert ((Get-InstallEnv $file "NODE_ROLE") -eq "hub")
        Assert ((Get-InstallEnv $file "EMPTY") -eq "")
        Assert ((Get-InstallEnv $file "PORT") -eq "9090")
    }
    Case "Duplicates and multiline values are refused without writes" {
        $file = Join-Path $temp "duplicate.env"
        $original = "PORT=8080`nPORT=9090"
        Write-InstallUtf8 $file $original
        Refuses { Get-InstallEnv $file "PORT" }
        Refuses { Set-InstallEnv $file "PORT" "8081" }
        Refuses { Set-InstallEnv $file "KEY" "abc`nINJECT=bad" }
        Assert ([IO.File]::ReadAllText($file) -ceq $original)
    }
    Case "Empty files accept a first setting" {
        $file = Join-Path $temp "empty.env"
        Write-InstallUtf8 $file ""
        Set-InstallEnv $file "NODE_ROLE" "hub"
        Assert ((Get-InstallEnv $file "NODE_ROLE") -eq "hub")
    }
    Case "Read-only files fail without changing bytes" {
        $file = Join-Path $temp "readonly.env"
        Write-InstallUtf8 $file "PORT=8080"
        (Get-Item $file).IsReadOnly = $true
        try { Refuses { Set-InstallEnv $file "PORT" "9090" }; Assert ([IO.File]::ReadAllText($file) -eq "PORT=8080") }
        finally { (Get-Item $file).IsReadOnly = $false }
    }
    Case "Writer emits BOM-free UTF8 readable by Node" {
        $file = Join-Path $temp "config.json"
        Write-InstallUtf8 $file '{"synthetic":true}'
        $bytes = [IO.File]::ReadAllBytes($file)
        Assert ($bytes[0] -eq 123)
        Invoke-InstallNative "node" @("-e", "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'))", $file) "JSON roundtrip"
    }
    Case "Native failures throw on both Windows PowerShell and Core" {
        Refuses { Invoke-InstallNative "node" @("-e", "process.exit(19)") "Synthetic failure" }
        Refuses { Invoke-InstallNative "gp-intentionally-missing-command" @() "Missing executable" }
        $result = Invoke-InstallNative "node" @("-e", "process.stdout.write('ok')") "Success" -Capture
        Assert ($result -eq "ok")
    }
    Case "Database URL credentials and query parameters are withheld" {
        $redacted = Protect-InstallOutput 'error postgresql://user:synthetic-password@db/gp?token=synthetic-token'
        Assert ($redacted -notmatch 'synthetic-password|synthetic-token|user:')
    }
    Case "Port range rejects invalid and multiline values" {
        Assert ((Get-InstallPort "65535") -eq 65535)
        foreach ($value in @("0", "65536", "abc", "-1", "8080`nKEY=bad")) { Refuses { Get-InstallPort $value } }
    }
    Case "Model readiness distinguishes exact tags from a matching family" {
        function Invoke-RestMethod {
            return [pscustomobject]@{ models=@([pscustomobject]@{ name="fixture:small" }) }
        }
        Assert (Test-InstallModel "fixture:small")
        Assert (-not (Test-InstallModel "fixture:large"))
        Assert (-not (Test-InstallModel "fixture"))
    }
    Case "No temporary write files remain" { Assert (@(Get-ChildItem $temp -Filter "*.tmp").Count -eq 0) }
    Case "Installer source parses when PowerShell 5.1 reads UTF8 source as ANSI" {
        foreach ($name in @("install-windows.ps1", "install-windows-hub.ps1", "windows-install-common.ps1")) {
            $bytes = [IO.File]::ReadAllBytes((Join-Path $ScriptDir $name))
            $ansi = [Text.Encoding]::GetEncoding(1252).GetString($bytes)
            $tokens = $null
            $errors = $null
            [void][Management.Automation.Language.Parser]::ParseInput($ansi, [ref]$tokens, [ref]$errors)
            Assert ($errors.Count -eq 0) "ANSI parser errors in $name"
        }
    }
} finally { Remove-Item -LiteralPath $temp -Recurse -Force }
Write-Host "$script:passed passed; $script:failed failed"
if ($script:failed -gt 0) { exit 1 }
