import express from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import quadradisicRouter from "../../artifacts/api-server/src/routes/quadradisic-governor.js";
import {
  buildQuadradisicDecision,
  parseQuadradisicRequest,
  verifyQuadradisicDecision,
} from "../../artifacts/api-server/src/lib/quadradisic-governor.js";

const port = Number(process.env.PORT ?? 8091);
const host = process.env.QGX_HOST ?? "127.0.0.1";
const token = process.env.QGX_OPERATOR_TOKEN ?? "";
const actor = (process.env.QGX_OPERATOR_EMAIL ?? "quadradisic-operator@localhost").trim().toLowerCase();
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be 1..65535");
if (host !== "127.0.0.1" && host !== "::1") throw new Error("QGX_HOST must remain loopback");
if (token.length < 32) throw new Error("QGX_OPERATOR_TOKEN must contain at least 32 characters");
if (!actor.includes("@") || actor.startsWith("unverified:")) throw new Error("QGX_OPERATOR_EMAIL must be a verified operator identity");
const expected = createHash("sha256").update(token).digest();

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));
app.get("/health", (_req, res) => res.json({
  service: "quadradisic-governor",
  status: "process-ready",
  governanceReady: false,
  disclaimer: "Process health does not authorize execution or prove hardware execution.",
}));
const verifiedOperator: express.RequestHandler = (req, res, next) => {
  const supplied = req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const actual = createHash("sha256").update(supplied).digest();
  if (!timingSafeEqual(expected, actual)) {
    return res.status(401).json({ ok: false, ready: false, error: "verified operator token is required" });
  }
  (req as typeof req & { verifiedEmail: string }).verifiedEmail = actor;
  next();
};
app.use("/api/quadradisic", verifiedOperator);
app.get("/api/quadradisic/acceptance/self-test", (_req, res) => {
  const request = parseQuadradisicRequest({
    requestId: "qgx-runtime-self-test",
    actionType: "compliance-analysis",
    modelScope: "bounded-self-test",
    target: "runtime-package",
    inputDigest: createHash("sha256").update("quadradisic-runtime-self-test").digest("hex"),
    selectedTier: "pi-arm",
    resourceBudget: "edge-server",
    policyVersion: "QGX-POLICY-2026-08",
  });
  const decision = buildQuadradisicDecision(request, actor, false);
  const verification = verifyQuadradisicDecision(decision);
  res.json({
    ok: verification.valid && decision.quorum === 4 && decision.authorized === false,
    simulation: true,
    authorizationDecision: false,
    quorum: decision.quorum,
    verification,
    disclaimer: "Self-test proves deterministic policy execution only; it creates no authorization or governance receipt.",
  });
});
app.use("/api/quadradisic", quadradisicRouter);
app.use((_req, res) => res.status(404).json({ error: "not found" }));
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[quadradisic-governor] request failed", error instanceof Error ? error.message : "unknown error");
  if (!res.headersSent) res.status(500).json({ error: "request failed; no authorization is implied" });
});
const server = app.listen(port, host, () => console.log(`Quadradisic Governor listening on ${host}:${port}`));
for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => server.close(() => process.exit(0)));