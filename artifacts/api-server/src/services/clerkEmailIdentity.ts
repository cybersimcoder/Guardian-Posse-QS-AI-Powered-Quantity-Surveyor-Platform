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
  const primary = user.emailAddresses.find(address => address.id === user.primaryEmailAddressId);
  // A secondary address can carry an admin identity, but only when Clerk has
  // verified ownership. Never promote an unverified address on the account.
  const admin = user.emailAddresses.find(address =>
    address.verification?.status === "verified" && isAdminEmail(address.emailAddress));
  return {
    email: admin?.emailAddress ?? primary?.emailAddress ?? null,
    isAdmin: !!admin,
  };
}