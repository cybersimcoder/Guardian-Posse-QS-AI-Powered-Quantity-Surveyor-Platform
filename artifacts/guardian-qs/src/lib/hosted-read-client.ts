type Access = { active: boolean; trialActive?: boolean; isAdmin?: boolean };
type Options = {
  apiBase: string;
  email: string;
  getToken: () => Promise<string | null>;
  fetcher?: typeof fetch;
};

/** Explicit Clerk bearer for the access check that runs BEFORE AuthProvider.
 * No session tokens go to external origins and no provider/account is mutated.
 * The email is a compatibility assertion, never the server's identity authority.
 */
export async function getHostedSubscriptionStatus({
  apiBase, email, getToken, fetcher = fetch,
}: Options): Promise<Access> {
  if (apiBase !== "" && !/^\/[A-Za-z0-9_/-]+$/.test(apiBase)) {
    throw new Error("Application API routing is unavailable.");
  }
  if (apiBase.startsWith("//")) throw new Error("Application API routing is unavailable.");
  const token = await getToken();
  if (!token) throw new Error("Your verified sign-in session is unavailable.");
  const response = await fetcher(
    `${apiBase}/api/stripe/subscription-status?email=${encodeURIComponent(email)}`,
    { credentials: "include", headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) throw new Error("Application access could not be verified.");
  const access: unknown = await response.json();
  if (!access || typeof access !== "object" || !("active" in access) ||
      typeof access.active !== "boolean" ||
      ("trialActive" in access && typeof access.trialActive !== "boolean") ||
      ("isAdmin" in access && typeof access.isAdmin !== "boolean")) {
    throw new Error("Application access could not be verified.");
  }
  return access as Access;
}
