import express, { type Request, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { GetWhiteLabelPilotWorkspaceResponse } from "@workspace/api-zod";
import { checkSubmission, sameIdentity, submissionSchema, type Authority, type Identity } from "./authority.js";
import type { PilotStore } from "./store.js";

export function createPilotApp(deps: {
  host: string;
  readAuthority: () => Authority;
  authenticate: RequestHandler;
  resolveIdentity: (req: Request) => Promise<Identity | null>;
  store: PilotStore;
  frontend?: RequestHandler;
  now?: () => number;
}) {
  const app = express();
  const now = deps.now ?? Date.now;
  app.disable("x-powered-by");
  app.set("trust proxy", false);
  app.use((req, res, next) => {
    res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" });
    // Ingress must preserve Host and enforce TLS; forwarded headers are not authority.
    if (req.get("host") !== deps.host || req.get("origin") && req.get("origin") !== `https://${deps.host}`) {
      res.status(421).json({ error: "pilot_host_not_allowed" }); return;
    }
    next();
  });

  function authority() {
    const current = deps.readAuthority();
    if (current.host !== deps.host) throw new Error("pilot_authority_host_mismatch");
    return current;
  }

  app.get("/api/white-label-pilot/workspace", deps.authenticate, async (req, res) => {
    const subject = await deps.resolveIdentity(req);
    const current = authority();
    if (!subject || current.suspended || !sameIdentity(current.owner, subject)) {
      res.status(403).json({ error: "pilot_owner_required" }); return;
    }
    const state = await deps.store.snapshot(current);
    // Discard results if authority changed while the database read was in flight.
    if (JSON.stringify(authority()) !== JSON.stringify(current)) {
      res.status(403).json({ error: "pilot_authority_changed" }); return;
    }
    res.json(GetWhiteLabelPilotWorkspaceResponse.parse({
      workspace: { slug: current.workspace, name: state.name },
      hubAssigned: !!current.hub && Date.parse(current.hub.expiresAt) > now(),
      stage: "staging",
      evidence: state.records.slice(0, current.checkpoint.count).reverse().map(row => ({
        id: row.id, hubId: row.hubId, kind: row.kind, outcome: row.outcome, observedAt: row.observedAt,
        receivedAt: row.receivedAt, digest: row.digest, verification: "hub-signature-at-ingest",
      })),
    }));
  });

  app.post("/api/white-label-pilot/evidence", rateLimit({ limit: 120, windowMs: 60_000 }), express.json({ limit: "4kb" }), async (req, res) => {
    const body = submissionSchema.safeParse(req.body);
    if (!body.success) { res.status(400).json({ error: "invalid_pilot_projection" }); return; }
    const current = authority();
    const projection = checkSubmission(current, body.data, now());
    if (!projection) { res.status(403).json({ error: "pilot_submission_denied" }); return; }
    const added = await deps.store.append(current, projection, () =>
      JSON.stringify(authority()) === JSON.stringify(current) && checkSubmission(current, body.data, now()) !== null);
    res.status(added ? 201 : 409).end();
  });

  app.get("/api/white-label-pilot/support", deps.authenticate, async (req, res) => {
    const subject = await deps.resolveIdentity(req);
    const current = authority();
    const grant = current.support;
    const active = () => grant && Date.parse(grant.startsAt) <= now() && now() < Date.parse(grant.expiresAt);
    if (!subject || !grant || !active() || !sameIdentity(grant.identity, subject)) {
      res.status(403).json({ error: "pilot_support_grant_required" }); return;
    }
    await deps.store.auditSupport(current, grant.ticket, subject.subject);
    if (!active() || JSON.stringify(authority()) !== JSON.stringify(current)) {
      res.status(403).json({ error: "pilot_authority_changed" }); return;
    }
    res.json({ ticket: grant.ticket, databaseBinding: "available", expiresAt: grant.expiresAt });
  });

  app.get("/healthz", (_req, res) => { res.json({ status: "ok", stage: "staging", customerReady: false }); });
  if (deps.frontend) app.use(deps.frontend);
  app.use((_req, res) => { res.status(404).json({ error: "pilot_route_not_available" }); });
  app.use(((error, req, res, _next) => {
    req.log?.warn("Pilot request failed closed");
    const status = error.status === 400 || error.status === 413 ? error.status : 503;
    res.status(status).json({ error: "pilot_request_unavailable" });
  }) as express.ErrorRequestHandler);
  return app;
}
