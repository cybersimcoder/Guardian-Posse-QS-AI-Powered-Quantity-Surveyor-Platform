import { selectMultiAppProductionEnvironment } from "../../../../../scripts/vercel/multi-app-production-env.mjs";
import { createReadApiApp, inspectReadApiRequest, readApiResponse, READ_API_SCOPE, validPrincipal } from "./app.mjs";
import { createReadApiRepository } from "./repository.mjs";

const PRIVATE_INPUTS = ["GP_QS_READ_API_CLERK_SECRET_KEY", "GP_QS_READ_API_DATABASE_URL",
  "GP_QS_READ_API_SESSION_SECRET"];
const unavailable = () => readApiResponse(503, { error: "hosted_read_api_disabled_or_unconfigured" });

/** Presence/consistency only, NOT actual issuer, TLS, SQL or host qualification.
 * Only the new full-interface production identity can select this composition.
 */
export function readReadApiConfiguration(env, nodeMajor = Number(process.versions.node.split(".")[0])) {
  if (env.GP_QS_READ_API_ENABLED !== "1" || nodeMajor !== 22) return null;
  try {
    if (env.GP_CUSTOMER_API_ENABLED !== undefined || env.GP_HOSTED_GOVERNOR_ENABLED !== undefined ||
        env.EPHEMERAL_DATABASE_TESTS !== undefined || env.GOVERNANCE_TEST_SIGNING_KEY !== undefined ||
        env.SPIDERCLAW_LOCAL_COMMANDS !== undefined ||
        Object.keys(env).some(name => name.startsWith("GP_QS_READ_API_") &&
          !["GP_QS_READ_API_ENABLED", "GP_QS_READ_API_DEPLOYMENT_BUILD",
            "GP_QS_READ_API_VERCEL_TRANSPORT", ...PRIVATE_INPUTS].includes(name)) ||
        PRIVATE_INPUTS.some(name => typeof env[name] !== "string" || !env[name]?.trim()) ||
        !/^sk_live_[A-Za-z0-9_-]+$/.test(env.GP_QS_READ_API_CLERK_SECRET_KEY) ||
        env.GP_QS_READ_API_SESSION_SECRET.length < 32) return null;
    const frontend = selectMultiAppProductionEnvironment(env).frontend;
    if (!frontend) return null;
    const database = new URL(env.GP_QS_READ_API_DATABASE_URL);
    // Disallow connection-string options that could override the fixed TLS policy.
    if (!["postgres:", "postgresql:"].includes(database.protocol) ||
        !database.hostname || database.search || database.hash) return null;
    return Object.freeze({ origin: frontend.VITE_GP_MULTI_APP_ORIGIN,
      issuer: frontend.VITE_GP_MULTI_APP_CLERK_ISSUER });
  } catch { return null; }
}

async function productionModules() {
  // Do not load the legacy server, root router, auth.ts, security.ts, pool
  // singleton or billing SDK. All provider/driver imports are first-request only.
  const [clerk, pg, jwt, identity] = await Promise.all([
    import("@clerk/express"), import("pg"), import("jsonwebtoken"),
    import("../../services/clerkEmailIdentity.js"),
  ]);
  return { createClerkClient: clerk.createClerkClient, Pool: pg.default.Pool,
    jwt: jwt.default, resolveEmail: identity.resolveClerkEmailIdentity };
}

/** Tests inject modules; production API compatibility is NOT established by
 * those fixtures. Pool construction is lazy-connecting, never a migration.
 */
export async function loadReadApiDependencies(config, env, modules = productionModules, now = Date.now) {
  const { createClerkClient, Pool, jwt, resolveEmail } = await modules();
  const clerk = createClerkClient({ secretKey: env.GP_QS_READ_API_CLERK_SECRET_KEY,
    publishableKey: env.GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY });
  const pool = new Pool({ connectionString: env.GP_QS_READ_API_DATABASE_URL,
    max: 2, connectionTimeoutMillis: 3000, statement_timeout: 3000,
    idleTimeoutMillis: 10_000, allowExitOnIdle: true, ssl: { rejectUnauthorized: true } });
  pool.on("error", () => {});
  const currentPrincipal = async (userId, sessionId) => {
    let session, user;
    try {
      session = await clerk.sessions.getSession(sessionId);
      if (session.id !== sessionId || session.userId !== userId || session.status !== "active" ||
          !Number.isFinite(session.expireAt) || session.expireAt <= now()) return null;
      user = await clerk.users.getUser(userId);
    } catch (error) {
      if (error?.status === 404) return null;
      throw error;
    }
    if (user.id !== userId || user.banned || user.locked) return null;
    const identity = resolveEmail(user);
    if (!identity.email) return null;
    const principal = { userId, sessionId, email: identity.email.trim().toLowerCase(), isAdmin: identity.isAdmin };
    return validPrincipal(principal) ? principal : null;
  };
  return {
    repository: createReadApiRepository((sql, parameters) => pool.query(sql, parameters), now),
    async verifyClerk(request) {
      const state = await clerk.authenticateRequest(request, {
        authorizedParties: [config.origin], acceptsToken: "session_token",
      });
      if (!state.isSignedIn) return null;
      const auth = state.toAuth(), claims = auth.sessionClaims;
      if (claims?.iss !== config.issuer || claims?.azp !== config.origin ||
          !Number.isFinite(claims?.exp) || claims.exp <= now() / 1000 ||
          !/^user_[A-Za-z0-9_-]+$/.test(auth.userId ?? "") ||
          !/^sess_[A-Za-z0-9_-]+$/.test(auth.sessionId ?? "")) return null;
      return currentPrincipal(auth.userId, auth.sessionId);
    },
    async mintApiToken(principal) {
      if (!validPrincipal(principal)) throw Error("verified_principal_required");
      // Existing full-interface fields plus a strictly scoped hosted-read token.
      // Match legacy maximum lifetime; every read rechecks the live Clerk session,
      // user status and verified email/admin policy, rather than trusting old roles.
      return jwt.sign({ email: principal.email, isAdmin: principal.isAdmin, source: "clerk",
        clerkUserId: principal.userId, clerkSessionId: principal.sessionId, scope: READ_API_SCOPE },
      env.GP_QS_READ_API_SESSION_SECRET, {
        algorithm: "HS256", expiresIn: "30d", issuer: config.origin, audience: `${config.origin}/api`,
      });
    },
    async verifyApiToken(token) {
      let claims;
      try {
        claims = jwt.verify(token, env.GP_QS_READ_API_SESSION_SECRET, {
          algorithms: ["HS256"], issuer: config.origin, audience: `${config.origin}/api`,
          maxAge: "30d", clockTolerance: 0,
        });
      } catch { return null; }
      if (!claims || typeof claims !== "object" || claims.source !== "clerk" ||
          claims.scope !== READ_API_SCOPE || !Number.isFinite(claims.exp) ||
          claims.exp <= now() / 1000 || !Number.isFinite(claims.iat) ||
          claims.iat > now() / 1000 ||
          !validPrincipal({ ...claims, userId: claims.clerkUserId, sessionId: claims.clerkSessionId })) return null;
      const principal = await currentPrincipal(claims.clerkUserId, claims.clerkSessionId);
      return principal && principal.email === claims.email && principal.isAdmin === claims.isAdmin
        ? principal : null;
    },
  };
}

/** Dormant Fetch composition, outside Vercel automatic function discovery.
 * No platform adapter, active build/profile/routing change or environment read
 * occurs at import. A poisoned initialization stays failed until a fresh instance.
 */
export function createReadApiHandler({
  environment = () => process.env, load = loadReadApiDependencies, now = Date.now,
} = {}) {
  let selected, application;
  return async request => {
    const env = { ...environment() };
    const config = readReadApiConfiguration(env);
    if (!config) return unavailable();
    const identity = JSON.stringify([config, ...PRIVATE_INPUTS.map(name => env[name]),
      env.GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY]);
    if (selected && selected !== identity) return unavailable();
    const inspected = inspectReadApiRequest(request, config.origin);
    if (inspected.error) return readApiResponse(inspected.status, { error: inspected.error },
      inspected.allow ? { Allow: inspected.allow } : {});
    try {
      if (!application) {
        selected = identity;
        application = Promise.resolve().then(() => load(config, Object.freeze(env)))
          .then(deps => createReadApiApp(config, deps, now));
      }
      return await (await application)(request);
    } catch { return unavailable(); }
  };
}

export default createReadApiHandler();
