type CustomerInputs = Record<string, unknown>;
type CustomerConfiguration = { publishableKey: string; origin: string } | null;

/** Pure browser configuration check. No local identity, managed key rewriting,
 * storage, SDK calls or authority derived from the current host.
 */
export function resolveCustomerReleaseConfig(input: CustomerInputs, currentOrigin: string): CustomerConfiguration {
  if (input.PROD !== true || input.VITE_GP_CUSTOMER_WORKSPACE !== "1" || input.VITE_GP_AUTH_MODE !== "clerk" ||
      input.VITE_GP_CLERK_TRANSPORT !== "direct" ||
      input.VITE_GP_LOCAL_OPERATOR_ACCESS !== undefined || input.VITE_CLERK_PROXY_URL !== undefined) return null;
  try {
    const origin = typeof input.VITE_GP_CUSTOMER_ORIGIN === "string" ? input.VITE_GP_CUSTOMER_ORIGIN : "";
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.origin !== origin || url.port ||
        origin !== currentOrigin || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) ||
        url.hostname.endsWith(".localhost")) return null;
    const key = typeof input.VITE_CLERK_PUBLISHABLE_KEY === "string" ? input.VITE_CLERK_PUBLISHABLE_KEY : "";
    if (!/^pk_live_[A-Za-z0-9+/]+={0,2}$/.test(key)) return null;
    const encoded = key.slice(8), decoded = atob(encoded);
    if (btoa(decoded).replace(/=+$/, "") !== encoded.replace(/=+$/, "") ||
        !/^[a-z0-9.-]+\.[a-z]{2,}\$$/i.test(decoded) ||
        decoded.endsWith(".clerk.accounts.dev$")) return null;
    return { publishableKey: key, origin };
  } catch { return null; }
}
