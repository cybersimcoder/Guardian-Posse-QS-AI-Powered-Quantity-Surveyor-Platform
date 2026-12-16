import { selectCustomerProductionEnvironment } from "./customer-production-env.mjs";

const PREFIX = "GP_QS_MULTI_APP_PRODUCTION_";
const INPUTS = ["HOSTED_ACCOUNT", "CLERK_PUBLISHABLE_KEY", "CLERK_ISSUER", "ORIGIN"]
  .map(name => PREFIX + name);
const BROWSER_PREFIX = "VITE_GP_MULTI_APP_";

/** Pure, default-off frontend selection. This never activates the customer API,
 * selects the customer workspace, reads process environment or starts children.
 * The existing customer selector remains the independent customer-only path.
 */
export function selectMultiAppProductionEnvironment(environment) {
  const env = { ...environment };
  const scoped = Object.keys(env).filter(name => name.startsWith(PREFIX));
  const [enabled, key, issuer, origin] = INPUTS.map(name => env[name]);
  for (const name of scoped) delete env[name];
  const refuse = () => { throw new Error("Multi-app production sign-in configuration refused"); };
  if (scoped.some(name => !INPUTS.includes(name)) ||
      Object.keys(env).some(name => name.startsWith(BROWSER_PREFIX))) refuse();
  if (enabled === undefined || enabled === "0") {
    if ([key, issuer, origin].some(value => value !== undefined)) refuse();
    return { env };
  }
  if (enabled !== "1" || env.VERCEL !== "1" || env.VERCEL_ENV !== "production" ||
      Object.keys(env).some(name => name.startsWith("GP_QS_PRODUCTION_")) ||
      env.GP_AUTH_MODE !== undefined || env.GP_LOCAL_OPERATOR_ACCESS !== undefined ||
      env.VITE_GP_LOCAL_OPERATOR_ACCESS !== undefined) refuse();
  try {
    // Reuse the existing live-key/issuer/canonical-HTTPS and conflicting-Vite
    // checks without returning its customer-workspace selection.
    const checked = selectCustomerProductionEnvironment({
      ...env,
      GP_QS_PRODUCTION_HOSTED_ACCOUNT: "1",
      GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY: key,
      GP_QS_PRODUCTION_CLERK_ISSUER: issuer,
      GP_QS_PRODUCTION_ORIGIN: origin,
    });
    const dns = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
    if (!dns.test(new URL(origin).hostname) || !dns.test(new URL(issuer).hostname)) refuse();
    return { env: checked.env, frontend: Object.freeze({
      VITE_GP_AUTH_MODE: "clerk",
      VITE_GP_CLERK_TRANSPORT: "direct",
      VITE_CLERK_PUBLISHABLE_KEY: key,
      VITE_GP_MULTI_APP_PRODUCTION_AUTH: "1",
      VITE_GP_MULTI_APP_ORIGIN: origin,
      VITE_GP_MULTI_APP_CLERK_ISSUER: issuer,
    }) };
  } catch { return refuse(); }
}
