import { createCustomerApp, validateCustomerConfiguration } from "./customer-app.mjs";
import { createCustomerRepository } from "./customer-repository.mjs";

const unavailable = () => new Response('{"error":"customer_profile_disabled_or_unconfigured"}', {
  status: 503, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

// Source-only production selection. No authentic inputs are stored in source.
// This does NOT declare the deployment qualified or add a Vercel function route.
export function readCustomerConfiguration(env) {
  if (env.GP_CUSTOMER_API_ENABLED !== "1") return null;
  try {
    if (env.VERCEL_ENV !== "production" || env.GP_AUTH_MODE === "local" ||
        env.GP_LOCAL_OPERATOR_ACCESS || env.EPHEMERAL_DATABASE_TESTS ||
        !env.GP_CUSTOMER_DATABASE_URL || !env.GP_CUSTOMER_CLERK_SECRET_KEY) return null;
    const database = new URL(env.GP_CUSTOMER_DATABASE_URL);
    if (!["postgres:", "postgresql:"].includes(database.protocol) || !database.hostname ||
        database.search || database.hash ||
        !/^sk_live_[A-Za-z0-9_-]+$/.test(env.GP_CUSTOMER_CLERK_SECRET_KEY)) return null;
    const config = validateCustomerConfiguration({
      issuer: env.GP_CUSTOMER_CLERK_ISSUER,
      origins: JSON.parse(env.GP_CUSTOMER_ORIGINS ?? ""),
      productFamily: env.GP_CUSTOMER_PRODUCT_FAMILY,
    });
    const key = env.GP_CUSTOMER_CLERK_PUBLISHABLE_KEY ?? "";
    if (!/^pk_live_[A-Za-z0-9+/]+={0,2}$/.test(key)) return null;
    const encoded = key.slice(8);
    const decoded = Buffer.from(encoded, "base64");
    if (decoded.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "") ||
        decoded.toString("utf8") !== `${new URL(config.issuer).hostname}$`) return null;
    return config;
  } catch { return null; }
}

export function createClerkSessionVerifier(clerk, configuration) {
  return async request => {
    const state = await clerk.authenticateRequest(request, {
      authorizedParties: [...configuration.origins], acceptsToken: "session_token",
    });
    if (!state.isSignedIn) return null;
    const auth = state.toAuth();
    if (!auth.userId || !auth.sessionId) return null;
    const claims = auth.sessionClaims;
    if (claims?.iss !== configuration.issuer) return null;
    const user = await clerk.users.getUser(auth.userId);
    if (user.id !== auth.userId || user.banned || user.locked) return null;
    return {
      issuer: claims.iss, subject: auth.userId, azp: claims.azp, expiresAt: claims.exp,
      verifiedEmails: user.emailAddresses.filter(email =>
        email.verification?.status === "verified").map(email => email.emailAddress),
    };
  };
}

/** First enabled request only; never call this factory during source tests.
 * Provider and driver API compatibility, SQL schema and hosted packaging require
 * later build/disposable-SQL/live-service acceptance.
 */
export async function loadCustomerDependencies(configuration, env) {
  const [{ createClerkClient }, pg] = await Promise.all([
    import("@clerk/express"), import("pg"),
  ]);
  const clerk = createClerkClient({
    secretKey: env.GP_CUSTOMER_CLERK_SECRET_KEY,
    publishableKey: env.GP_CUSTOMER_CLERK_PUBLISHABLE_KEY,
  });
  const pool = new pg.default.Pool({
    connectionString: env.GP_CUSTOMER_DATABASE_URL,
    max: 2, connectionTimeoutMillis: 3000, statement_timeout: 3000,
    idleTimeoutMillis: 10_000, allowExitOnIdle: true,
    ssl: { rejectUnauthorized: true },
  });
  // No raw driver error or configuration is logged.
  pool.on("error", () => {});
  return {
    repository: createCustomerRepository((text, parameters) => pool.query(text, parameters)),
    verifySession: createClerkSessionVerifier(clerk, configuration),
  };
}

export function createCustomerHandler({
  environment = () => process.env, load = loadCustomerDependencies,
} = {}) {
  let selected, application;
  return async request => {
    const env = environment();
    const config = readCustomerConfiguration(env);
    if (!config) return unavailable();
    // Freeze configured authority for this instance, including private inputs.
    // Never log or return this cache identity. Rotation requires a fresh instance.
    const identity = JSON.stringify([config, env.GP_CUSTOMER_DATABASE_URL,
      env.GP_CUSTOMER_CLERK_SECRET_KEY, env.GP_CUSTOMER_CLERK_PUBLISHABLE_KEY]);
    if (selected && selected !== identity) return unavailable();
    try {
      if (!application) {
        selected = identity;
        application = Promise.resolve().then(() => load(config, { ...env })).then(dependencies =>
          createCustomerApp(config, dependencies));
      }
      return (await application)(request);
    } catch { return unavailable(); }
  };
}
