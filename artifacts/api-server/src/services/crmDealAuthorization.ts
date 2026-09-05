/**
 * Authorization for CRM deals is resource based.  The tenant is the immutable
 * owner recorded on the deal, never a request field or the requesting user.
 */
export function authorizeCrmDealMutation(params: {
  actorEmail: string | undefined;
  isAdmin: boolean;
  dealOwnerEmail: string | null;
}): { allowed: true; tenantId: string } | { allowed: false } {
  const owner = params.dealOwnerEmail?.trim().toLowerCase() ?? null;
  const actor = params.actorEmail?.trim().toLowerCase() ?? "";
  if (!owner) {
    // Legacy unowned deals are deliberately admin-only. Assigning a tenant
    // from the caller would allow a tenant-takeover on first mutation.
    return params.isAdmin
      ? { allowed: true, tenantId: "guardian-crm/legacy-unassigned" }
      : { allowed: false };
  }
  if (params.isAdmin || (actor !== "" && actor === owner)) {
    return { allowed: true, tenantId: `guardian-crm/tenant/${owner}` };
  }
  return { allowed: false };
}