import { createComposerApp, validateComposerConfiguration } from "./composer-app.mjs";
import { createComposerRepository } from "./composer-repository.mjs";

const SCOPED = ["GP_COMPOSER_API_ENABLED", "GP_COMPOSER_ORIGIN", "GP_COMPOSER_CLERK_ISSUER",
  "GP_COMPOSER_CLERK_PUBLISHABLE_KEY", "GP_COMPOSER_CLERK_SECRET_KEY", "GP_COMPOSER_DATABASE_URL"];
const disabled = () => new Response('{"error":"composer_profile_disabled_or_unconfigured"}', {
  status: 503, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});
export function readComposerConfiguration(env) {
  try {
    if (env.GP_COMPOSER_API_ENABLED !== "1" || env.VERCEL_ENV !== "production" ||
        env.GP_AUTH_MODE !== undefined || env.GP_LOCAL_OPERATOR_ACCESS !== undefined ||
        env.VITE_GP_LOCAL_OPERATOR_ACCESS !== undefined || env.EPHEMERAL_DATABASE_TESTS !== undefined ||
        Object.keys(env).some(k => k.startsWith("GP_COMPOSER_") && !SCOPED.includes(k)) ||
        !/^sk_live_[A-Za-z0-9_-]+$/.test(env.GP_COMPOSER_CLERK_SECRET_KEY ?? "")) return null;
    const config = validateComposerConfiguration({
      origin: env.GP_COMPOSER_ORIGIN, issuer: env.GP_COMPOSER_CLERK_ISSUER,
    });
    const database = new URL(env.GP_COMPOSER_DATABASE_URL);
    if (!["postgres:", "postgresql:"].includes(database.protocol) || !database.hostname ||
        !database.username || !database.password || database.pathname.length <= 1 ||
        database.search || database.hash ||
        [database.username, database.password, database.pathname.slice(1)].some(value =>
          /[\u0000-\u001f\u007f]/.test(decodeURIComponent(value)))) return null;
    const key = env.GP_COMPOSER_CLERK_PUBLISHABLE_KEY ?? "";
    if (!/^pk_live_[A-Za-z0-9+/]+={0,2}$/.test(key)) return null;
    const encoded = key.slice(8), decoded = Buffer.from(encoded, "base64");
    if (decoded.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "") ||
        decoded.toString("utf8") !== `${new URL(config.issuer).hostname}$`) return null;
    return config;
  } catch { return null; }
}
export function createComposerSessionVerifier(clerk, config) {
  return async request => {
    // Only the explicit bearer reaches Clerk; an existing browser cookie must
    // never replace a missing/invalid bearer for this isolated API.
    const bearerRequest = new Request(request.url, {
      method: "GET", headers: { authorization: request.headers.get("authorization") ?? "" },
      signal: request.signal,
    });
    const state = await clerk.authenticateRequest(bearerRequest, {
      authorizedParties: [config.origin], acceptsToken: "session_token",
    });
    if (!state.isSignedIn) return null;
    const auth = state.toAuth();
    const claims = auth.sessionClaims;
    if (!auth.userId || !auth.sessionId || claims?.iss !== config.issuer ||
        claims.azp !== config.origin) return null;
    const user = await clerk.users.getUser(auth.userId);
    if (user.id !== auth.userId || user.banned || user.locked) return null;
    return { issuer: claims.iss, subject: auth.userId, azp: claims.azp, expiresAt: claims.exp,
      verifiedEmails: user.emailAddresses.filter(e => e.verification?.status === "verified")
        .map(e => e.emailAddress) };
  };
}
// Only reached on the first explicitly enabled request; never at import time.
export async function loadComposerDependencies(config, env) {
  const [{ createClerkClient }, pg] = await Promise.all([import("@clerk/express"), import("pg")]);
  const clerk = createClerkClient({
    secretKey: env.GP_COMPOSER_CLERK_SECRET_KEY,
    publishableKey: env.GP_COMPOSER_CLERK_PUBLISHABLE_KEY,
  });
  const database = new URL(env.GP_COMPOSER_DATABASE_URL);
  const pool = new pg.default.Pool({
    // Explicit fields prevent ambient PG* credentials/ports from supplying a
    // missing field or changing the selected isolated connection.
    host: database.hostname.replace(/^\[(.*)\]$/, "$1"),
    port: database.port ? Number(database.port) : 5432,
    user: decodeURIComponent(database.username), password: decodeURIComponent(database.password),
    database: decodeURIComponent(database.pathname.slice(1)),
    max: 2, connectionTimeoutMillis: 3000, statement_timeout: 3000,
    idle_in_transaction_session_timeout: 5000, idleTimeoutMillis: 10_000,
    allowExitOnIdle: true, ssl: { rejectUnauthorized: true },
  });
  pool.on("error", () => {}); // Never log raw SQL/configuration/provider errors.
  return { verifySession: createComposerSessionVerifier(clerk, config),
    repository: createComposerRepository(pool) };
}
export function createComposerHandler({ environment = () => process.env,
  load = loadComposerDependencies } = {}) {
  let selected, application;
  return async request => {
    try {
      const env = { ...environment() };
      const config = readComposerConfiguration(env);
      if (!config) return disabled();
      // Memory-only authority binding, including private configuration. Never
      // log/return this identity. Rotation requires a new instance.
      const identity = JSON.stringify(SCOPED.map(k => env[k]));
      if (selected && selected !== identity) return disabled();
      if (!application) {
        selected = identity;
        application = Promise.resolve().then(() => load(config, env))
          .then(deps => createComposerApp(config, deps));
      }
      return await (await application)(request);
    } catch { return disabled(); }
  };
}
