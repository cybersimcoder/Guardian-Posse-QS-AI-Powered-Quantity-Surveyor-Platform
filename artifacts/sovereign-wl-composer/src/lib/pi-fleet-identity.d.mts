export function fleetIdentitySubject(token: string | null): string | null;
export function sameFleetIdentity(
  requestIdentity: { subject: string | null; token: string | null } | null,
  currentIdentity: { subject: string | null; token: string | null } | null,
): boolean;