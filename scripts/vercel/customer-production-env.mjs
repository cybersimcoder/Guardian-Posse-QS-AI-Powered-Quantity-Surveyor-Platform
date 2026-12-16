// No environment reads, children or credentials at module scope.
export function selectCustomerProductionEnvironment(environment) {
  const env = { ...environment };
  const names = ["GP_QS_PRODUCTION_HOSTED_ACCOUNT", "GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY",
    "GP_QS_PRODUCTION_CLERK_ISSUER", "GP_QS_PRODUCTION_ORIGIN"];
  const [enabled, key, issuer, origin] = names.map(name => env[name]);
  for (const name of names) delete env[name];
  // Dedicated backend inputs must not be inherited by frontend/preparation
  // children, even when frontend production mode is disabled.
  for (const name of Object.keys(env)) if (name.startsWith("GP_CUSTOMER_")) delete env[name];
  const refuse = () => { throw new Error("Scoped production account configuration refused"); };
  if (enabled === undefined || enabled === "0") {
    if ([key, issuer, origin].some(value => value !== undefined)) refuse();
    return { env };
  }
  if (enabled !== "1" || env.VERCEL_ENV !== "production" ||
      env.GP_QS_PREVIEW_HOSTED_ACCOUNT === "1" ||
      env.GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY !== undefined) refuse();
  try {
    const frontend = new URL(issuer);
    const site = new URL(origin);
    if (frontend.protocol !== "https:" || frontend.origin !== issuer || frontend.port ||
        site.protocol !== "https:" || site.origin !== origin || site.port ||
        !frontend.hostname.includes(".") || !site.hostname.includes(".") ||
        !/[a-z]$/i.test(site.hostname) || !/[a-z]$/i.test(frontend.hostname) ||
        site.hostname.endsWith(".localhost") || frontend.hostname.endsWith(".localhost") ||
        frontend.hostname.endsWith(".clerk.accounts.dev")) refuse();
    if (typeof key !== "string" || !/^pk_live_[A-Za-z0-9+/]+={0,2}$/.test(key)) refuse();
    const encoded = key.slice(8), decoded = Buffer.from(encoded, "base64");
    if (decoded.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "") ||
        decoded.toString("utf8") !== `${frontend.hostname}$`) refuse();
  } catch { refuse(); }
  // No inherited Vite identity setting can silently select a different build.
  for (const name of ["VITE_GP_AUTH_MODE", "VITE_GP_CLERK_TRANSPORT",
    "VITE_CLERK_PUBLISHABLE_KEY", "VITE_CLERK_PROXY_URL",
    "VITE_GP_CUSTOMER_WORKSPACE", "VITE_GP_CUSTOMER_ORIGIN"]) {
    if (env[name] !== undefined) refuse();
  }
  return { env, frontend: Object.freeze({
    VITE_GP_AUTH_MODE: "clerk",
    VITE_GP_CLERK_TRANSPORT: "direct",
    VITE_CLERK_PUBLISHABLE_KEY: key,
    VITE_GP_CUSTOMER_WORKSPACE: "1",
    VITE_GP_CUSTOMER_ORIGIN: origin,
  }) };
}
