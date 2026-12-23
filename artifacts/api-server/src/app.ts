import express, { type Express, type Request, type Response, type NextFunction } from "express";
import pinoHttp from "pino-http";
import { logger } from "./lib/logger.js";
import { inferenceRequestContext } from "./lib/inferenceRequestContext.js";
import { sendAdapterInferenceError } from "./services/governedAiTransport.js";
import { PromptInjectionError } from "./lib/promptSanitizer.js";
import { apiErrorResponse } from "./lib/apiErrorResponse.js";
import cors from "cors";
import compression from "compression";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createInteractiveAuthLimiter, isInteractiveAuthPath } from "./middleware/interactiveAuthLimiter.js";
import { calcGuardMiddleware } from "./services/calcPromptGuard.js";
import { clerkMiddleware } from "@clerk/express";
import { isOfflineReadinessProbe } from "./lib/offlineReadinessProbe.js";
import { isPentestPiKeyReadPath } from "./lib/pentestPiKeyReadPath.js";
import { isOfflineFleetBrowserReadPath } from "./lib/offlineFleetBrowserAccess.js";
import { skipOfflineClerkDecoration } from "./lib/offlineIdentityMode.js";
import { handleOfflineNucleusAuth } from "./middleware/offlineNucleusAuth.js";
import { isNucleusFieldSignedPost } from "./middleware/nucleusFieldSignedPaths.js";
import { isPublicOverwatchCatalogPath } from "./lib/publicOverwatchCatalogPath.js";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import router from "./routes";
import { spiderclawJacobRouter } from "./routes/spiderclaw-v2.js";
import { isLocalPiInventoryPath } from "./lib/spiderclaw-pi-inventory.js";
import { VG2_RUN_JSON_BODY_LIMIT } from "./routes/verigate-squared.js";
import { WebhookHandlers } from "./webhookHandlers";
import { requireApiKey, verifyPlatformToken, verifyToken, guardLocalOperatorToken, isVerifiedLocalOperatorRequest } from "./middleware/security.js";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { getPiBundle, resetPiBundleCache } from "./routes/kojie-hub.js";
import { guardianFabricManifest } from "./lib/guardianFabric.js";
import { isAllowedCorsOrigin } from "./lib/corsOrigin.js";
import { mountFullHubDelivery } from "./routes/full-hub-delivery.js";
import { publicTelemetryBoundary } from "./middleware/publicTelemetryBoundary.js";
import { CLOUD_PILOT_BUILD } from "./lib/cloudPilotBootPolicy.js";
import spiderclawHubObservationRouter from "./routes/spiderclaw-hub-observation.js";
import spiderclawObserverPairingRouter from "./routes/spiderclaw-observer.js";
import { createRemoteObserverRouter } from "./routes/spiderclaw-remote-observer.js";

const app: Express = express();
app.use(publicTelemetryBoundary);
app.use(pinoHttp({
  logger,
  // Existing endpoints retain their established telemetry; communications denial
  // records include only method, path without query, request id and status.
  autoLogging: { ignore: req => !req.url?.split("?")[0].includes("/communications") },
  serializers: {
    req: req => ({ id: req.id, method: req.method, url: req.url?.split("?")[0] }),
    res: res => ({ statusCode: res.statusCode }),
  },
}));

// Public discovery is informational only. Trust is explicitly out-of-band;
// this unsigned manifest must never be treated as a key bootstrap.
app.get("/.well-known/guardian-posse", (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(guardianFabricManifest(process.env.GUARDIAN_FABRIC_RECIPIENT ?? "guardian-posse"));
});

// Clerk Frontend API proxy — MUST be mounted before any body parsers because
// it streams raw bytes upstream to Clerk. No-op in development; only active
// in production (see clerkProxyMiddleware.ts).
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
// Fixed native observation read and explicit same-device reader pairing.
// Both preserve finite expiry/direct-loopback/Hub identity, and precede
// browser decoration and unrelated catch-all route guards.
app.use(spiderclawHubObservationRouter);
app.use(spiderclawObserverPairingRouter);
// Independent bearer read/revoke only; never enters browser session decoration.
app.use(createRemoteObserverRouter(false));

// Trust the Replit / reverse-proxy X-Forwarded-For header so that
// express-rate-limit can correctly identify client IPs in production.
app.set("trust proxy", 1);

// ── Security headers ────────────────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: false, // handled by the frontend
}));

// ── CORS ────────────────────────────────────────────────────────────────────
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);              // server-to-server / curl
    if (isAllowedCorsOrigin(origin)) return cb(null, true);
    cb(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "x-api-key", "x-user-email", "x-admin-key", "x-admin-action-token", "x-gp-local-operator"],
  exposedHeaders: ["X-CM-Operation-Id"],
}));

// Read-only installer source downloads. No application/session/device authority.
mountFullHubDelivery(app);

// ── Response compression (gzip) ─────────────────────────────────────────────
app.use(compression({
  threshold: 1024,   // only compress responses > 1 KB
  level: 6,          // balanced speed vs ratio
  filter: (req, res) => {
    if (req.headers["x-no-compression"]) return false;
    return compression.filter(req, res);
  },
}));

// ── Rate limiting ────────────────────────────────────────────────────────────
// General API — 200 req / minute per IP
const generalLimiter = rateLimit({
  windowMs:         60 * 1000,
  max:              200,
  standardHeaders:  "draft-7",
  legacyHeaders:    false,
  message:          { error: "too_many_requests", retryAfterMs: 60000 },
  // Never rate-limit liveness/health probes. The deployment startup health
  // check (artifact.toml health.startup.path = /api/healthz) and the other
  // health aliases must always answer 200 once the port is open, regardless
  // of probe frequency.
  skip: (req) =>
    isInteractiveAuthPath(req.path) ||
    req.path === "/health" ||
    req.path === "/healthz" ||
    req.path === "/api/health" ||
    req.path === "/api/healthz" ||
    req.path === "/api-server/api/health" ||
    req.path === "/api-server/api/healthz" ||
    // Declared autoscale service paths (artifact.toml [[services]] paths). The
    // promote healthcheck probes these frequently (several req/s); never let a
    // burst of probes trip the 200/min cap and 429 the deploy gate.
    req.path === "/api" ||
    req.path === "/api/voice/stream" ||
    req.path === "/api-server/api" ||
    req.path === "/api-server/api/voice/stream",
});

// AI endpoints — expensive; 20 req / minute, keyed strictly on IP.
//
// Earlier iterations keyed on (or appended) `x-user-email`. That header is
// CORS-allowed and the limiter runs *before* any auth middleware, so the
// value is unverified — an attacker could rotate fake emails from one IP
// and mint a fresh 20/min bucket for each (`1.2.3.4|a@x`, `1.2.3.4|b@x`,
// …), making the cap meaningless. Keying purely on IP means a single
// attacker host is bounded at 20/min in aggregate regardless of header
// shenanigans. The small tradeoff (a real user on rotating IPs could in
// theory spam) is acceptable because (a) a legitimate user has no reason
// to rotate IPs at that frequency, and (b) the per-route admin/auth
// guards inside each handler are the real anti-abuse layer for paid
// surfaces — the limiter exists as a coarse spend ceiling.
const aiLimiter = rateLimit({
  windowMs:         60 * 1000,
  max:              20,
  standardHeaders:  "draft-7",
  legacyHeaders:    false,
  message:          { error: "ai_rate_limit_exceeded", retryAfterMs: 60000 },
  validate:         { keyGeneratorIpFallback: false },
  keyGenerator: (req) =>
    req.ip || req.socket?.remoteAddress || "unknown",
});

// External API proxy endpoints — 30 req / minute per IP
// Prevents a single client from hammering downstream services (NuDat, NOAA, USGS, EIA, FRED).
const externalApiLimiter = rateLimit({
  windowMs:        60 * 1000,
  max:             30,
  standardHeaders: "draft-7",
  legacyHeaders:   false,
  message:         { error: "external_api_rate_limit", retryAfterMs: 60000 },
});

// The dedicated bucket protects these exact sign-in routes; their existing
// per-email OTP cooldown and failed-code lock remain enforced by auth.ts.
app.use(createInteractiveAuthLimiter());
app.use(generalLimiter);

// ── Health check (before body parsers, Clerk, and routes — fast path) ────────
// These MUST stay above clerkMiddleware and the body parsers so they can never
// 500 from a missing Clerk key or a DB-backed middleware. The deployment
// startup probe (artifact.toml health.startup.path = /api/healthz) hits
// /api/healthz specifically — it is served here, NOT only via the /api router
// further down, so the startup gate passes the instant the port is open even
// if the database or any downstream middleware is unavailable.
const healthHandler = (_req: Request, res: Response) => {
  res.json({ status: "ok", ts: Date.now(), uptime: process.uptime() });
};
const runtimeIdentityHandler = (_req: Request, res: Response) => {
  const runId = process.env.SOVEREIGN_RUN_ID;
  const releaseId = process.env.SOVEREIGN_RELEASE_ID;
  if (!runId || !releaseId) {
    res.status(404).json({ status: "unmanaged", ready: false });
    return;
  }
  res.json({
    status: "ok",
    ready: true,
    runId,
    releaseId,
    pid: process.pid,
    uptime: process.uptime(),
  });
};
app.get("/health", healthHandler);
app.get("/healthz", healthHandler);
app.get("/api/health", healthHandler);
app.get("/api/healthz", healthHandler);
app.get("/api-server/api/health", healthHandler);
app.get("/api-server/api/healthz", healthHandler);
// Deliberately absent from the bootstrap responder in index.ts. A supervisor
// can only receive this identity after the complete application graph loaded.
app.get("/health/runtime-identity", runtimeIdentityHandler);
app.get("/api/health/runtime-identity", runtimeIdentityHandler);

// The installed control plane keeps the customer-facing API port. Once a
// supervisor-managed runtime is active, normal API traffic follows its atomic
// active record; health and package-control endpoints remain local so a
// candidate can never replace its own execution authority.
const runtimeActiveFile = process.env.SOVEREIGN_RUNTIME_ACTIVE_FILE
  ?? path.resolve(process.env.SOVEREIGN_RUNTIME_STATE_DIR ?? ".guardian-posse/runtime-supervisor", "active.json");
app.use((req: Request, res: Response, next: NextFunction) => {
  if (CLOUD_PILOT_BUILD || process.env.SOVEREIGN_RUNTIME_LANE === "1"
    || req.path.startsWith("/health")
    || req.path.startsWith("/api/health")
    || req.path.startsWith("/api-server/api/health")
    || req.path.startsWith("/api/sovereign-package")
    || req.path.startsWith("/api-server/api/sovereign-package")) return next();
  let targetPort: number | undefined;
  try {
    targetPort = JSON.parse(fs.readFileSync(runtimeActiveFile, "utf8"))?.ports?.api;
  } catch {
    return next();
  }
  if (!Number.isInteger(targetPort) || targetPort === Number(process.env.PORT ?? 8080)) return next();
  const upstream = http.request({
    hostname: "127.0.0.1",
    port: targetPort,
    method: req.method,
    path: req.originalUrl,
    headers: { ...req.headers, host: `127.0.0.1:${targetPort}` },
  }, upstreamResponse => {
    res.status(upstreamResponse.statusCode ?? 502);
    for (const [name, value] of Object.entries(upstreamResponse.headers)) {
      if (value !== undefined) res.setHeader(name, value);
    }
    upstreamResponse.pipe(res);
  });
  upstream.on("error", next);
  req.pipe(upstream);
});

// ── Declared autoscale service-path liveness (deploy promote gate) ───────────
// artifact.toml declares [[services]] paths = ["/api", "/api/voice/stream"].
// The autoscale promote healthchecks EVERY declared service path and requires a
// 2xx, not just health.startup.path (/api/healthz). Neither bare path is 2xx by
// default: `/api` falls through clerkMiddleware (which 500s when no Clerk key is
// present) into the router, which 404s the bare mount; `/api/voice/stream` is a
// WebSocket-upgrade endpoint (real route /api/voice/stream/:callId, attached on
// the http `upgrade` event), so a plain GET is never 2xx. We answer the EXACT
// service paths here — registered before clerkMiddleware and the routers — so
// the promote gate sees 200. These are exact-path matches: real API routes
// (/api/<resource>, /api/voice/stream/:callId WS upgrade) are unaffected.
app.get("/api", healthHandler);
app.get("/api/voice/stream", healthHandler);
app.get("/api-server/api", healthHandler);
app.get("/api-server/api/voice/stream", healthHandler);

// ── Stripe webhooks (raw body, before JSON parser) ──────────────────────────
app.post(
  "/api-server/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) return res.status(400).json({ error: "Missing stripe-signature" });
    try {
      const sig = Array.isArray(signature) ? signature[0] : signature;
      await WebhookHandlers.processWebhook(req.body as Buffer, sig);
      res.status(200).json({ received: true });
    } catch (error: any) {
      logger.error({ err: error, route: "/api-server/api/stripe/webhook" }, "Stripe webhook processing error");
      res.status(400).json({ error: "Webhook processing error" });
    }
  },
);

app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const signature = req.headers["stripe-signature"];
    if (!signature) return res.status(400).json({ error: "Missing stripe-signature" });
    try {
      const sig = Array.isArray(signature) ? signature[0] : signature;
      await WebhookHandlers.processWebhook(req.body as Buffer, sig);
      res.status(200).json({ received: true });
    } catch (error: any) {
      logger.error({ err: error, route: "/api/stripe/webhook" }, "Stripe webhook processing error");
      res.status(400).json({ error: "Webhook processing error" });
    }
  },
);

// ── Body parsers ────────────────────────────────────────────────────────────
// Per-route LARGE JSON parser, mounted BEFORE the global json() so it wins on
// these paths. Only the Site Intelligence Brief intake endpoint accepts huge
// extracted-text payloads (whole PDFs read as text from the browser). Every
// other JSON endpoint is capped at the global 2 MB limit below to keep the
// abuse / DoS surface tight on public mutating routes (site-brief upsert,
// relay POSTs, agent results, etc.).
// 50mb matches the express.text limit used by /api/documents/parse-xer below
// — Primavera XER exports for large EPC programs routinely exceed 10mb when
// re-encoded as JSON. The cap stays scoped to this single intake route; the
// global JSON parser further down is still 2mb to keep public mutating routes
// (site-brief, relay, etc.) protected from oversized payloads.
// Routes that legitimately receive multi-MB JSON bodies:
//   • /api/intake/parse — Site Intelligence Brief, ships extracted PDF text.
//   • /api/documents/parse-universal — Baseline Compare's "Feed to Document
//     Intelligence" action base64-encodes XER/XLSX/PDF baselines into a JSON
//     envelope, which routinely exceeds 10 MB once encoded.
// 50 MB matches the express.text() cap below so the XER-via-text and
// XER-via-base64-JSON paths behave the same. Global JSON parser further down
// stays at 2 MB to keep public mutating routes (site-brief upsert, relay
// POSTs, agent results) protected from oversized payloads.
const largeJson = express.json({ limit: "50mb" });
app.use("/api/intake/parse",                       largeJson);
app.use("/api-server/api/intake/parse",            largeJson);
app.use("/api/documents/parse-universal",          largeJson);
app.use("/api-server/api/documents/parse-universal", largeJson);
// JD-file upload for the Job Board "Upload JD" launcher (base64-in-JSON,
// same envelope as parse-universal). 50 MB matches the route's 20 MB
// internal cap with envelope headroom.
app.use("/api/recruiter/postings/parse-file",          largeJson);
app.use("/api-server/api/recruiter/postings/parse-file", largeJson);
// Same envelope for the scout-creation JD upload path — the route caps the
// raw buffer at 20 MB internally; this just stops the global 2 MB JSON
// parser from rejecting the envelope before our handler sees it.
app.use("/api/recruiter/jd-writer/parse-file",          largeJson);
app.use("/api-server/api/recruiter/jd-writer/parse-file", largeJson);
// Resume upload for the Scout workbench — base64-in-JSON, 50 MB internal cap.
app.use(/^\/api\/recruiting\/scouts\/\d+\/resume$/,            largeJson);
app.use(/^\/api-server\/api\/recruiting\/scouts\/\d+\/resume$/, largeJson);
app.use("/api/recruiting/resumes", largeJson);
app.use("/api-server/api/recruiting/resumes", largeJson);
// Candidate-side primary resume upload — same 50 MB internal cap. Exact
// path match so the apply/match-scouts sub-routes keep the default 2 MB.
app.use("/api/recruiting/me/resume",            largeJson);
app.use("/api-server/api/recruiting/me/resume", largeJson);

// The 50,000-record VeriGate² run accepts only this bounded larger JSON
// envelope. Keep it limited to its exact run paths; all other APIs retain the
// global 2 MB cap below.
const vg2RunJson = express.json({ limit: VG2_RUN_JSON_BODY_LIMIT });
app.use((req, res, next) => {
  if (req.method === "POST" &&
      (req.path === "/api/verigate2/run" || req.path === "/api-server/api/verigate2/run")) {
    return vg2RunJson(req, res, next);
  }
  next();
});

// Global default — tight 2 MB cap for everything else.
// Signed relay callbacks must retain the exact JSON bytes used for their HMAC
// envelope. Keep their payload ceiling much tighter than the general API.
const relayCallbackJson = express.json({
  limit: "256kb",
  verify: (req, _res, buffer) => { (req as Request & { relayRawBody?: Buffer }).relayRawBody = Buffer.from(buffer); },
});
// Geospatial governance signatures cover the literal request body. This route
// parser retains those bytes and is deliberately capped at the contract's 256KB.
const geospatialGovernanceJson = express.json({
  limit: "256kb",
  verify: (req, _res, buffer) => { (req as Request & { geospatialRawBody?: Buffer }).geospatialRawBody = Buffer.from(buffer); },
});
app.use("/api/geospatial-governance", geospatialGovernanceJson);
app.use("/api-server/api/geospatial-governance", geospatialGovernanceJson);
app.use("/api/qs", relayCallbackJson);
app.use("/api-server/api/qs", relayCallbackJson);
app.use("/api/relay/zapier/activate", relayCallbackJson);
app.use("/api-server/api/relay/zapier/activate", relayCallbackJson);
app.use("/api/relay/bartrbarn/receipt", relayCallbackJson);
app.use("/api-server/api/relay/bartrbarn/receipt", relayCallbackJson);
app.use(express.json({ limit: "2mb" }));
// Exact POST-only exchange proves possession of an owner-pinned Ed25519 key.
// Native recipients have no browser cookie. Ordinary V2 owner routes remain
// below browser authentication; no relay credential is accepted here.
app.use("/api", spiderclawJacobRouter);
app.use("/api-server/api", spiderclawJacobRouter);
// Restrict installation-operator credentials at every route, including public
// handlers that perform optional identity resolution. Never restrict Pi agents
// or replace ordinary hosted/platform authentication.
app.use(guardLocalOperatorToken);
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
// Only allow large payloads for document/photo upload paths
app.use("/api/upload",        express.raw({ type: "*/*", limit: "50mb" }));
app.use("/api-server/upload", express.raw({ type: "*/*", limit: "50mb" }));
// PCAP upload from Pi field nodes (loot-sync.sh, SpiderClaw C2).
// Must be registered BEFORE the global express.text() that parses
// application/octet-stream, because text() would consume the body into
// a string and leave req.pipe() with an empty stream. express.raw() here
// captures the body first as a Buffer, which the route handler uses directly.
app.use("/api/loot/pcap/upload",        express.raw({ type: "*/*", limit: "100mb" }));
app.use("/api-server/api/loot/pcap/upload", express.raw({ type: "*/*", limit: "100mb" }));
// Preserve exact Pi2 capture bytes for the signed size/SHA-256 check.
app.use("/api/telemetry/pi2/evidence/upload", express.raw({ type: "application/octet-stream", limit: "100mb" }));
app.use("/api-server/api/telemetry/pi2/evidence/upload", express.raw({ type: "application/octet-stream", limit: "100mb" }));
// Schedule/XER uploads (Primavera P6 exports for large nuclear D&D programs
// regularly run 20–40 MB). Keep this aligned with /api/upload (50 MB).
const generalTextParser = express.text({ type: ["text/plain", "application/octet-stream", "application/xer"], limit: "50mb" });
app.use((req, res, next) => {
  // Leave XLSX bytes untouched until the project router has authenticated the
  // caller and checked access; its bounded raw parser then consumes the body.
  if (req.method === "PUT" && /^\/(?:api|api-server\/api)\/projects\/\d+\/air-monitoring\/uploads\/[a-f0-9-]{36}\/bytes$/.test(req.path)) {
    next(); return;
  }
  generalTextParser(req, res, next);
});

// ── AI rate limiter on expensive endpoints ──────────────────────────────────
app.use([
  // Project AI agents
  "/api/projects/:id/watchdog",
  "/api/projects/:id/triad",
  "/api/projects/:id/page-intelligence",
  "/api/projects/:id/quick-ask",
  "/api-server/api/projects/:id/watchdog",
  "/api-server/api/projects/:id/triad",
  "/api-server/api/projects/:id/page-intelligence",
  "/api-server/api/projects/:id/quick-ask",
  // Standalone AI endpoints
  "/api/reg-assist",
  "/api/contractor-forensics",
  "/api/nuclear-ai",
  "/api/blog-ask",
  "/api/autospec-ai",
  "/api/legal-verify",
  "/api-server/api/legal-verify",
  "/api/chat",
  "/api/recommend-calculators",
  "/api/vision-question",
  "/api-server/api/reg-assist",
  "/api-server/api/contractor-forensics",
  "/api-server/api/nuclear-ai",
  "/api-server/api/blog-ask",
  "/api-server/api/autospec-ai",
  "/api-server/api/chat",
  "/api-server/api/recommend-calculators",
  "/api-server/api/vision-question",
  // Document intelligence
  "/api/document-assist",
  "/api/compliance-review",
  "/api-server/api/document-assist",
  "/api-server/api/compliance-review",
  // Compute-intensive simulation
  "/api/projects/:id/monte-carlo",
  "/api-server/api/projects/:id/monte-carlo",
  "/api/data/normalize",
  "/api-server/api/data/normalize",
  // Job-posting bridge — LLM extraction from JD text / uploaded PDF/DOCX.
  // Parity with sibling LLM endpoints so a runaway client can't burn
  // tokens by replaying the parse-text or parse-file routes.
  "/api/recruiter/postings/parse-text",
  "/api/recruiter/postings/parse-file",
  "/api-server/api/recruiter/postings/parse-text",
  "/api-server/api/recruiter/postings/parse-file",
  // Guest resume upload — parses every submission via LLM (extract +
  // structured-parse), so a botnet against /me/resume can drain LLM
  // credit at the general 200/min rate. Bind to the 20/min AI key (per
  // email, falling back to IP) so cost stays bounded even with abuse.
  "/api/recruiting/me/resume",
  "/api-server/api/recruiting/me/resume",
  "/api/recruiting/scouts/:id/resume",
  "/api-server/api/recruiting/scouts/:id/resume",
  "/api/recruiting/resumes",
  "/api-server/api/recruiting/resumes",
  // SDK→RTOS validator — guest upload that invokes Gemini for advisory
  // guidance. Bind to the 20/min AI cap so the deterministic scan stays
  // open but the LLM path can't be replayed to drain token credit.
  "/api/rtos-sdk-check",
  "/api-server/api/rtos-sdk-check",
  // Nucleus Codec SDK — AI-governed document audit pipeline
  "/api/sdk/document/process",
  "/api-server/api/sdk/document/process",
], aiLimiter);

// ── Calc prompt injection guard on AI-backed calculator routes ────────────────
// Sanitizes every string field in req.body before it reaches an LLM.
// Strips injection vocabulary, invisible chars, role-reset phrases, and
// calculator-specific manipulation patterns. Wraps platform-supplied data
// in an explicit "DATA CONTEXT" envelope at the prompt-assembly level.
// Runs AFTER the body parser so req.body is already populated.
// Fire-and-forget audit log for flagged hits (calc_injection_audit_log table).
app.use([
  "/api/nuclear-ai",            "/api-server/api/nuclear-ai",
  "/api/document-assist",       "/api-server/api/document-assist",
  "/api/compliance-review",     "/api-server/api/compliance-review",
  "/api/recommend-calculators", "/api-server/api/recommend-calculators",
  "/api/autospec-ai",           "/api-server/api/autospec-ai",
  "/api/vision-question",       "/api-server/api/vision-question",
  "/api/reg-assist",            "/api-server/api/reg-assist",
  "/api/contractor-forensics",  "/api-server/api/contractor-forensics",
  "/api/chat",                  "/api-server/api/chat",
  "/api/sdk/document/process",  "/api-server/api/sdk/document/process",
], calcGuardMiddleware);

// External API proxy rate limiter
app.use([
  "/api/nudat",        "/api-server/api/nudat",
  "/api/seismic",      "/api-server/api/seismic",
  "/api/noaa",         "/api-server/api/noaa",
  "/api/eia",          "/api-server/api/eia",
  "/api/fred",         "/api-server/api/fred",
  "/api/radnet",       "/api-server/api/radnet",
  "/api/envirofacts",  "/api-server/api/envirofacts",
  "/api/nist",         "/api-server/api/nist",
], externalApiLimiter);

// ── Pi dist-bundle download rate limiter (GP-#1890 clone-detection) ──────────
// 5 downloads per IP per hour. If more than 3 unique IPs hit the endpoint
// within the same hour we log a clone-attempt alert. The general 200/min
// limiter still applies on top; this limiter is stricter and scoped to the
// bundle path only.
const piBundleDownloads = new Map<string, { count: number; hourStart: number }>();
const PI_BUNDLE_MAX_PER_HOUR = 5;
const piBundleIpTracker: { ts: number; ip: string }[] = [];

function checkPiBundleRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const hourMs = 60 * 60 * 1000;
  const entry = piBundleDownloads.get(ip);
  if (!entry || now - entry.hourStart > hourMs) {
    piBundleDownloads.set(ip, { count: 1, hourStart: now });
    // Track for multi-IP clone detection
    piBundleIpTracker.push({ ts: now, ip });
    // Prune entries older than 1 hour
    const cutoff = now - hourMs;
    while (piBundleIpTracker.length > 0 && piBundleIpTracker[0].ts < cutoff) {
      piBundleIpTracker.shift();
    }
    // Clone-detection alert: >3 unique IPs in the last hour
    const recentIps = new Set(piBundleIpTracker.filter((e) => e.ts >= cutoff).map((e) => e.ip));
    if (recentIps.size > 3) {
      logger.warn(
        { event: "pi_bundle_clone_alert", uniqueIpCount: recentIps.size, ips: [...recentIps] },
        "[pi-bundle] CLONE ALERT: multiple unique IPs downloaded in the last hour",
      );
    }
    return { allowed: true, remaining: PI_BUNDLE_MAX_PER_HOUR - 1 };
  }
  if (entry.count >= PI_BUNDLE_MAX_PER_HOUR) {
    return { allowed: false, remaining: 0 };
  }
  entry.count++;
  return { allowed: true, remaining: PI_BUNDLE_MAX_PER_HOUR - entry.count };
}

// ── Pi dist-bundle (pre-Clerk, API-key only) ─────────────────────────────────
// Pi nodes have no browser session; Clerk's dev-mode gate actively rejects
// requests without a dev-browser cookie, so this route must be registered
// BEFORE both clerkMiddleware calls — exactly like health and Stripe webhook
// routes above.  The route checks x-api-key itself; Clerk is never involved.
for (const prefix of ["/api", "/api-server/api"]) {
  app.get(`${prefix}/kojie/pi/dist-bundle`, async (req: Request, res: Response) => {
    const providedKey =
      (req.headers["x-api-key"] as string | undefined) ||
      (req.query["key"] as string | undefined) ||
      "";
    const expectedKey = process.env["KOJIE_API_KEY"] ?? "";
    if (!expectedKey || providedKey !== expectedKey) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    // ── Per-IP download rate limit (GP-#1890 clone-detection) ─────────────
    const clientIp =
      ((req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()) ??
      req.socket?.remoteAddress ??
      "unknown";
    const rl = checkPiBundleRateLimit(clientIp);
    if (!rl.allowed) {
      logger.warn({ event: "pi_bundle_rate_limit", ip: clientIp }, "[pi-bundle] rate-limit hit");
      res.status(429).json({
        error: "pi_bundle_rate_limit",
        message: "Too many Pi bundle downloads from this IP. Maximum 5 per hour.",
        retryAfterMs: 3600_000,
      });
      return;
    }
    logger.info({ event: "pi_bundle_download", ip: clientIp, remaining: rl.remaining }, "[pi-bundle] download");

    try {
      const bundlePath = await getPiBundle();
      let size: number;
      try {
        size = fs.statSync(bundlePath).size;
      } catch {
        resetPiBundleCache();
        if (!res.headersSent)
          res.status(503).json({ error: "Bundle cache missing — retry in 10 s" });
        return;
      }
      // Never let a proxy or CDN serve a stale bundle copy (#404).
      res.setHeader("Cache-Control", "no-store, must-revalidate");
      res.setHeader("Content-Type", "application/gzip");
      res.setHeader("Content-Disposition", 'attachment; filename="gp-dist-bundle.tar.gz"');
      res.setHeader("Content-Length", size);
      res.setHeader("X-Bundle-Size-Bytes", size);
      const rs = fs.createReadStream(bundlePath);
      rs.pipe(res);
      rs.on("error", (e: Error) => logger.error({ err: e, event: "pi_bundle_read_error" }, "[pi-bundle] read error"));
    } catch (err) {
      logger.error({ err, event: "pi_bundle_error" }, "[pi-bundle] download error");
      if (!res.headersSent)
        res.status(503).json({ error: "Bundle unavailable — " + String(err) });
    }
  });
}

// ── API key verification endpoint (uses requireApiKey middleware) ───────────
const verifyKeyHandler = (_req: Request, res: Response) => {
  res.json({ ok: true, auth: "api_key", ts: Date.now() });
};
app.get("/api/verify-key", requireApiKey, verifyKeyHandler);
app.get("/api-server/api/verify-key", requireApiKey, verifyKeyHandler);

// ── Machine-to-machine API key bypass (Nucleus field nodes) ─────────────────
// OtCOMPLY VPS nodes authenticate with a pre-shared Bearer key stored in
// OTCOMPLY_API_KEY. Matching requests skip Clerk entirely — they carry no
// browser session and Clerk would reject them. Only the three write routes
// (register, heartbeat, receipt) are bypassed; read endpoints are unaffected.
const FIELD_WRITE_PATHS = new Set([
  "/api/nucleus/field/register-node",
  "/api/nucleus/field/heartbeat",
  "/api/nucleus/field/receipt",
  "/api-server/api/nucleus/field/register-node",
  "/api-server/api/nucleus/field/heartbeat",
  "/api-server/api/nucleus/field/receipt",
]);

// Pi node status/fleet — non-secret operational metadata; operators and the
// Guardian QS dashboard poll these without a signed-in session.
const PI_NODE_PUBLIC_READS_RE = /^\/(api|api-server\/api)\/pi-node\/(status|fleet)(\/|$)?(\?.*)?$/;

// Pi Dashboard kiosk page + system-stats endpoint — served to a monitor
// plugged directly into the Pi. No browser session exists on the Pi, so both
// the HTML page (/pi-dashboard) and its polling endpoint (/pi-status) must
// bypass Clerk entirely. Neither route exposes secrets or user data.
const PI_DASHBOARD_RE = /^\/(api|api-server\/api)\/(pi-dashboard|pi-status)(\/|$)?(\?.*)?$/;

// FPE AI Governor — called from the FPE Vite frontend which runs without a
// Clerk session in dev/offline mode. The route does its own AI key gating.
const FPE_GOVERNOR_RE = /^\/(api|api-server\/api)\/fpe\/govern(\/|$)?(\?.*)?$/;

// Pi fleet writes use the shared KOJIE_API_KEY. Sovereign Desktop writes do
// not: they have their own one-time enrollment/node-credential gates.
const PI_WRITE_PATHS_RE = /^\/(api|api-server\/api)\/(telemetry\/edge-heartbeat|pi-node\/heartbeat|pi-telemetry\/(ingest|heartbeat)|kojie\/pentest\/checkin|pi-mesh\/(announce|peer-connect|gossip|offline-queue|bridge-relay|quorum|health-beacon|partition|merge)|pi-nuclear\/(radiation-reading|contamination-survey|waste-package|free-release|criticality-alert|dose-projection|remediation-milestone)|pi-doe\/(access-event|ot-anomaly|emission-reading|environment-reading|power-reading|backup-power-state|cui-boundary-event|cmmc-reading|physical-security))(\/|$)?(\?.*)?$/;
const EDGE_PRESENCE_M2M_RE = /^\/(api|api-server\/api)\/telemetry\/edge\/(enroll|signed-heartbeat)$/;
const DESKTOP_AGENT_M2M_RE = /^\/(api|api-server\/api)\/desktop\/agent\/(enroll|boot|telemetry|offline-drain)(\/|$)?$/;
const PI_ORCHESTRATION_M2M_RE = /^\/(api|api-server\/api)\/pi\/v1\/(enroll|heartbeat|commands\/(pull|ack))(\/|$)?$/;
// CRM public-read paths bypass Clerk dev-browser check. Writes go through
// Clerk so they can optionally resolve an authenticated user.
const CRM_PUBLIC_READ_PREFIX_RE = /^\/(api|api-server\/api)\/(crm\/(dashboard|pipeline|contacts|clients|deals|activities|audit-trail)(\/\d+)?|slack\/(feed|sync-log))(\/|$)?(\?.*)?$/;
// The white-label status handshake is authenticated only by its narrowly scoped
// x-white-label-key, so exempt this exact GET from both Clerk middleware passes.
const WHITE_LABEL_KEY_STATUS_RE = /^\/(api|api-server\/api)\/white-label\/connect\/status$/;

// dist-bundle is already mounted pre-Clerk (line ~344); this bypass is kept as
// defence-in-depth for the second Clerk decoration pass. The /script endpoint
// intentionally falls through to Clerk — it inlines operational keys and must
// NOT be reachable without authentication.
const KOJIE_M2M_PATHS_RE = /^\/(api|api-server\/api)\/kojie\/pi\/dist-bundle(\/|$)?(\?.*)?$/;

// GP_RTOS Live API — FAM-GPOS GP-NP-105
// Pi devices, gpos-install.sh, and AtomBeam Grid health monitor poll these
// without a browser session. Dispatch (POST) is gated by KOJIE_API_KEY inside
// the route handler itself; read paths are intentionally public.
const GP_RTOS_PUBLIC_RE = /^\/(api|api-server\/api)\/gp-rtos\/(status|capabilities|manifest|tasks|dispatch-log|meza-10\/state|meza-09-10\/proof|meza-21-24\/proof)(\/|$)?(\?.*)?$/;
const GP_RTOS_DISPATCH_RE = /^\/(api|api-server\/api)\/gp-rtos\/(dispatch|meza-09\/admit|meza-10\/transition|meza-21\/path|meza-22\/select|meza-23\/reconcile|meza-24\/(issue|transfer|revoke|close|chain\/[^/]+))(\/|$)?(\?.*)?$/;

// ARTrails VCG Bridge — FAM-ARTB GP-NP-106
// ARtrails.replit.app sends/receives without a browser session.
// Status + intelligence + pq-status + receipts are public reads.
// Telemetry, vcg-gate, spiderclaw POST are gated by KOJIE_API_KEY in the handler.
const ARTB_PUBLIC_RE = /^\/(api|api-server\/api)\/artrails\/(status|intelligence|receipts|pq-status)(\/|$)?(\?.*)?$/;
const ARTB_WRITE_RE  = /^\/(api|api-server\/api)\/artrails\/(telemetry|vcg-gate|spiderclaw)(\/|$)?(\?.*)?$/;
// InstallerPi — route handler enforces BFS contact gate; both Clerk passes skip.
const INSTALLER_PI_RE = /^(\/(api|api-server\/api))?\/installer-pi(\/|$)/;
// Pi2 enclave routes authenticate inside pi2-enclave.ts with either the
// explicit public bootstrap contract, admin credentials, or an IP-bound
// short-lived Pi2 session. Clerk must not intercept machine bootstrap traffic.
const PI2_ENCLAVE_RE = /^\/(api|api-server\/api)\/pi2-enclave(\/|$)/;

const LOOT_RE = /^\/(api|api-server\/api)\/loot(\/|$)/;
const LOOT_PUBLIC_RE = /^\/(api|api-server\/api)\/loot\/(list|pcap\/list)(\/|$)?(\?.*)?$/;

// Platform-auth routes — local account system for offline / customer-owned deployments.
// These endpoints do NOT use Clerk; they issue platform JWTs signed with SESSION_SECRET.
// The public subset (setup-status, setup, login, accept-invite) must bypass BOTH
// Clerk middleware passes so unauthenticated first-boot requests reach the handlers.
const PLATFORM_PUBLIC_RE = /^\/(api|api-server\/api)\/platform\/(setup-status|setup|login|accept-invite|local-operator|mfa\/(?:verify|enroll\/start|enroll\/confirm)|webauthn\/login\/(?:options|verify)|mac-owner\/(?:challenge|prove|claim|transfer|renew))(\/|$)?(\?.*)?$/;
// Authenticated platform routes (me, users, invite, change-password, mfa, webauthn) also bypass Clerk
// because platform users are not Clerk users — they auth via requirePlatformAuth instead.
const PLATFORM_AUTH_RE = /^\/(api|api-server\/api)\/platform\/(me|users|invite|invites|change-password|mfa|webauthn|hub-evidence|network-nucleus)(\/|$)?(\?.*)?$/;
const EVIDENCE_JACOB_ASK_RE = /^\/(api|api-server\/api)\/evidence\/jacob\/ask(\?.*)?$/;
import { isLocalGovernorAuthPath } from "./lib/local-governor-path.js";
// POST /loot/ingest uses KOJIE_API_KEY bearer — Pi2 loot-sync.sh carries no Clerk session.
const LOOT_INGEST_RE = /^\/(api|api-server\/api)\/loot\/ingest(\/|$)?(\?.*)?$/;
// Audit log export — uses X-Admin-Key or platform JWT, never Clerk.
const AUDIT_EXPORT_RE = /^\/(api|api-server\/api)\/audit\/export(\/|$)?(\?.*)?$/;
// Pi2 evidence machine writes authenticate their Ed25519 receipt in the route.
const PI2_EVIDENCE_MACHINE_POST_RE = /^\/(api|api-server\/api)\/telemetry\/pi2\/evidence\/(?:upload|finding)$/;
// These operator-only Pi routes authenticate locally and support offline Hub
// platform JWTs. Skip Clerk decoration only for a verified platform token;
// Clerk requests still pass through to getAuth for allowlisted-admin checks.
const PI_OPERATOR_ADMIN_RE = /^\/(api|api-server\/api)\/telemetry\/(lan-discovery(?:\/probe)?|hub-local\/signed-fleet\/mine|alerts\/mine|pi2\/(enrollment-kit|nearby|bootstrap-tokens(?:\/[^/]+\/status)?|evidence\/(?:mine|global|[0-9a-f-]{36}\/download)|campaign-bindings(?:\/owners)?|active-campaign-bindings|campaign-posture\/mine)|signed-fleet(?:\/(?:mine|global))?|node-identities(?:\/(?:mine|global))?|node-keys(?:\/[^/]+\/revoke)?|my-node-keys\/[^/]+\/[^/]+\/revoke|(?:nodes|packets|status|stream(?:\/global)?)|receipts\/\d+\/proof)$/;

function isVerifiedPlatformEvidenceJacobRequest(req: Request): boolean {
  if (req.method !== "POST" || !EVIDENCE_JACOB_ASK_RE.test(req.originalUrl.split("?")[0])) return false;
  const authorization = req.headers.authorization;
  const token = (Array.isArray(authorization) ? authorization[0] : authorization)
    ?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  return !!token && verifyPlatformToken(token) !== null;
}

function isPlatformPiOperatorRequest(req: Request): boolean {
  if (!PI_OPERATOR_ADMIN_RE.test(req.originalUrl.split("?")[0])) return false;
  const authorization = req.headers.authorization;
  const token = (Array.isArray(authorization) ? authorization[0] : authorization)
    ?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  return !!token && verifyPlatformToken(token) !== null;
}

const PI_EXCHANGE_OWNER_BROWSER_RE = /^\/(?:api|api-server\/api)\/telemetry\/(?:nodes|packets|status|stream|edge\/hosted-presence\/installer|edge\/pairing-tickets)$/;

function isVerifiedExchangePiOwnerRequest(req: Request): boolean {
  // Only owner routes; never global/admin routes. Keep cookie-bearing requests
  // in Clerk so the router can reject conflicting cookie/exchange subjects.
  if (req.headers.cookie || !PI_EXCHANGE_OWNER_BROWSER_RE.test(req.originalUrl.split("?")[0])) return false;
  if (req.method !== "GET" && !(req.method === "POST" && req.path.endsWith("/edge/pairing-tickets"))) return false;
  const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  return !!token && !!verifyToken(token)?.verifiedClerkUserId;
}

app.use((req: Request, res: Response, next: NextFunction) => {
  // Exact native event POSTs still require enrolled Ed25519 verification in
  // their handlers. No enrollment, lifecycle or evidence-read paths are exempt.
  if (isNucleusFieldSignedPost(req.method, req.originalUrl)) return next();
  if (handleOfflineNucleusAuth(req, res, next)) return;
  if (skipOfflineClerkDecoration(req, res, next)) return;
  if (isPentestPiKeyReadPath(req.method, req.originalUrl)) return next();
  if (isVerifiedLocalOperatorRequest(req)) return next();
  if (isPlatformPiOperatorRequest(req) || isVerifiedExchangePiOwnerRequest(req)) return next();
  if (!process.env.CLERK_SECRET_KEY && PI_EXCHANGE_OWNER_BROWSER_RE.test(req.originalUrl.split("?")[0])) {
    return res.status(401).json({ error: "local_hub_sign_in_required" });
  }
  if (!process.env.CLERK_SECRET_KEY && isOfflineFleetBrowserReadPath(req.method, req.originalUrl)) {
    return res.status(401).json({ error: "local_hub_sign_in_required" });
  }
  // Edge enrollment and beacons authenticate inside pi-telemetry.ts using the
  // one-time pairing ticket and enrolled Ed25519 key respectively.
  if (req.method === "POST" && EDGE_PRESENCE_M2M_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Desktop agents are machine clients with no Clerk session. The four exact
  // POST routes authenticate inside desktop-agent.ts using either a one-time
  // enrollment ticket or the enrolled node credential.
  if (req.method === "POST" && DESKTOP_AGENT_M2M_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "POST" && PI2_EVIDENCE_MACHINE_POST_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if ((req.method === "GET" || req.method === "POST") &&
      PI_ORCHESTRATION_M2M_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "POST" && FIELD_WRITE_PATHS.has(req.path)) {
    const apiKey = process.env.OTCOMPLY_API_KEY;
    const bearer     = req.headers["authorization"]?.replace(/^Bearer\s+/i, "");
    if (apiKey && bearer && bearer === apiKey) return next();
  }
  // Pi Fleet write paths (FAM-PCT + FAM-PMN) — authenticated with KOJIE_API_KEY.
  if (req.method === "POST" && PI_WRITE_PATHS_RE.test(req.originalUrl.split("?")[0])) {
    const kojieKey = process.env.KOJIE_API_KEY;
    const bearer     = req.headers["authorization"]?.replace(/^Bearer\s+/i, "");
    const isEdgeHeartbeat = /^\/(api|api-server\/api)\/telemetry\/edge-heartbeat$/
      .test(req.originalUrl.split("?")[0]);
    const edgeApiKey = isEdgeHeartbeat ? req.header("x-api-key") : undefined;
    if (kojieKey && ((bearer && bearer === kojieKey) || (edgeApiKey && edgeApiKey === kojieKey))) return next();
  }
  // PTEX pentest nodes use PENTEST_API_KEY — accepted only for the two PTEX
  // write paths (checkin + heartbeat) to enforce least-privilege.
  const PTEX_PATHS_RE = /^\/(api|api-server\/api)\/(kojie\/pentest\/checkin|pi-telemetry\/heartbeat)(\/|$)?(\?.*)?$/;
  if (req.method === "POST" && PTEX_PATHS_RE.test(req.originalUrl.split("?")[0])) {
    const pentestKey = process.env.PENTEST_API_KEY;
    const bearer     = req.headers["authorization"]?.replace(/^Bearer\s+/i, "");
    if (pentestKey && bearer && bearer === pentestKey) return next();
  }
  // CRM read-only routes are public — skip Clerk entirely so the guardian-crm
  // frontend can call them without a signed-in session.
  if (req.method === "GET" && CRM_PUBLIC_READ_PREFIX_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "GET" && WHITE_LABEL_KEY_STATUS_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Pi node status/fleet — non-secret operational metadata polled by operators
  // and the Guardian QS dashboard without a signed-in session.
  if (req.method === "GET" && PI_NODE_PUBLIC_READS_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Pi Dashboard kiosk + system-stats — Pi has no browser session.
  if (req.method === "GET" && PI_DASHBOARD_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // FPE AI Governor — called from Vite dev without a Clerk session.
  if (FPE_GOVERNOR_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Kojie Pi m2m paths — x-api-key gated; Pi nodes carry no Clerk session.
  if (KOJIE_M2M_PATHS_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // GP_RTOS public read endpoints — Pi devices and gpos-install.sh have no session.
  if (req.method === "GET" && GP_RTOS_PUBLIC_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // GP_RTOS dispatch — POST, but gated by KOJIE_API_KEY inside the handler.
  if (req.method === "POST" && GP_RTOS_DISPATCH_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // ARTrails VCG Bridge — ARtrails.replit.app has no Clerk session.
  if (req.method === "GET" && ARTB_PUBLIC_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "POST" && ARTB_WRITE_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // InstallerPi Enclave — all sub-paths bypass Clerk; route handler enforces gate.
  if (INSTALLER_PI_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (PI2_ENCLAVE_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Platform auth — local account system (offline / customer-owned Hub).
  // These routes issue and verify platform JWTs using SESSION_SECRET; they have
  // no dependency on Clerk and must bypass both Clerk middleware passes.
  if (PLATFORM_PUBLIC_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (PLATFORM_AUTH_RE.test(req.originalUrl.split("?")[0]) || isLocalGovernorAuthPath(req.originalUrl) || isLocalPiInventoryPath(req.method, req.originalUrl) || isVerifiedPlatformEvidenceJacobRequest(req)) {
    return next();
  }
  // These exact metadata-only readiness probes are public and must work on an
  // offline Hub with no Clerk keys. All other SpiderClaw/audit paths retain
  // their normal authentication and route-level gates.
  if (isOfflineReadinessProbe(req.method, req.originalUrl)) {
    return next();
  }
  // Only the two static Overwatch catalog GETs (plus their preview aliases)
  // bypass Clerk here; observation routes continue through normal auth.
  if (isPublicOverwatchCatalogPath(req.method, req.originalUrl)) {
    return next();
  }
  // Loot Ingest API — Pi2 nodes carry no Clerk session; requireApiKey is the gate.
  // LOOT_RE covers all loot sub-paths (list, pcap/list, pcap/upload, pcap/download,
  // ingest, by-id) so POST /pcap/upload and GET /pcap/download are not blocked.
  if (LOOT_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Audit log export — gated by X-Admin-Key or platform JWT inside the handler.
  if (req.method === "GET" && AUDIT_EXPORT_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Fall through to Clerk for everything else (including unauthenticated field calls)
  return (clerkMiddleware((req) => ({
    publishableKey: process.env.NODE_ENV === "development" ? process.env.CLERK_PUBLISHABLE_KEY : publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })) as express.RequestHandler)(req, res, next);
});

// ── Clerk session decoration ────────────────────────────────────────────────
// Reads the Clerk session cookie (web) or Bearer token (mobile) and attaches
// the auth state to the request. Does NOT enforce auth — individual routes
// call `getAuth(req)` and 401 themselves. Used by the MPS Time Tracker routes;
// other artifacts that don't use Clerk are unaffected.
// CRM public-read routes skip both Clerk passes — they are fully anonymous.
app.use((req: Request, res: Response, next: NextFunction) => {
  if (isNucleusFieldSignedPost(req.method, req.originalUrl)) return next();
  if (handleOfflineNucleusAuth(req, res, next)) return;
  if (skipOfflineClerkDecoration(req, res, next)) return;
  if (isPentestPiKeyReadPath(req.method, req.originalUrl)) return next();
  if (isVerifiedLocalOperatorRequest(req)) return next();
  if (isPlatformPiOperatorRequest(req) || isVerifiedExchangePiOwnerRequest(req)) return next();
  if (!process.env.CLERK_SECRET_KEY && PI_EXCHANGE_OWNER_BROWSER_RE.test(req.originalUrl.split("?")[0])) {
    return res.status(401).json({ error: "local_hub_sign_in_required" });
  }
  if (req.method === "POST" && EDGE_PRESENCE_M2M_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "POST" && DESKTOP_AGENT_M2M_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "POST" && PI2_EVIDENCE_MACHINE_POST_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "GET" && CRM_PUBLIC_READ_PREFIX_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "GET" && WHITE_LABEL_KEY_STATUS_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "GET" && PI_NODE_PUBLIC_READS_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "GET" && PI_DASHBOARD_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (FPE_GOVERNOR_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (KOJIE_M2M_PATHS_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // GP_RTOS — skip second Clerk decoration pass too.
  if (req.method === "GET" && GP_RTOS_PUBLIC_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "POST" && GP_RTOS_DISPATCH_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // ARTrails — skip second Clerk decoration pass.
  if (req.method === "GET" && ARTB_PUBLIC_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (req.method === "POST" && ARTB_WRITE_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // InstallerPi Enclave — skip second Clerk decoration pass; route handler gates itself.
  if (INSTALLER_PI_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (PI2_ENCLAVE_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Platform auth — skip second Clerk decoration pass for both public + authenticated routes.
  if (PLATFORM_PUBLIC_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  if (PLATFORM_AUTH_RE.test(req.originalUrl.split("?")[0]) || isLocalGovernorAuthPath(req.originalUrl) || isLocalPiInventoryPath(req.method, req.originalUrl) || isVerifiedPlatformEvidenceJacobRequest(req)) {
    return next();
  }
  if (isOfflineReadinessProbe(req.method, req.originalUrl)) {
    return next();
  }
  // Keep the exact same metadata-only exception for Clerk session decoration.
  if (isPublicOverwatchCatalogPath(req.method, req.originalUrl)) {
    return next();
  }
  // Loot Ingest API — skip second Clerk decoration pass; requireApiKey gates writes.
  if (LOOT_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  // Audit log export — X-Admin-Key or platform JWT; skip both Clerk passes.
  if (req.method === "GET" && AUDIT_EXPORT_RE.test(req.originalUrl.split("?")[0])) {
    return next();
  }
  return (clerkMiddleware((req) => ({
    publishableKey: process.env.NODE_ENV === "development" ? process.env.CLERK_PUBLISHABLE_KEY : publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })) as express.RequestHandler)(req, res, next);
});

// ── Same-origin guard for cookie-auth (MPS Time Tracker) ─────────────────────
// Global CORS allows broad patterns like `*.replit.app` with credentials so
// other artifacts (which use bearer tokens / x-api-key headers) can call across
// deployments. Cookie-based Clerk sessions are different: any allowed origin
// can issue credentialed XHRs with the browser auto-sending our session cookie,
// which is a CSRF/data-exfil risk. For MPS routes specifically, require that
// any cross-origin browser request match the request host (Origin → host).
// Server-to-server and same-origin requests have no Origin header and are
// allowed through.
function mpsSameOriginGuard(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const reqHost = (getClerkProxyHost(req) ?? req.headers.host ?? "").toLowerCase();
    if (originHost && reqHost && originHost === reqHost) return next();
  } catch { /* fall through to deny */ }
  return res.status(403).json({ error: "cross_origin_forbidden" });
}
// MPS Time Tracker: session-cookie auth without Clerk — needs same-origin guard.
// Legal-verify routes use Clerk's own session-cookie CSRF protection + per-route
// requireClerkAuth, so the same-origin guard is redundant there and breaks
// cross-artifact fetches from the verified-legal-ai frontend (different path prefix
// = different host as seen by the Replit proxy → cross_origin_forbidden).
app.use(["/api/mps", "/api-server/api/mps"], mpsSameOriginGuard);

// ── Application routes ──────────────────────────────────────────────────────
// Owner controls need existing verified Hub session decoration, but must precede
// unrelated catch-all routers. Local pairing and feed above remain unchanged.
app.use(createRemoteObserverRouter(true));
app.use(inferenceRequestContext);
app.use("/api", router);
app.use("/api-server/api", router);

// ── 404 handler ─────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: "not_found" });
});

// ── Global error handler ─────────────────────────────────────────────────────
app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
  if (sendAdapterInferenceError(err, res)) return;
  if (err instanceof PromptInjectionError) {
    logger.warn(
      {
        event: "prompt_injection_blocked",
        field: err.fieldName,
        attackType: err.attackType,
        ip: req.ip,
        userAgent: req.headers["user-agent"]?.slice(0, 120),
      },
      "[SECURITY] Prompt injection blocked",
    );
    return res.status(400).json({
      error: "invalid_input",
      message: "Your input contains content that cannot be processed. Please rephrase your question.",
    });
  }
  const { status, body } = apiErrorResponse(err);
  logger.error({ err, status, path: req.path, method: req.method }, "[API Error]");
  res.status(status).json(body);
});

export default app;
