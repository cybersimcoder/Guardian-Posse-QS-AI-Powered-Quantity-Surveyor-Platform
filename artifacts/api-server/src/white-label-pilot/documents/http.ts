import express, { type Request, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { ZodError } from "zod";
import type { Identity } from "../authority.js";
import { DocumentError } from "./model.js";
import type { DocumentsService } from "./service.js";

export function createDocumentApp(deps: {
  host: string; authenticate: RequestHandler; resolveIdentity(req: Request): Promise<Identity | null>;
  service: DocumentsService; frontend?: RequestHandler;
}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", false);
  app.use((req, res, next) => {
    res.set({
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
    const entryNavigation = (req.method === "GET" || req.method === "HEAD") &&
      ["/", "/documents.html"].includes(req.path) &&
      req.get("sec-fetch-mode") === "navigate" && req.get("sec-fetch-dest") === "document";
    if (req.get("host") !== deps.host || req.get("origin") && req.get("origin") !== `https://${deps.host}` ||
      req.get("sec-fetch-site") === "cross-site" && !entryNavigation) {
      res.status(421).json({ error: "document_host_not_allowed" }); return;
    }
    if (req.method !== "GET" && req.method !== "HEAD" && req.get("origin") !== `https://${deps.host}`) {
      res.status(403).json({ error: "same_origin_required" }); return;
    }
    next();
  });
  app.get("/healthz", (_req, res) => {
    res.json({ status: "ok", product: "white-label-documents", nonCuiOnly: true, customerReady: false });
  });
  app.use("/api", rateLimit({ limit: 120, windowMs: 60_000 }), deps.authenticate);
  app.use("/api", async (req, res, next) => {
    const identity = await deps.resolveIdentity(req);
    if (!identity) { res.status(401).json({ error: "verified_sign_in_required" }); return; }
    res.locals.documentIdentity = identity; next();
  });
  const root = "/api/white-label-documents";
  app.get(`${root}/state`, async (_req, res) => {
    res.json(await deps.service.snapshot(res.locals.documentIdentity));
  });
  app.post(`${root}/uploads`, express.json({ limit: "4kb" }), async (req, res) => {
    res.status(201).json(await deps.service.upload(res.locals.documentIdentity, req.body));
  });
  app.post(`${root}/:id/complete`, async (req, res) => {
    res.json(await deps.service.complete(res.locals.documentIdentity, req.params.id));
  });
  app.post(`${root}/command`, express.json({ limit: "4kb" }), async (req, res) => {
    res.json(await deps.service.change(res.locals.documentIdentity, req.body));
  });
  app.get(`${root}/:id/download`, async (req, res) => {
    const result = await deps.service.download(res.locals.documentIdentity, req.params.id);
    // No redirects, public URLs or same-origin previews, even for HTML disguised as text.
    res.set({
      "Content-Type": "application/octet-stream", "Content-Security-Policy": "sandbox; default-src 'none'",
      "Content-Disposition": `attachment; filename="document"; filename*=UTF-8''${encodeURIComponent(result.name).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16)}`)}`,
      "Content-Length": String(result.bytes.length),
    }).send(result.bytes);
  });
  if (deps.frontend) app.use(deps.frontend);
  app.use((_req, res) => { res.status(404).json({ error: "document_route_not_available" }); });
  app.use(((error, req, res, _next) => {
    req.log?.warn({ event: "document_request_failed" }, "Document request failed");
    const status = error instanceof DocumentError ? error.status : error instanceof ZodError ? 400 :
      error.status === 400 || error.status === 413 ? error.status : 503;
    res.status(status).json({ error: error instanceof DocumentError ? error.message :
      status === 400 ? "invalid_document_request" : "document_service_unavailable" });
  }) as express.ErrorRequestHandler);
  return app;
}
