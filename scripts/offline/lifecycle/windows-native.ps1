# Read-only inventory and per-user control-directory protection. No process termination.
#Requires -Version 5.1
param([ValidateSet("inventory","protect")][string]$Action = "inventory", [string]$Directory)
$ErrorActionPreference = "Stop"
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
if ($Action -eq "protect") {
    $item = Get-Item -LiteralPath $Directory
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "REPARSE_POINT_REFUSED" }
    if ((Get-Acl -LiteralPath $Directory).GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid) {
        throw "FOREIGN_CONTROL_DIRECTORY_OWNER"
    }
    $acl = New-Object Security.AccessControl.DirectorySecurity
    $acl.SetOwner((New-Object Security.Principal.SecurityIdentifier($sid)))
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($principal in @($sid, "S-1-5-18")) {
        $rule = New-Object Security.AccessControl.FileSystemAccessRule(
            (New-Object Security.Principal.SecurityIdentifier($principal)),
            "FullControl", "ContainerInherit,ObjectInherit", "None", "Allow")
        $acl.AddAccessRule($rule)
    }
    Set-Acl -LiteralPath $Directory -AclObject $acl
    exit 0
}
$rows = @(Get-CimInstance Win32_Process | ForEach-Object {
    $owner = Invoke-CimMethod -InputObject $_ -MethodName GetOwnerSid -ErrorAction SilentlyContinue
    [pscustomobject]@{
        pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId
        birth = $(if ($_.CreationDate) { $_.CreationDate.ToUniversalTime().ToString("o") } else { "" })
        executable = $_.ExecutablePath
        sid = $(if ($owner -and $owner.ReturnValue -eq 0) { $owner.Sid } else { "" })
    }
})
$listeners = @(Get-NetTCPConnection -State Listen -ErrorAction Stop |
    Select-Object @{n="port";e={[int]$_.LocalPort}}, @{n="pid";e={[int]$_.OwningProcess}})
[pscustomobject]@{sid=$sid; rows=$rows; listeners=$listeners} | ConvertTo-Json -Depth 5 -Compress
