<#
.SYNOPSIS
    Shared module: derive the correct DATABASE_URL from transport-detection results.

.DESCRIPTION
    Given the result of the localhost TCP readiness probe, returns an explicit
    PostgreSQL role and TCP URL. This function is the single
    source of truth for DATABASE_URL construction; it is dot-sourced by both
    install-windows.ps1 and the pure unit tests so the two cannot drift.

    PostgreSQL on Windows does not support the former host=. named-pipe
    assumption. A failed TCP probe stops derivation instead of inventing a URL.
    Authentication is checked separately against the exact application target.

    The pg_isready probes are the caller's responsibility; this function only
    builds the URL string given the probe results.  That separation is what
    makes the function purely testable without a real PostgreSQL instance.
#>

function Get-DatabaseUrl {
    param(
        [Parameter(Mandatory)][string]$DbName,
        [Parameter(Mandatory)][bool]$TcpReachable,
        [bool]$PipeReachable = $false,
        [string]$DbUser = "postgres"
    )

    if (-not $TcpReachable) { throw "Local PostgreSQL TCP readiness failed; use a verified explicit database URL." }
    if ($DbName -notmatch '^[a-zA-Z_][a-zA-Z0-9_]{0,62}$' -or [string]::IsNullOrWhiteSpace($DbUser)) {
        throw "Invalid database name or role."
    }
    return "postgresql://$([uri]::EscapeDataString($DbUser))@localhost:5432/$DbName"
}
