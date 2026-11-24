#Requires -Version 5.1
# Receives non-secret shortcut metadata on stdin; no shell command interpolation.
$ErrorActionPreference = "Stop"
$inputObject = [Console]::In.ReadToEnd() | ConvertFrom-Json
$shell = New-Object -ComObject WScript.Shell
$file = [string]$inputObject.path
if ([IO.Path]::GetExtension($file) -ne ".lnk") { throw "INVALID_SHORTCUT" }
if ($inputObject.action -eq "create") {
    if (Test-Path -LiteralPath $file) { throw "SHORTCUT_OCCUPIED" }
    # Reserve before COM save; never replace a pre-existing shortcut.
    $reserved = [IO.File]::Open($file, "CreateNew", "Write", "None")
    $reserved.Dispose()
    $link = $shell.CreateShortcut($file)
    $link.TargetPath = $inputObject.target
    $link.Arguments = $inputObject.arguments
    $link.WorkingDirectory = $inputObject.cwd
    $link.Description = "Guardian Posse - installed local tools and QuickStart"
    $link.Save()
}
if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "SHORTCUT_MISSING" }
if ((Get-Item -LiteralPath $file).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "REPARSE_POINT_REFUSED" }
$current = $shell.CreateShortcut($file)
if ($current.TargetPath -ine $inputObject.target -or $current.Arguments -cne $inputObject.arguments -or
    $current.WorkingDirectory -ine $inputObject.cwd) { throw "SHORTCUT_BINDING_CHANGED" }
if ($inputObject.action -eq "remove") { Remove-Item -LiteralPath $file }
elseif ($inputObject.action -notin @("create","verify")) { throw "INVALID_ACTION" }
