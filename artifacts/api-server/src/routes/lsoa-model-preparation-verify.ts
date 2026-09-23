import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import { verifyPreparationTicket } from "./sovereign-package.js";

const router = Router();

type PreparationRow = {
  preparation_id?: unknown;
  status?: unknown;
  training_mode?: unknown;
  mode?: unknown;
  request_json?: unknown;
};

/**
 * This deliberately has no owner/auth context: possession of the signed plan
 * ticket is the authorization for this narrow native-agent read.  Keep all
 * checks here so adding a second caller cannot accidentally weaken the route.
 */
export function isAuthenticReadyLoraOfflineTicket(
  row: PreparationRow,
  preparationId: string,
  planTicket: string,
): boolean {
  if (
    row.preparation_id !== preparationId ||
    row.status !== "READY_TO_EXECUTE" ||
    row.training_mode !== "lora" ||
    row.mode !== "offline" ||
    !row.request_json ||
    typeof row.request_json !== "object" ||
    Array.isArray(row.request_json)
  ) return false;

  const request = row.request_json as Record<string, unknown>;
  if (request.planTicket !== planTicket) return false;
  const ticketPayload = request.ticketPayload;
  if (
    !ticketPayload ||
    typeof ticketPayload !== "object" ||
    Array.isArray(ticketPayload)
  ) return false;
  const payload = ticketPayload as Record<string, unknown>;
  if (
    payload.preparationId !== preparationId ||
    payload.trainingMode !== "lora" ||
    payload.mode !== "offline"
  ) return false;

  try {
    return verifyPreparationTicket(planTicket, payload);
  } catch {
    // Missing signing configuration and malformed claims are indistinguishable
    // from an invalid ticket to this public endpoint.
    return false;
  }
}

function deny(res: Response) {
  return res.status(403).json({ error: "Forbidden" });
}

router.post("/lsoa/model-preparation/verify-ticket", async (req: Request, res: Response) => {
  const preparationId = req.body?.preparationId;
  const planTicket = req.body?.planTicket;
  if (
    typeof preparationId !== "string" ||
    preparationId.length === 0 ||
    preparationId.length > 256 ||
    typeof planTicket !== "string" ||
    planTicket.length === 0 ||
    planTicket.length > 16_384
  ) return deny(res);

  try {
    // The JSON containment predicate is intentionally exact on the signed
    // ticket string; no wildcard/root route is involved.
    const result = await pool.query<PreparationRow>(
      `SELECT preparation_id, status, training_mode, mode, request_json
         FROM sovereign_model_preparations
        WHERE preparation_id = $1
          AND request_json->>'planTicket' = $2
        LIMIT 1`,
      [preparationId, planTicket],
    );
    const row = result.rows[0];
    if (!row || !isAuthenticReadyLoraOfflineTicket(row, preparationId, planTicket)) {
      return deny(res);
    }
    return res.json({ verified: true, preparationId });
  } catch {
    return deny(res);
  }
});

export default router;