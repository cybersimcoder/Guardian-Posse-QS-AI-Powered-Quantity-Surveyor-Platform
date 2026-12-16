import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { getApiAuditActor, getUserEmail, requireAuth } from "../middleware/security.js";
import { applyBoundaryCommand, boundaryCommand, boundaryView } from "../services/jacobCmmcBoundary.js";
import { transactBoundary } from "../services/jacobCmmcStore.js";

const router = Router();
function scope(req: Request) {
  const projectId = Number(req.params.projectId);
  if (!Number.isSafeInteger(projectId) || projectId < 1 || projectId > 2147483647) throw Object.assign(new Error("invalid_project_id"), { status: 400 });
  const email = getUserEmail(req);
  const actor = getApiAuditActor(req, email);
  if (!email || !actor.subject || actor.kind !== "authenticated-account") {
    throw Object.assign(new Error("authenticated_account_required_no_automatic_installation_authority"), { status: 403 });
  }
  return { projectId, email, accountScope: crypto.createHash("sha256").update(JSON.stringify([actor.source, actor.subject])).digest("hex") };
}
function failure(res: Response, error: unknown) {
  const e = error as { status?: number; message?: string };
  const status = [400, 403, 404, 409].includes(e.status ?? 0) ? e.status! : 503;
  res.status(status).json({ error: status === 503 ? "workspace_unavailable_commit_not_confirmed_reload_before_retry" : e.message });
}
router.get("/jacob-cmmc/projects/:projectId", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    const { projectId, email, accountScope } = scope(req);
    res.json(await transactBoundary(projectId, email, accountScope, state => ({ state, result: boundaryView(state, projectId) })));
  } catch (error) { failure(res, error); }
});
router.post("/jacob-cmmc/projects/:projectId", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const parsed = boundaryCommand.safeParse(req.body);
  // Fixed enums only. Neither unknown-classification content nor caller-supplied
  // telemetry, filenames, hashes, URLs, prompts or evidence bytes enter storage.
  if (!parsed.success) { res.status(400).json({ error: "invalid_non_cui_workspace_command" }); return; }
  try {
    const { projectId, email, accountScope } = scope(req);
    const command = parsed.data;
    const result = await transactBoundary(projectId, email, accountScope, state => {
      const changed = applyBoundaryCommand(state, command, new Date().toISOString());
      return { state: changed.state, result: { ...boundaryView(changed.state, projectId), projection: changed.projection } };
    });
    res.json(result);
  } catch (error) { failure(res, error); }
});
export default router;
