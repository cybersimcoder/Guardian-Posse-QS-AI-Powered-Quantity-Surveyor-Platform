import express, { type RequestHandler, type ErrorRequestHandler, type Router } from "express";
import helmet from "helmet";
import compression from "compression";
import rateLimit, { type Store, type Options } from "express-rate-limit";
import cors from "cors";
import type { HostedGovernorConfiguration } from "./vercel.js";
import { canonicalHostedOrigins } from "./origin-policy.js";
import { assertVerifiedCodecBinding, type VerifiedCodecBinding } from "./codec-artifact-binding.js";

type Dependencies = {
  decorate: RequestHandler;
  guardLocalOperator: RequestHandler;
  exchange: RequestHandler;
  governor: Router;
};

// Request-driven expiry: unlike the default MemoryStore, no housekeeping timer.
// Bounded per-instance abuse protection, NOT a distributed rate-limit claim.
class LazyWindowStore implements Store {
  private readonly hits = new Map<string, { totalHits: number; resetTime: Date }>();
  private windowMs = 60_000;
  init(options: Options) { this.windowMs = options.windowMs; }
  async increment(key: string) {
    const now = Date.now();
    for (const [id, value] of this.hits) if (value.resetTime.getTime() <= now) this.hits.delete(id);
    let value = this.hits.get(key);
    if (!value) {
      // Fail closed rather than allocate an unbounded spoofed-IP map.
      if (this.hits.size >= 4096) return { totalHits: Number.MAX_SAFE_INTEGER, resetTime: new Date(now + this.windowMs) };
      value = { totalHits: 0, resetTime: new Date(now + this.windowMs) };
      this.hits.set(key, value);
    }
    value.totalHits++;
    return { ...value };
  }
  async decrement(key: string) {
    const value = this.hits.get(key);
    if (value) value.totalHits = Math.max(0, value.totalHits - 1);
  }
  async resetKey(key: string) { this.hits.delete(key); }
}

async function productionDependencies(configuration: Pick<HostedGovernorConfiguration, "origins">, binding: VerifiedCodecBinding): Promise<Dependencies> {
  assertVerifiedCodecBinding(binding);
  const [clerk, security, exchange, governor] = await Promise.all([
    import("../lib/hostedClerkMiddleware.js"), import("../middleware/security.js"),
    import("../routes/clerk-exchange.js"), import("../routes/guardian-governor.js"),
  ]);
  return {
    decorate: clerk.createHostedClerkMiddleware(configuration.origins),
    guardLocalOperator: security.guardLocalOperatorToken,
    exchange: exchange.clerkExchange, governor: governor.createGuardianGovernorRouter(binding),
  };
}

// Internal composition/test injection only; never resolve dependencies from a
// request, header, URL, database record or arbitrary module-name configuration.
export async function createGovernorApp(
  configuration: Pick<HostedGovernorConfiguration, "origins">,
  fixtures?: Dependencies,
  binding?: VerifiedCodecBinding,
) {
  const origins = canonicalHostedOrigins(JSON.stringify(configuration.origins));
  if (!origins) throw new Error("hosted_governor_origins_invalid");
  Object.freeze(origins);
  if (!fixtures) assertVerifiedCodecBinding(binding);
  const dependencies = fixtures ?? await productionDependencies({ origins }, binding!);
  const app = express();
  app.disable("x-powered-by");
  // Forwarded-header custody has not been established for this deployment.
  // No user-supplied X-Forwarded-For/Host becomes identity or limiter authority.
  app.set("trust proxy", false);
  app.set("case sensitive routing", true);
  app.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: false }));
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && !origins.includes(origin)) {
      res.status(403).json({ ok: false, error: "origin_not_allowed" }); return;
    }
    next();
  });
  app.use(cors({
    origin: [...origins], credentials: true,
    methods: ["GET", "POST", "OPTIONS"], allowedHeaders: ["Content-Type", "Authorization"],
  }));
  app.use(compression({ threshold: 1024, level: 6 }));
  const exchangePath = "/api/auth/clerk-exchange";
  const governorPrefix = "/api/guardian-governor";
  // A later route added to the shared router is NOT automatically exposed.
  const operations: readonly [RegExp, readonly string[]][] = [
    [/^\/(?:agents|tools|policies|proposals)$/, ["GET", "POST"]],
    [/^\/(?:agents|tools)\/[^/]+\/revoke$/, ["POST"]],
    [/^\/policies\/[^/]+\/activate$/, ["POST"]],
    [/^\/(?:approvals|decisions|execute)$/, ["POST"]],
    [/^\/evidence$/, ["GET"]],
  ];
  app.use((req, res, next) => {
    const path = req.path.replace(/\/$/, "");
    const exchange = path === exchangePath;
    const operation = path.startsWith(`${governorPrefix}/`) ?
      operations.find(([pattern]) => pattern.test(path.slice(governorPrefix.length))) : undefined;
    const allowed = exchange ? ["POST"] : operation?.[1];
    if (!allowed) { res.status(404).json({ ok: false, error: "route_not_in_hosted_profile" }); return; }
    if (!allowed.includes(req.method)) {
      res.setHeader("Allow", `${allowed.join(", ")}, OPTIONS`);
      res.status(405).json({ ok: false, error: "method_not_in_hosted_profile" }); return;
    }
    next();
  });
  const limiter = (max: number) => rateLimit({
    windowMs: 60_000, max, store: new LazyWindowStore(), standardHeaders: "draft-7", legacyHeaders: false,
    // No proxy is trusted, so an untrusted forwarding header cannot change the
    // key. The upstream deployment must separately qualify a shared limiter.
    validate: { xForwardedForHeader: false },
    message: { error: "too_many_requests", retryAfterMs: 60_000 },
  });
  app.use((req, res, next) => {
    // Existing route code expects req.log. Never log its error/payload/token
    // arguments; canonical SQL receipts remain the evidence authority.
    req.log = {
      error: () => console.error("[hosted-governor] request failed"),
      warn: () => console.warn("[hosted-governor] identity lookup unavailable"),
    } as unknown as typeof req.log;
    next();
  });
  const general = limiter(200), exchange = limiter(60);
  app.use((req, res, next) => (req.path.replace(/\/$/, "") === exchangePath ? exchange : general)(req, res, next));
  app.use(express.json({ limit: "2mb" }));
  app.use(dependencies.guardLocalOperator);
  // Only the verified exchange needs Clerk decoration. Platform-token Governor
  // requests retain the existing requireAuth + projectAccessGuard chain.
  app.post(exchangePath, dependencies.decorate, dependencies.exchange);
  app.use(governorPrefix, dependencies.governor);
  app.use((_req, res) => { res.status(404).json({ ok: false, error: "route_not_in_hosted_profile" }); });
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = error?.type === "entity.too.large" ? 413 :
      error?.type === "entity.parse.failed" ? 400 : 503;
    if (res.headersSent) { res.end(); return; }
    res.status(status).json({ ok: false, error: status === 413 ? "payload_too_large" :
      status === 400 ? "invalid_json" : "hosted_governor_unavailable" });
  };
  app.use(errors);
  return app;
}
