import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAuth } from "../middleware/security.js";

const router = Router();

type BriefKind = "draft" | "followup" | "screen" | "new" | "advance";

function businessDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function pipelineDueAt(stage: string, activity: Date): Date {
  const days = stage === "contacted" ? 4
    : stage === "qualified" || stage === "interview" || stage === "offer" ? 1
      : 0;
  return new Date(activity.getTime() + days * 24 * 60 * 60 * 1000);
}

function proposalForPipeline(row: {
  id: number;
  contactId: number;
  candidateName: string;
  roleTitle: string | null;
  stage: string;
  lastActivityAt: Date | string;
  latestMessageStatus: string | null;
}) {
  const stage = row.stage === "replied" || row.latestMessageStatus === "replied" ? "replied" : row.stage;
  const kind: BriefKind = stage === "contacted" || stage === "replied" ? "followup"
    : stage === "qualified" ? "screen"
      : stage === "interview" || stage === "offer" ? "advance" : "new";
  const action = stage === "replied" ? "Follow up on reply"
    : stage === "contacted" ? "Follow up with candidate"
      : stage === "qualified" ? "Schedule a screen"
        : stage === "interview" || stage === "offer" ? "Advance candidate"
          : "Review new candidate";
  const dueAt = pipelineDueAt(stage, new Date(row.lastActivityAt));
  return {
    id: `pipeline-${row.id}`,
    kind,
    contactId: row.contactId,
    candidateName: row.candidateName,
    roleTitle: row.roleTitle,
    action,
    dueAt: dueAt.toISOString(),
  };
}

// Pilot daily brief: deliberately read-only and separately mounted so its
// authentication and tenant boundary cannot inherit the anonymous recruiting
// CRM session behavior.
router.get("/recruiting/agent/daily-brief", requireAuth, async (req, res) => {
  const owner = (req as any).verifiedEmail as string | undefined;
  if (!owner) return res.status(401).json({ error: "auth_required" });
  const canReviewAgentDrafts = (req as any).verifiedIsAdmin === true;
  const generated = new Date();

  try {
    // The extra row in each bounded query is solely a truncation sentinel.
    // Contacts are owner-scoped in the JOIN as well as pipelines/messages,
    // preventing guessed contact IDs from crossing tenants.
    const pipelineResult = await db.execute<{
      id: number;
      contact_id: number;
      candidate_name: string;
      role_title: string | null;
      stage: string;
      last_activity_at: Date | string;
      latest_message_status: string | null;
    }>(sql`
      SELECT p.id, p.contact_id, COALESCE(c.full_name, 'Unnamed') AS candidate_name, latest.role_title,
             p.stage, p.last_activity_at,
             latest.status AS latest_message_status
      FROM recruiting_pipeline p
      INNER JOIN recruiting_contacts c
        ON c.id = p.contact_id AND c.owner_email = ${owner}
      LEFT JOIN LATERAL (
         SELECT m.status, s.role_title
        FROM recruiter_messages m
         INNER JOIN recruiter_sequences s ON s.id = m.sequence_id AND s.created_by = ${owner}
         WHERE ${canReviewAgentDrafts} = TRUE AND m.contact_id = c.id
        ORDER BY COALESCE(m.sent_at, m.created_at) DESC, m.id DESC
        LIMIT 1
      ) latest ON TRUE
      WHERE p.owner_email = ${owner}
      ORDER BY p.last_activity_at ASC, p.id ASC
      LIMIT 501
    `);
    const draftResult = await db.execute<{
      id: number;
      contact_id: number;
      candidate_name: string;
      role_title: string | null;
      created_at: Date | string;
    }>(sql`
      SELECT m.id, m.contact_id, m.sequence_id, COALESCE(c.full_name, 'Unnamed') AS candidate_name,
              s.role_title AS role_title, m.created_at
      FROM recruiter_messages m
      INNER JOIN recruiting_contacts c
        ON c.id = m.contact_id AND c.owner_email = ${owner}
      INNER JOIN recruiter_sequences s ON s.id = m.sequence_id AND s.created_by = ${owner}
      WHERE ${canReviewAgentDrafts} = TRUE AND m.status = 'draft'
      ORDER BY m.created_at ASC, m.id ASC
      LIMIT 201
    `);

    const pipelineRows = (pipelineResult as { rows?: any[] }).rows ?? (pipelineResult as any[]);
    const draftRows = (draftResult as { rows?: any[] }).rows ?? (draftResult as any[]);
    const pipelineTruncated = pipelineRows.length > 500;
    const draftsTruncated = draftRows.length > 200;
    const drafts = draftRows.slice(0, 200);
    const pipeline = pipelineRows.slice(0, 500);
    const draftContactIds = new Set<number>();
    const proposals: Array<Record<string, unknown>> = [];

    for (const row of drafts) {
      draftContactIds.add(row.contact_id);
      proposals.push({
        id: `draft-${row.id}`,
        kind: "draft",
        contactId: row.contact_id,
        candidateName: row.candidate_name,
        roleTitle: row.role_title,
        action: "Review draft",
        dueAt: new Date(row.created_at).toISOString(),
        draftMessageId: row.id,
        scoutId: row.sequence_id,
      });
    }
    for (const row of pipeline) {
      if (proposals.length >= 20 || draftContactIds.has(row.contact_id)
        || row.stage === "hired" || row.stage === "rejected") continue;
      proposals.push(proposalForPipeline({
        id: row.id,
        contactId: row.contact_id,
        candidateName: row.candidate_name,
        roleTitle: row.role_title,
        stage: row.stage,
        lastActivityAt: row.last_activity_at,
        latestMessageStatus: row.latest_message_status,
      }));
    }
    const activePipeline = pipeline.filter((row) => row.stage !== "hired" && row.stage !== "rejected");
    const overdue = activePipeline.filter((row) => {
      const stage = row.latest_message_status === "replied" ? "replied" : row.stage;
      return businessDate(pipelineDueAt(stage, new Date(row.last_activity_at))) < businessDate(generated);
    }).length;
    const replies = pipeline.filter((row) => row.stage === "replied" || row.latest_message_status === "replied").length;

    return res.json({
      businessDate: businessDate(generated),
      generatedAt: generated.toISOString(),
      counts: {
        tracked: pipeline.length,
        overdue,
        replies,
        drafts: drafts.length,
      },
      proposals: proposals.slice(0, 20),
      proposalsLimited: proposals.length > 20 || pipeline.some((row) =>
        !draftContactIds.has(row.contact_id) && row.stage !== "hired" && row.stage !== "rejected"
          && !proposals.some((proposal) => proposal.id === `pipeline-${row.id}`)),
      truncated: pipelineTruncated || draftsTruncated,
    });
  } catch (error) {
    req.log?.error({ err: error }, "daily brief query failed");
    return res.status(500).json({ error: "daily_brief_unavailable" });
  }
});

export default router;