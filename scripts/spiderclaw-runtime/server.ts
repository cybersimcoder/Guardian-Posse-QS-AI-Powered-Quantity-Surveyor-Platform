import express from "express";
import spiderClawCoreRouter from "../../artifacts/api-server/src/routes/spiderclaw-core.js";
import spiderClawFieldRouter from "../../artifacts/api-server/src/routes/spiderclaw-field.js";

const port = Number(process.env.PORT ?? 8080);
const host = process.env.SPIDERCLAW_HOST ?? "127.0.0.1";
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer from 1 through 65535");
}
if (host !== "127.0.0.1" && host !== "::1") {
  throw new Error("SPIDERCLAW_HOST must remain loopback; use an approved local reverse proxy for external ingress");
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));
app.get("/health", (_req, res) => {
  res.json({ service: "spiderclaw", status: "ok" });
});
app.use("/api/spiderclaw", spiderClawFieldRouter);
app.use("/api/spiderclaw", spiderClawCoreRouter);
app.use((_req, res) => res.status(404).json({ error: "not found" }));
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[spiderclaw] request failed", err instanceof Error ? err.message : "unknown error");
  if (!res.headersSent) res.status(500).json({ error: "request failed" });
});

const server = app.listen(port, host, () => {
  console.log(`SpiderClaw listening on ${host}:${port}`);
});
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}