import { Router, type Request, type Response } from "express";
import { db, projectsTable, otcomplyProjectBindingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireClerkAdminOrLegacyAuth } from "../middleware/clerkOrLegacyAdmin.js";
import { getUserEmail, requireAdmin } from "../middleware/security.js";
import { isOTComplyProjectBindingSchemaReady } from "../lib/otcomplyProjectBindingSchema.js";
import {
  ensureOTComplyReadObservationTable,
  getLatestOTComplyReadObservation,
  persistOTComplyReadObservationIfBound,
  probeOTComplyReadObservation,
  type OTComplyReadObservation,
} from "../services/otcomplyReadObservation.js";

const router = Router();
const BASE_PATH = "/evidence/otcomply/read-observation";

export interface OTComplyReadObservationBinding {
  projectId: number;
  clientId: string | null;
}

export interface OTComplyReadObservationRouteDependencies {
  resolveBinding(projectId: number): Promise<OTComplyReadObservationBinding | null>;
  getLatest(projectId: number, clientId: string): Promise<OTComplyReadObservation | null>;
  ensureStore(): Promise<void>;
  probe(input: { projectId: number; clientId: string; actorEmail: string }): Promise<OTComplyReadObservation>;
  persist(observation: OTComplyReadObservation): Promise<boolean>;
}

const defaultDependencies: OTComplyReadObservationRouteDependencies = {
  async resolveBinding(projectId) {
    if (!isOTComplyProjectBindingSchemaReady()) throw new Error("project_binding_schema_unavailable");
    const [project] = await db.select({ id: projectsTable.id })
      .from(projectsTable)
      .where(eq(projectsTable.id, projectId))
      .limit(1);
    if (!project) return null;
    const [binding] = await db.select({
      projectId: otcomplyProjectBindingsTable.projectId,
      clientId: otcomplyProjectBindingsTable.clientId,
    })
      .from(otcomplyProjectBindingsTable)
      .where(eq(otcomplyProjectBindingsTable.projectId, projectId))
      .limit(1);
    if (!binding || binding.projectId !== project.id) return { projectId: project.id, clientId: null };
    return { projectId: binding.projectId, clientId: binding.clientId };
  },
  getLatest: getLatestOTComplyReadObservation,
  ensureStore: ensureOTComplyReadObservationTable,
  probe: probeOTComplyReadObservation,
  persist: persistOTComplyReadObservationIfBound,
};

export function createOTComplyReadObservationRouter(
  dependencies: OTComplyReadObservationRouteDependencies = defaultDependencies,
) {
  const route = Router();
  const auth = [requireClerkAdminOrLegacyAuth, requireAdmin] as const;

  route.get(BASE_PATH, ...auth, async (req: Request, res: Response): Promise<void> => {
    const actorEmail = getUserEmail(req);
    if (!actorEmail) { res.status(401).json({ error: "auth_required" }); return; }
    if (req.query.clientId !== undefined) {
      res.status(400).json({ error: "client_id_not_accepted" }); return;
    }
    const projectId = Number(req.query.projectId);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      res.status(400).json({ error: "invalid_project_id" }); return;
    }

    try {
      const binding = await dependencies.resolveBinding(projectId);
      if (!binding) { res.status(404).json({ error: "project_not_found" }); return; }
      if (!binding.clientId) { res.status(409).json({ error: "project_binding_required" }); return; }
      await dependencies.ensureStore();
      const observation = await dependencies.getLatest(binding.projectId, binding.clientId);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        projectId: binding.projectId,
        clientId: binding.clientId,
        observation,
        outboundBoundary: {
          receipt: "not_observed",
          providerReview: "unknown",
          approval: "unknown",
        },
      });
    } catch (error) {
      const unavailable = error instanceof Error && error.message === "project_binding_schema_unavailable"
        ? "project_binding_unavailable"
        : "observation_store_unavailable";
      res.status(503).json({ error: unavailable });
    }
  });

  route.post(`${BASE_PATH}/check`, ...auth, async (req: Request, res: Response): Promise<void> => {
    const actorEmail = getUserEmail(req);
    if (!actorEmail) { res.status(401).json({ error: "auth_required" }); return; }
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, "clientId")) {
      res.status(400).json({ error: "client_id_not_accepted" }); return;
    }
    const projectId = Number(req.body?.projectId);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      res.status(400).json({ error: "invalid_project_id" }); return;
    }

    let binding: OTComplyReadObservationBinding | null;
    try {
      binding = await dependencies.resolveBinding(projectId);
      if (!binding) { res.status(404).json({ error: "project_not_found" }); return; }
      if (!binding.clientId) { res.status(409).json({ error: "project_binding_required" }); return; }
      // Fail before the external read if durable local storage is unavailable.
      await dependencies.ensureStore();
    } catch (error) {
      const unavailable = error instanceof Error && error.message === "project_binding_schema_unavailable"
        ? "project_binding_unavailable"
        : "observation_store_unavailable";
      res.status(503).json({ error: unavailable });
      return;
    }

    let observation: OTComplyReadObservation;
    try {
      observation = await dependencies.probe({
        projectId: binding.projectId,
        clientId: binding.clientId,
        actorEmail,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      res.status(reason === "otcomply_origin_not_allowed" ? 503 : 502).json({
        error: reason === "otcomply_origin_not_allowed"
          ? "otcomply_origin_not_allowed"
          : "observation_probe_failed",
      });
      return;
    }

    try {
      // Verify that the bound destination did not change while the upstream
      // GETs were in flight. The persistence statement also checks the current
      // durable binding atomically, so neither result can be attached to a new
      // destination.
      const currentBinding = await dependencies.resolveBinding(projectId);
      if (
        !currentBinding
        || currentBinding.projectId !== binding.projectId
        || currentBinding.clientId !== binding.clientId
      ) {
        res.status(409).json({ error: "project_binding_changed" });
        return;
      }
      if (!await dependencies.persist(observation)) {
        res.status(409).json({ error: "project_binding_changed" });
        return;
      }
    } catch {
      res.status(503).json({ error: "observation_store_unavailable" });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      projectId: binding.projectId,
      clientId: binding.clientId,
      observation,
      outboundBoundary: {
        receipt: "not_observed",
        providerReview: "unknown",
        approval: "unknown",
      },
    });
  });

  return route;
}

export default createOTComplyReadObservationRouter();