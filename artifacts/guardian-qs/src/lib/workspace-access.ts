/** Combine existing entitlement sources; this does not grant API permissions. */
export async function loadWorkspaceAccess(baseUrl: string, email: string, signal?: AbortSignal) {
  if (!email.trim()) return { active: false, trialActive: false };
  async function read(path: string): Promise<Record<string, unknown> | null> {
    try {
      const response = await fetch(`${baseUrl}/api/${path}?email=${encodeURIComponent(email)}`, {
        credentials: "include", signal, cache: "no-store",
      });
      if (!response.ok) return null;
      const value: unknown = await response.json();
      return value && typeof value === "object" && !Array.isArray(value)
        ? value as Record<string, unknown> : null;
    } catch {
      return null;
    }
  }
  const [subscription, trial] = await Promise.all([
    read("stripe/subscription-status"), read("auth/trial-status"),
  ]);
  // A cancelled identity's result must never become the next identity's access.
  signal?.throwIfAborted();
  return { active: subscription?.active === true, trialActive: trial?.trialActive === true };
}
