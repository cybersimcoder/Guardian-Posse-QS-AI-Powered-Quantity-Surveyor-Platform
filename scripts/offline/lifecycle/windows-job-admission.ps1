# Dot-sourced by the managed launcher and its isolated PowerShell jobs.
# Returns false only for this session's authenticated stop marker.
function Test-ManagedJobAdmission {
    if ($env:GP_WINDOWS_MANAGED_SESSION -ne "1") { return $true }
    if (-not $env:GP_WINDOWS_STOP_FILE -or $env:GP_WINDOWS_CONTROL_TOKEN -notmatch '^[a-f0-9]{64}$') {
        throw "MANAGED_SESSION_BINDING_MISSING"
    }
    if (-not (Test-Path -LiteralPath $env:GP_WINDOWS_STOP_FILE)) { return $true }
    $item = Get-Item -LiteralPath $env:GP_WINDOWS_STOP_FILE -Force
    if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "UNSAFE_STOP_MARKER"
    }
    if ([IO.File]::ReadAllText($env:GP_WINDOWS_STOP_FILE) -cne $env:GP_WINDOWS_CONTROL_TOKEN) {
        throw "STOP_MARKER_BINDING_CHANGED"
    }
    return $false
}
