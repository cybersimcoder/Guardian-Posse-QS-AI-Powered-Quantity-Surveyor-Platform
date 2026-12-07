<#
.SYNOPSIS
    Shared module: derive the correct DATABASE_URL from transport-detection results.

.DESCRIPTION
    Given the boolean results of pg_isready probes, returns the canonical
    postgresql:// URL for the detected transport.  This function is the single
    source of truth for DATABASE_URL construction; it is dot-sourced by both
    install-windows.ps1 and the pure unit tests so the two cannot drift.

    Detection priority (mirrors install-windows.ps1):
      1. TCP reachable on localhost:5432  → postgresql://localhost:5432/<db>
      2. Named pipe reachable (host=.)    → postgresql://./<db>
      3. Neither confirmed               → TCP URL (fallback, with a caller warning)

    The pg_isready probes are the caller's responsibility; this function only
    builds the URL string given the probe results.  That separation is what
    makes the function purely testable without a real PostgreSQL instance.
#>

function Get-DatabaseUrl {
    param(
        [Parameter(Mandatory)][string]$DbName,
        [Parameter(Mandatory)][bool]$TcpReachable,
        [Parameter(Mandatory)][bool]$PipeReachable
    )

    if ($TcpReachable) {
        return "postgresql://localhost:5432/$DbName"
    } elseif ($PipeReachable) {
        # "." is the libpq host value that selects the Windows Named Pipe
        # transport.  One leading slash in the path gives dbname="$DbName"
        # (not "/dbname" which double-slash would produce).
        return "postgresql://./$DbName"
    } else {
        return "postgresql://localhost:5432/$DbName"
    }
}
