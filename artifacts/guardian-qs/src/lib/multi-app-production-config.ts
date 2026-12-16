type Inputs = Record<string, unknown>;
type Result = { enabled: boolean; error: string | null };

/** Validate the opt-in full-interface production identity before rendering
 * Clerk. These are configuration consistency checks, not proof of DNS, TLS,
 * Clerk instance ownership, authentication or application permissions.
 */
export function resolveMultiAppProductionConfig(input: Inputs, currentOrigin: string): Result {
  const enabled = input.VITE_GP_MULTI_APP_PRODUCTION_AUTH;
  const unavailable = (): Result => ({
    enabled: true, error: "Production sign-in configuration is unavailable.",
  });
  if (enabled === undefined || enabled === "0") {
    if (input.VITE_GP_MULTI_APP_ORIGIN !== undefined ||
        input.VITE_GP_MULTI_APP_CLERK_ISSUER !== undefined) return unavailable();
    return { enabled: false, error: null };
  }
  if (enabled !== "1" || input.PROD !== true || input.DEV !== false ||
      input.VITE_GP_AUTH_MODE !== "clerk" || input.VITE_GP_CLERK_TRANSPORT !== "direct" ||
      input.VITE_GP_LOCAL_OPERATOR_ACCESS !== undefined || input.VITE_CLERK_PROXY_URL !== undefined ||
      input.VITE_GP_CUSTOMER_WORKSPACE !== undefined || input.VITE_GP_CUSTOMER_ORIGIN !== undefined) {
    return unavailable();
  }
  try {
    const origin = input.VITE_GP_MULTI_APP_ORIGIN;
    const issuer = input.VITE_GP_MULTI_APP_CLERK_ISSUER;
    const key = input.VITE_CLERK_PUBLISHABLE_KEY;
    if (typeof origin !== "string" || typeof issuer !== "string" || typeof key !== "string") {
      return unavailable();
    }
    const site = new URL(origin), instance = new URL(issuer);
    const dns = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
    if (site.protocol !== "https:" || instance.protocol !== "https:" ||
        site.origin !== origin || instance.origin !== issuer || site.port || instance.port ||
        origin !== currentOrigin || !dns.test(site.hostname) || !dns.test(instance.hostname) ||
        !/[a-z]$/i.test(site.hostname) || !/[a-z]$/i.test(instance.hostname) ||
        site.hostname.endsWith(".localhost") || instance.hostname.endsWith(".localhost") ||
        instance.hostname.endsWith(".clerk.accounts.dev") ||
        !/^pk_live_[A-Za-z0-9+/]+={0,2}$/.test(key)) return unavailable();
    const encoded = key.slice(8), decoded = atob(encoded);
    if (btoa(decoded).replace(/=+$/, "") !== encoded.replace(/=+$/, "") ||
        decoded !== `${instance.hostname}$`) return unavailable();
    return { enabled: true, error: null };
  } catch { return unavailable(); }
}
