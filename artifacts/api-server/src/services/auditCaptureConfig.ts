/** Request journaling is active by default. Explicit 0 retains legacy direct delivery. */
export function apiAuditJournalEnabled(): boolean {
  return process.env.GP_API_AUDIT_JOURNAL_ENABLED !== "0";
}
