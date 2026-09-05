export type FpeProjectAccess = {
  projectId: number;
  ownerEmail: string | null;
  tenantId: string;
};

/** FPE ownership follows the existing project owner-or-admin convention. */
export function canMutateFpeProject(
  actorEmail: string,
  actorIsAdmin: boolean,
  ownerEmail: string | null,
): boolean {
  return actorIsAdmin || (ownerEmail !== null && ownerEmail === actorEmail);
}

export function fpeTenantScope(projectId: number, ownerEmail: string | null): string {
  // The bridge hashes this value; no tenant identity is written to the ledger.
  return ownerEmail ?? `fpe-unowned-project-${projectId}`;
}