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
import { buildEnclaveRouter } from "./routes.js";
import { getEgressStats } from "./egressGuard.js";
import { enclaveInfo } from "./config.js";

const app: Express = express();
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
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
app.listen(port, () => {
  console.log(`[enclave] Verification enclave listening on :${port}`);
});

export default app;
