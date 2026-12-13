import { createHash } from "crypto";
import { Router, type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "express-rate-limit";
import { eq } from "drizzle-orm";
import { AskEvidenceJacobBody } from "@workspace/api-zod";
import { db, pool, platformUsersTable } from "@workspace/db";
import {
  requireAuth,
  getUserEmail,
  verifyPlatformToken,
  localOperatorTokenRequestAllowed,
} from "../middleware/security.js";
import { draftEvidenceJacobAnswer, EvidenceJacobError } from "../services/evidenceJacob.js";

export function fingerprintJacobQuestion(question: string): string {
  return createHash("sha256").update(question.trim()).digest("hex");
}

export interface JacobEvidenceRecordInput {
  ownerEmail: string;
  track: string;
  topicId: string;
  questionFingerprint: string;
  sourceIds: string[];
  reviewStatus: "needs_human_review";
  providerMode: string;
  createdAt: Date;
}

export async function recordJacobEvidenceAnswerInDb(entry: JacobEvidenceRecordInput): Promise<void> {
  await pool.query(
    `INSERT INTO jacob_evidence_answers
       (owner_email, track, topic_id, question_fingerprint, source_ids, review_status, provider_mode, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      entry.ownerEmail.trim().toLowerCase(),
      entry.track,
      entry.topicId,
      entry.questionFingerprint,
      entry.sourceIds,
      entry.reviewStatus,
      entry.providerMode,
      entry.createdAt.toISOString(),
    ],
  );
}

export interface EvidenceJacobRouterDeps {
  draftAnswer: typeof draftEvidenceJacobAnswer;
  recordAnswer: (entry: JacobEvidenceRecordInput) => Promise<void>;
  lookupPlatformAccount?: (userId: string) => Promise<{ active: boolean; email: string } | null>;
}

async function defaultLookupPlatformAccount(userId: string): Promise<{ active: boolean; email: string } | null> {
  const [row] = await db
    .select({ active: platformUsersTable.active, email: platformUsersTable.email })
    .from(platformUsersTable)
    .where(eq(platformUsersTable.id, userId))
    .limit(1);
  return row ?? null;
}

function requireEvidenceJacobAuth(
  lookupPlatformAccount: (userId: string) => Promise<{ active: boolean; email: string } | null>,
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers["authorization"] as string | undefined;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const platform = verifyPlatformToken(token);
      if (platform) {
        if (!localOperatorTokenRequestAllowed(req, token)) {
          res.status(403).json({ error: "local_operator_loopback_required" });
          return;
        }
        if (platform.localOperator || platform.macOwner) {
          (req as any).verifiedEmail = platform.email;
          (req as any).verifiedIsAdmin = platform.macOwner === true;
          next();
          return;
        }
        try {
          const account = await lookupPlatformAccount(platform.userId);
          if (!account?.active || account.email.trim().toLowerCase() !== platform.email.trim().toLowerCase()) {
            res.status(403).json({ error: "Your local Hub account is disabled or changed. Sign in again." });
            return;
          }
          (req as any).verifiedEmail = account.email.trim().toLowerCase();
          (req as any).verifiedIsAdmin = ["admin", "superAdmin"].includes(platform.role);
          next();
          return;
        } catch {
          res.status(503).json({ error: "Could not verify your local Hub account right now." });
          return;
        }
      }
    }
    requireAuth(req, res, next);
  };
}

export function createEvidenceJacobRouter(
  deps: EvidenceJacobRouterDeps = {
    draftAnswer: draftEvidenceJacobAnswer,
    recordAnswer: recordJacobEvidenceAnswerInDb,
    lookupPlatformAccount: defaultLookupPlatformAccount,
  },
): Router {
  const router = Router();
  const lookupAccount = deps.lookupPlatformAccount ?? defaultLookupPlatformAccount;
  router.post(
    "/evidence/jacob/ask",
    requireEvidenceJacobAuth(lookupAccount),
    rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: "draft-7", legacyHeaders: false }),
    async (req, res): Promise<void> => {
      res.set("Cache-Control", "private, no-store");
      const ownerEmail = ((req as any).verifiedEmail as string | undefined) ?? getUserEmail(req);
      if (!ownerEmail) {
        res.status(401).json({ error: "A signed-in account is required for AI questions." });
        return;
      }
      const input = AskEvidenceJacobBody.strict().safeParse(req.body);
      if (!input.success || input.data.question.trim().length < 5) {
        res.status(400).json({
          error: "Provide a general public question, framework, topic and explicit public-question confirmation. Evidence attachments and private record context are not accepted.",
        });
        return;
      }
      const controller = new AbortController();
      const cancel = () => { if (!res.writableEnded) controller.abort(); };
      res.on("close", cancel);
      try {
        const answer = await deps.draftAnswer(input.data, controller.signal);
        try {
          await deps.recordAnswer({
            ownerEmail: ownerEmail.trim().toLowerCase(),
            track: input.data.track,
            topicId: input.data.topicId,
            questionFingerprint: fingerprintJacobQuestion(input.data.question),
            sourceIds: answer.sourceIds,
            reviewStatus: "needs_human_review",
            providerMode: answer.providerMode,
            createdAt: answer.generatedAt,
          });
        } catch {
          // Never log question text, provider payloads, identity or evidence.
          req.log?.warn({ component: "evidence-jacob" }, "Jacob evidence answer record could not be persisted");
          res.status(503).json({ error: "The draft could not be recorded. Please try again; no answer is being delivered without its activity record." });
          return;
        }
        res.json(answer);
      } catch (error) {
        if (controller.signal.aborted) return;
        const status = error instanceof EvidenceJacobError ? error.status : 503;
        // Never log question text, provider payloads, identity or evidence.
        req.log?.warn({ status }, "Evidence preparation answer unavailable");
        res.status(status).json({
          error: error instanceof EvidenceJacobError ? error.message : "Jacob is unavailable. The reference guide remains available.",
        });
      } finally {
        res.off("close", cancel);
      }
    },
  );
  return router;
}

export default createEvidenceJacobRouter();
