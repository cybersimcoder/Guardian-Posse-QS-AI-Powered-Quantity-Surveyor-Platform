import { Router, type IRouter, type Request, type RequestHandler } from "express";
import {
  CreateDcglRegulatoryCalculationRunResponse,
  GetMyDcglRegulatoryCalculationRunParams,
  GetMyDcglRegulatoryCalculationRunResponse,
  ListMyDcglRegulatoryCalculationRunsQueryParams,
  ListMyDcglRegulatoryCalculationRunsResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middleware/security.js";
import {
  dcglRunStore,
  dcglRequestSchema,
  DcglRunConflictError,
  DcglRunIntegrityError,
  DcglRunValidationError,
  prepareDcglRun,
  toDcglRunResponse,
  type DcglRunStore,
} from "../services/regulatoryCalculationRuns.js";

interface RouterDependencies {
  authenticate: RequestHandler;
  store: DcglRunStore;
}

function verifiedActor(req: Request): string | null {
  const email = (req as Request & { verifiedEmail?: unknown }).verifiedEmail;
  return typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null;
}

function reportStoreFailure(req: Request, error: unknown): void {
  (req as Request & { log?: { error: (object: object, message: string) => void } })
    .log?.error({ err: error }, "Regulatory calculation run storage failed");
}

export function createRegulatoryCalculationRunsRouter(
  dependencies: RouterDependencies = { authenticate: requireAuth, store: dcglRunStore },
): IRouter {
  const router: IRouter = Router();

  router.post("/regulatory-calculation-runs/dcgl", dependencies.authenticate, async (req, res): Promise<void> => {
    const actorEmail = verifiedActor(req);
    if (!actorEmail) {
      res.status(401).json({ error: "Authenticated session identity is required." });
      return;
    }

    const parsed = dcglRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ error: "Invalid DCGL screening run input.", issues: parsed.error.issues });
      return;
    }

    try {
      const prepared = prepareDcglRun(actorEmail, parsed.data);
      const result = await dependencies.store.insertOrGet(prepared);
      const response = CreateDcglRegulatoryCalculationRunResponse.parse({
        idempotent: result.idempotent,
        run: toDcglRunResponse(result.record),
      });
      res.status(result.idempotent ? 200 : 201).json(response);
    } catch (error) {
      if (error instanceof DcglRunConflictError) {
        res.status(409).json({ error: "Idempotency key is already bound to a different DCGL screening run." });
        return;
      }
      if (error instanceof DcglRunValidationError) {
        res.status(422).json({ error: error.message });
        return;
      }
      reportStoreFailure(req, error);
      const errorCode = error instanceof DcglRunIntegrityError ? "dcgl_run_integrity_check_failed" : "dcgl_run_store_unavailable";
      res.status(503).json({ error: errorCode });
    }
  });

  router.get("/regulatory-calculation-runs/dcgl", dependencies.authenticate, async (req, res): Promise<void> => {
    const actorEmail = verifiedActor(req);
    if (!actorEmail) {
      res.status(401).json({ error: "Authenticated session identity is required." });
      return;
    }
    const parsed = ListMyDcglRegulatoryCalculationRunsQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid limit." });
      return;
    }

    try {
      const response = ListMyDcglRegulatoryCalculationRunsResponse.parse({
        runs: (await dependencies.store.listOwner(actorEmail, parsed.data.limit)).map(toDcglRunResponse),
      });
      res.json(response);
    } catch (error) {
      reportStoreFailure(req, error);
      const errorCode = error instanceof DcglRunIntegrityError ? "dcgl_run_integrity_check_failed" : "dcgl_run_store_unavailable";
      res.status(503).json({ error: errorCode });
    }
  });

  router.get("/regulatory-calculation-runs/dcgl/:runId", dependencies.authenticate, async (req, res): Promise<void> => {
    const actorEmail = verifiedActor(req);
    if (!actorEmail) {
      res.status(401).json({ error: "Authenticated session identity is required." });
      return;
    }
    const parsed = GetMyDcglRegulatoryCalculationRunParams.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid runId." });
      return;
    }

    try {
      const record = await dependencies.store.getOwner(actorEmail, parsed.data.runId);
      if (!record) {
        res.status(404).json({ error: "DCGL screening run not found." });
        return;
      }
      res.json(GetMyDcglRegulatoryCalculationRunResponse.parse(toDcglRunResponse(record)));
    } catch (error) {
      reportStoreFailure(req, error);
      const errorCode = error instanceof DcglRunIntegrityError ? "dcgl_run_integrity_check_failed" : "dcgl_run_store_unavailable";
      res.status(503).json({ error: errorCode });
    }
  });

  return router;
}

export default createRegulatoryCalculationRunsRouter();