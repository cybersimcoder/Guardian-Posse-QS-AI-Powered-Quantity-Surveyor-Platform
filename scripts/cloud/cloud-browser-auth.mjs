import fs from "node:fs";
import path from "node:path";

/** Deliberately independent of hosted/Hub settings inherited by the build host. */
export const cloudBrowserEnvironment = Object.freeze({
  VITE_GP_AUTH_MODE: "local",
  VITE_GP_CLOUD_LOCAL_AUTH: "password",
  VITE_GP_LOCAL_OPERATOR_ACCESS: "",
  VITE_GP_CUSTOMER_WORKSPACE: "0",
  VITE_GP_MULTI_APP_PRODUCTION_AUTH: "0",
  VITE_CLERK_PUBLISHABLE_KEY: "",
  VITE_CLERK_PROXY_URL: "",
  VITE_GP_CLERK_TRANSPORT: "",
  VITE_POSTHOG_KEY: "",
});

export function cloudBrowserBuildEnvironment(inherited = process.env, extra = {}) {
  const env = { ...inherited, ...extra, ...cloudBrowserEnvironment };
  // The canonical production selector distinguishes absent fields from empty
  // strings. Empty hosted selectors are invalid, not a way to disable them.
  delete env.VITE_GP_MULTI_APP_ORIGIN;
  delete env.VITE_GP_MULTI_APP_CLERK_ISSUER;
  return env;
}

export function writeCloudBrowserPolicy(directory) {
  fs.writeFileSync(path.join(directory, "cloud-browser-auth-policy.json"), JSON.stringify({
    schema: "gp.cloud-browser-auth-policy.v1",
    identityMode: "local-password",
    serverIdentityReadbackRequired: true,
    loginFreeOperatorAccess: false,
    hostedClerkRequired: false,
    runtimeIdentityOverride: false,
    cloudOwnedRecordAccessGranted: false,
  }, null, 2) + "\n", { flag: "wx" });
}
