/**
 * PCM-XLIII: Accountability Assignment Receipt (AAR) routes
 *
 *   POST /api/accountability          — assign a role (creates an AAR receipt)
 *   GET  /api/accountability          — list all active (non-revoked) assignments
 *   GET  /api/accountability/chain    — full AAR chain (latest first)
 *   GET  /api/accountability/:roleId  — fetch the active assignment for a specific role
 *
 * Auth: requireAdmin
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordAccountabilityAssignment,
  getActiveAssignments,
  getAssignmentByRole,
  getAccountabilityChain,
  ROLE_LABELS,
  type AccountabilityRoleId,
} from "../services/accountabilityReceipt.js";

const router: IRouter = Router();

const VALID_ROLE_IDS = Object.keys(ROLE_LABELS) as AccountabilityRoleId[];

const AssignmentSchema = z.object({
  roleId: z.enum(VALID_ROLE_IDS as [AccountabilityRoleId, ...AccountabilityRoleId[]]),
  ownerEmail: z.string().email(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
  scope: z.string().min(10, "Scope must be at least 10 characters"),
  reviewCadence: z.string().min(3),
});

// POST /api/accountability
router.post("/", requireAdmin, async (req, res) => {
  const parsed = AssignmentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const receipt = await recordAccountabilityAssignment(parsed.data);
  if (!receipt) {
    return res.status(500).json({ error: "Failed to record accountability assignment" });
  }

  return res.status(201).json({
    receipt,
    roleLabel: ROLE_LABELS[parsed.data.roleId],
    message: `${ROLE_LABELS[parsed.data.roleId]} assigned to ${parsed.data.ownerEmail} and bound into AAR chain (#${receipt.aarSerial})`,
  });
});

// GET /api/accountability
router.get("/", requireAdmin, async (_req, res) => {
  const assignments = await getActiveAssignments();
  const withLabels = assignments.map((a) => ({
    ...a,
    roleLabel: ROLE_LABELS[a.roleId as AccountabilityRoleId] ?? a.roleId,
  }));
  return res.json({
    assignments: withLabels,
    availableRoles: ROLE_LABELS,
  });
});

// GET /api/accountability/chain
router.get("/chain", requireAdmin, async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 50), 200);
  const chain = await getAccountabilityChain(limit);
  return res.json({
    chain: chain.map((a) => ({
      ...a,
      roleLabel: ROLE_LABELS[a.roleId as AccountabilityRoleId] ?? a.roleId,
    })),
  });
});

// GET /api/accountability/:roleId
router.get("/:roleId", requireAdmin, async (req, res) => {
  const roleId = req.params.roleId as AccountabilityRoleId;
  if (!VALID_ROLE_IDS.includes(roleId)) {
    return res.status(400).json({
      error: "Unknown role",
      validRoles: VALID_ROLE_IDS,
    });
  }
  const assignment = await getAssignmentByRole(roleId);
  if (!assignment) {
    return res.status(404).json({ error: "No active assignment for this role" });
  }
  return res.json({ ...assignment, roleLabel: ROLE_LABELS[roleId] });
});

export default router;
