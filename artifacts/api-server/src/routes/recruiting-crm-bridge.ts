import { Router, type Request, type Response } from "express";
import {
  BridgeRecruitingCandidateToCrmBody, BridgeRecruitingCandidateToCrmResponse,
  ListCrmCandidatesQueryParams, ListCrmCandidatesResponse,
  GetCrmCandidateRelationshipParams, GetCrmCandidateRelationshipQueryParams, GetCrmCandidateRelationshipResponse,
  FindRecruitingCandidateCrmLinkParams, FindRecruitingCandidateCrmLinkResponse,
  UpdateCrmCandidateRelationshipBody, UpdateCrmCandidateRelationshipResponse,
} from "@workspace/api-zod";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import {
  bridgeRecruitingCandidate, listCrmCandidateRelationships, getCrmCandidateRelationship,
  updateCrmCandidateRelationship, findOwnedCandidateCrmLink, CandidateBridgeError,
} from "../services/recruitingCrmBridge.js";

export const recruitingCrmBridgeRouter = Router();
const actor = (req: Request) => {
  const email = (req as Request & { verifiedEmail?: string }).verifiedEmail;
  return typeof email === "string" && email.includes("@") ? email.trim().toLowerCase() : null;
};
const failure = (res: Response, error: unknown) => {
  res.status(error instanceof CandidateBridgeError ? error.statusCode : 503).json({
    error: error instanceof CandidateBridgeError ? error.message : "Candidate bridge unavailable. No successful result is available.",
  });
};
recruitingCrmBridgeRouter.post("/recruiter/crm-candidates", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const email = actor(req);
  if (!email) { res.status(401).json({ error: "Verified operator email required." }); return; }
  const body = BridgeRecruitingCandidateToCrmBody.strict().safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Confirm a real candidate and sharing; provide valid candidate and optional CRM contact IDs." }); return; }
  try { res.json(BridgeRecruitingCandidateToCrmResponse.parse(await bridgeRecruitingCandidate(email, body.data))); }
  catch (error) { failure(res,error); }
});

recruitingCrmBridgeRouter.get("/recruiter/crm-candidates/:contactId", requireAuth, requireAdmin, async (req,res): Promise<void> => {
  const email = actor(req);
  if (!email) { res.status(401).json({ error: "Verified operator email required." }); return; }
  const params = FindRecruitingCandidateCrmLinkParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid candidate ID." }); return; }
  try { res.json(FindRecruitingCandidateCrmLinkResponse.parse({ candidate: await findOwnedCandidateCrmLink(email,params.data.contactId) })); }
  catch (error) { failure(res,error); }
});

// All signed-in CRM users can read and update shared relationships. This does
// not grant access to the owner's Talent Scout endpoints or resume downloads.
recruitingCrmBridgeRouter.get("/crm/candidates", requireAuth, async (req,res): Promise<void> => {
  const query = ListCrmCandidatesQueryParams.strict().safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: "Invalid candidate pagination." }); return; }
  try { res.json(ListCrmCandidatesResponse.parse(await listCrmCandidateRelationships(query.data.limit,query.data.beforeId))); }
  catch (error) { failure(res,error); }
});
recruitingCrmBridgeRouter.get("/crm/candidates/:id", requireAuth, async (req,res): Promise<void> => {
  const params = GetCrmCandidateRelationshipParams.safeParse(req.params);
  const query = GetCrmCandidateRelationshipQueryParams.strict().safeParse(req.query);
  if (!params.success || !query.success) { res.status(400).json({ error: "Invalid candidate or history cursor." }); return; }
  try { res.json(GetCrmCandidateRelationshipResponse.parse(await getCrmCandidateRelationship(params.data.id,query.data.beforeEventId))); }
  catch (error) { failure(res,error); }
});
recruitingCrmBridgeRouter.patch("/crm/candidates/:id", requireAuth, async (req,res): Promise<void> => {
  const email = actor(req);
  if (!email) { res.status(401).json({ error: "Verified CRM actor required." }); return; }
  const params = GetCrmCandidateRelationshipParams.safeParse(req.params);
  // HTTP has ISO strings; generated validators deliberately use Date objects.
  const raw = req.body;
  const adapted = raw && typeof raw === "object" && !Array.isArray(raw)
    ? { ...raw, ...(typeof raw.nextFollowUpAt === "string" ? { nextFollowUpAt: new Date(raw.nextFollowUpAt) } : {}) }
    : raw;
  const body = UpdateCrmCandidateRelationshipBody.strict().safeParse(adapted);
  if (!params.success || !body.success || !body.data.notes.trim()) {
    res.status(400).json({ error: "A valid candidate, nonblank note, supported stage and valid follow-up date are required." }); return;
  }
  try { res.json(UpdateCrmCandidateRelationshipResponse.parse(await updateCrmCandidateRelationship(params.data.id,email,body.data))); }
  catch (error) { failure(res,error); }
});
