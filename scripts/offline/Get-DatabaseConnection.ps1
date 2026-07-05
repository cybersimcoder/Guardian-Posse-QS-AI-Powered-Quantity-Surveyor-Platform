<#
.SYNOPSIS
    Shared module: parse a postgresql:// URL into its connection components.

.DESCRIPTION
    Given a DATABASE_URL string, returns a hashtable:
      Transport  "pipe" | "tcp"
      Host       hostname or "." for named-pipe
      Port       port string (always "5432" when absent from the URL)

    This is the single source of truth for URL parsing used by both
    start-windows.ps1 and the pure unit tests so the two cannot drift.

    No external calls are made; the function is purely string manipulation
    and can be tested on any platform with PowerShell 5.1+ or pwsh.
#>

function Get-DatabaseConnection {
    param(
        [Parameter(Mandatory)][string]$DbUrl
    )

    # Strip the scheme (postgresql:// or postgres://).
    $authority = $DbUrl -replace '^(postgresql|postgres)://', ''
    # Drop the path (/dbname) and any query string (?...).
    $authority = $authority -replace '/.*$', ''
    # Drop any userinfo (user:pass@).
    $authority = $authority -replace '^[^@]+@', ''

    if ($authority -eq '.') {
        return @{ Transport = 'pipe'; Host = '.'; Port = '' }
    } else {
        if ($authority -match '^(.+):(\d+)$') {
            return @{ Transport = 'tcp'; Host = $Matches[1]; Port = $Matches[2] }
        } else {
            return @{ Transport = 'tcp'; Host = $authority; Port = '5432' }
        }
    }
}
