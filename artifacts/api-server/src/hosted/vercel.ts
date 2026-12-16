import type { RequestHandler } from "express";
import { canonicalHostedOrigins } from "./origin-policy.js";
export { canonicalHostedOrigins } from "./origin-policy.js";

export type HostedGovernorConfiguration = Readonly<{ origins: readonly string[]; artifactDigest: string }>;
type Selection =
  | { ok: true; configuration: HostedGovernorConfiguration }
  | { ok: false; reason: string };

// Presence/configuration selection only: not issuer, database, HSM or custody
// validation. Secrets never enter this return value, diagnostics or cache key.
export function readHostedConfiguration(
  env: NodeJS.ProcessEnv, nodeMajor = Number(process.versions.node.split(".")[0]),
): Selection {
  if (!env.GP_HOSTED_GOVERNOR_ENABLED || env.GP_HOSTED_GOVERNOR_ENABLED === "0")
    return { ok: false, reason: "hosted_governor_disabled" };
  if (env.GP_HOSTED_GOVERNOR_ENABLED !== "1" || nodeMajor !== 22)
    return { ok: false, reason: "hosted_governor_configuration_invalid" };
  if ((env.GP_AUTH_MODE && env.GP_AUTH_MODE !== "cloud") ||
      env.GP_LOCAL_OPERATOR_ACCESS || env.SPIDERCLAW_LOCAL_COMMANDS ||
      env.EPHEMERAL_DATABASE_TESTS || env.GOVERNANCE_TEST_SIGNING_KEY ||
      (env.AUDIT_KEY_AUTHORITY && env.AUDIT_KEY_AUTHORITY !== "local") ||
      (env.AUDIT_HMAC_ALG && !["sha256", "sha384", "sha512"].includes(env.AUDIT_HMAC_ALG)) ||
      (env.AUDIT_REQUIRE_PQC && !["0", "1"].includes(env.AUDIT_REQUIRE_PQC)))
    return { ok: false, reason: "hosted_governor_profile_unsupported" };
  const required = ["SESSION_SECRET", "CLERK_SECRET_KEY", "CLERK_PUBLISHABLE_KEY",
    "DATABASE_URL", "AUDIT_SIGNING_KEY"];
  if (env.AUDIT_REQUIRE_PQC === "1") required.push("AUDIT_PQC_PUBLIC_KEY", "AUDIT_PQC_SECRET_KEY");
  if (required.some(name => !env[name]?.trim()))
    return { ok: false, reason: "hosted_governor_configuration_missing" };
  const origins = canonicalHostedOrigins(env.GP_HOSTED_GOVERNOR_ORIGINS);
  if (!origins) return { ok: false, reason: "hosted_governor_origins_invalid" };
  const artifactDigest = env.GP_HOSTED_GOVERNOR_ARTIFACT_DIGEST;
  if (!artifactDigest || !/^[a-f0-9]{64}$/.test(artifactDigest))
    return { ok: false, reason: "hosted_governor_artifact_pin_missing" };
  return { ok: true, configuration: Object.freeze({ origins: Object.freeze(origins), artifactDigest }) };
}

type Loader = (configuration: HostedGovernorConfiguration) => Promise<RequestHandler>;
export function createHostedHandler(
  load: Loader = async configuration => {
    const { loadCodecArtifactBinding } = await import("./codec-artifact-binding.js");
    const binding = loadCodecArtifactBinding(import.meta.url, configuration.artifactDigest);
    const { createGovernorApp } = await import("./governor-app.js");
    return createGovernorApp(configuration, undefined, binding);
  },
  environment: () => NodeJS.ProcessEnv = () => process.env,
): RequestHandler {
  let application: Promise<RequestHandler> | undefined;
  let selectedOrigins: string | undefined;
  return async (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    const selection = readHostedConfiguration(environment());
    if (!selection.ok) { res.status(503).json({ ok: false, error: selection.reason }); return; }
    const identity = JSON.stringify(selection.configuration);
    if (application && selectedOrigins !== identity) {
      res.status(503).json({ ok: false, error: "hosted_governor_restart_required" }); return;
    }
    try {
      if (!application) {
        selectedOrigins = identity;
        application = load(selection.configuration);
      }
      const handler = await application;
      await handler(req, res, next);
    } catch {
      if (!res.headersSent) res.status(503).json({ ok: false, error: "hosted_governor_unavailable" });
      else res.end();
    }
  };
}

// Creating this closure does not evaluate the application or contact a provider.
export default createHostedHandler();
