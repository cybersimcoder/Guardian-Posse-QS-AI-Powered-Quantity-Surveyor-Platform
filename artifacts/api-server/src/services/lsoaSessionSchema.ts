// Existing Hub installations need additive upgrades, not CREATE IF NOT EXISTS alone.
export const LSOA_SESSION_UPGRADE_SQL = `
ALTER TABLE lsoa_sessions ADD COLUMN IF NOT EXISTS os TEXT;
ALTER TABLE lsoa_sessions ADD COLUMN IF NOT EXISTS agent_ip TEXT;
ALTER TABLE lsoa_sessions ADD COLUMN IF NOT EXISTS qualification_hash TEXT;
`;

// Resolves the required relation/column names without reading any session records.
export const LSOA_CONNECTION_CHECK_SQL = `
SELECT s.session_id, s.os, s.agent_ip, s.qualification_hash, c.credential_hash
FROM lsoa_sessions s
LEFT JOIN lsoa_session_relay_credentials c ON FALSE
LIMIT 0
`;

export function isLsoaStorageFailure(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    ["42703", "42P01", "3F000", "08006", "ECONNREFUSED", "42501"].includes(String(error.code));
}
