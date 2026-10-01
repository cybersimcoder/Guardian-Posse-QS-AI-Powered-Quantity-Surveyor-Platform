import { isAdminEmail } from "@workspace/admin-emails";

type ClerkEmail = {
  id: string;
  emailAddress: string;
  verification?: { status?: string } | null;
};

export function resolveClerkEmailIdentity(user: {
  primaryEmailAddressId: string | null;
  emailAddresses: ClerkEmail[];
}): { email: string | null; isAdmin: boolean } {
  const verifiedAddresses = user.emailAddresses.filter(address =>
    address.verification?.status === "verified" && address.emailAddress.trim().length > 0);
  // A verified secondary admin address retains the existing admin preference.
  // All other API identities must also be proven by Clerk; never use an
  // unverified primary/secondary address as an owner-scoped email.
  const admin = verifiedAddresses.find(address => isAdminEmail(address.emailAddress));
  const primary = verifiedAddresses.find(address => address.id === user.primaryEmailAddressId);
  const resolved = admin ?? primary ?? verifiedAddresses[0];
  return {
    email: resolved?.emailAddress ?? null,
    isAdmin: !!admin,
  };
}