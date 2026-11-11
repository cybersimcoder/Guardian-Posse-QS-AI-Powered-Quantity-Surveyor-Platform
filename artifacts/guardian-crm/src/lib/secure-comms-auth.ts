import { getGpAuthState, getGpSessionToken, isClerkAuthEnabled } from "./gp-auth";

type BrowserClerk = {
  user?: { id: string } | null;
  session?: { getToken: () => Promise<string | null> } | null;
};
/** Enrollment uses the cloud identity, not the CRM's exchanged GP JWT.
 * Local platform accounts never become cloud workspace members by email. */
export async function getSecureCommsCloudToken(): Promise<string | null> {
  if (!isClerkAuthEnabled() || !getGpSessionToken()) return null;
  const subject = getGpAuthState().subject;
  const clerk = (window as unknown as { Clerk?: BrowserClerk }).Clerk;
  if (!subject || clerk?.user?.id !== subject || !clerk.session) return null;
  const session = clerk.session;
  const token = await session.getToken();
  if (getGpAuthState().subject !== subject || clerk.user?.id !== subject ||
      clerk.session !== session || !getGpSessionToken()) return null;
  return token;
}
