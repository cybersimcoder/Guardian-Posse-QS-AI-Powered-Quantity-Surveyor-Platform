/**
 * Verification Enclave — entrypoint.
 *
 * Run via: ENCLAVE_OFFLINE=1 PORT=8099 tsx ./src/enclave/server.ts
 * (or `pnpm --filter @workspace/api-server run enclave`)
 *
 * This is the process that ships in the air-gap Docker bundle. It serves ONLY
 * the verification surface (see routes.ts) and, in offline mode, runs behind
 * the egress guard installed by enclaveBootstrap.
 */
import "./enclaveBootstrap.js"; // MUST be first — installs egress guard
import express, {
  type Express,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import https from "node:https";
import fs from "node:fs";
import { buildEnclaveRouter } from "./routes.js";
import { getEgressStats } from "./egressGuard.js";
import { enclaveInfo } from "./config.js";
import { runMonitor } from "./monitor.js";
import { renderPostureHtml, type PostureView } from "./posture.js";

const app: Express = express();
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
const cuiUiOrigins = new Set(
  (process.env.CUI_UI_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean),
);
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (!origin) return next();
  if (!cuiUiOrigins.has(origin)) return res.status(403).json({ error: "cui_origin_not_authorized" });
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "2mb" }));
app.use(
  rateLimit({
    windowMs: 60_000,
    max: 200,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: (req) => req.path === "/health",
  }),
);

const health = (_req: Request, res: Response) =>
  res.json({ status: "ok", mode: "enclave", ts: Date.now(), uptime: process.uptime() });
app.get("/health", health);
app.get("/api/health", health);
app.get("/api-server/api/health", health);

// Runtime attestation of the enclave posture: offline flag, allowlist, the live
// egress counters (blocked attempts are evidence the guard is enforcing), and
// the crypto attestation (FIPS mode on/off — honest, never a CMVP claim, exposed
// under enclaveInfo().crypto).
const status = (_req: Request, res: Response) =>
  res.json({ enclave: enclaveInfo(), egress: getEgressStats() });
app.get("/api/enclave/status", status);
app.get("/api-server/api/enclave/status", status);

// Operator posture dashboard: a read-only HTML rendering of the same honest
// posture as /status plus the live continuous-monitor checks (pass/fail/skip).
// It adds the monitor summary (SBOM age, chain/anchor presence) but no raw
// secrets: monitor error details are reduced to stable reason codes (see
// monitor.ts errCode), and all dynamic values are HTML-escaped on render.
const posture = async (_req: Request, res: Response) => {
  const info = enclaveInfo();
  const egress = getEgressStats();
  const monitor = await runMonitor();
  const view: PostureView = {
    generatedAt: new Date().toISOString(),
    enclave: {
      offline: info.offline,
      node: info.node,
      allowlist: info.allowlist,
      crypto: {
        keyedAlgorithm: info.crypto.keyedAlgorithm,
        fipsModeRequested: info.crypto.fipsModeRequested,
        fipsModeActive: info.crypto.fipsModeActive,
        cmvpValidated: info.crypto.cmvpValidated,
        opensslVersion: info.crypto.opensslVersion,
      },
    },
    egress: {
      installed: egress.installed,
      blocked: egress.blocked,
      allowed: egress.allowed,
      allowlist: egress.allowlist,
    },
    monitor,
  };
  res.type("html").send(renderPostureHtml(view));
};
app.get("/api/enclave/posture", posture);
app.get("/api-server/api/enclave/posture", posture);

const enclaveRouter = buildEnclaveRouter();
app.use("/api", enclaveRouter);
app.use("/api-server/api", enclaveRouter);

app.use((_req, res) => res.status(404).json({ error: "not_found" }));
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const e = err as { status?: number; statusCode?: number; code?: string; message?: string };
  const status = e?.status ?? e?.statusCode ?? (e?.code === "EGRESS_DENIED" ? 502 : 500);
  console.error(`[enclave] ${status}`, e?.message ?? err);
  res.status(status).json({ error: e?.message ?? "internal_server_error", code: e?.code });
});

const port = Number(process.env.PORT ?? 8099);
const tlsPaths = {
  cert: process.env.CUI_TLS_CERT_PATH,
  key: process.env.CUI_TLS_KEY_PATH,
  ca: process.env.CUI_TLS_CLIENT_CA_PATH,
};
if (tlsPaths.cert || tlsPaths.key || tlsPaths.ca) {
  if (!tlsPaths.cert || !tlsPaths.key || !tlsPaths.ca) {
    throw new Error("CUI mutual TLS requires CUI_TLS_CERT_PATH, CUI_TLS_KEY_PATH, and CUI_TLS_CLIENT_CA_PATH");
  }
  https.createServer({
    cert: fs.readFileSync(tlsPaths.cert),
    key: fs.readFileSync(tlsPaths.key),
    ca: fs.readFileSync(tlsPaths.ca),
    requestCert: true,
    rejectUnauthorized: true,
    minVersion: "TLSv1.2",
  }, app).listen(port, () => {
    console.log(`[enclave] Verification enclave listening with mutual TLS on :${port}`);
  });
} else {
  app.listen(port, () => {
    console.log(`[enclave] Verification enclave listening on :${port}; CUI transfer retrieval is unavailable without mutual TLS`);
  });
}

export default app;
