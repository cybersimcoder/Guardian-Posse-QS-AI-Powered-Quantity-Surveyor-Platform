import crypto from "node:crypto";
import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { db, fpePiCommands, fpePiNodes } from "@workspace/db";
import { canonicalCommand, sha256, type PiCommandEnvelope, type PiOperation } from "../routes/pi-orchestration-protocol.js";
import { ensurePiCommandTablesReady } from "./piCommandTablesReady.js";

type Executor = typeof db;

export async function queuePiCommand(input: {
  nodeId: string; operation: PiOperation; parameters: Record<string, unknown>; ttlSeconds: number;
  proposalHash?: string | null; requestedBy: string; expectedProjectId?: number;
}, executor: Executor = db) { await ensurePiCommandTablesReady(); return executor.transaction(tx => queuePiCommandInTransaction(input, tx)); }

export async function queuePiCommandInTransaction(input: {
  nodeId: string; operation: PiOperation; parameters: Record<string, unknown>; ttlSeconds: number;
  proposalHash?: string | null; requestedBy: string; expectedProjectId?: number;
}, tx: any) {
    await ensurePiCommandTablesReady();
    const [node] = await tx.update(fpePiNodes).set({ lastCommandSequence: sql`${fpePiNodes.lastCommandSequence} + 1` })
      .where(and(eq(fpePiNodes.nodeId, input.nodeId), isNotNull(fpePiNodes.orchestrationCredentialHash),
        ...(input.expectedProjectId === undefined ? [] : [eq(fpePiNodes.projectId, input.expectedProjectId)])))
      .returning({ sequence: fpePiNodes.lastCommandSequence });
    if (!node) throw new Error("node_not_enrolled");
    const issuedAt = new Date(), expiresAt = new Date(issuedAt.getTime() + input.ttlSeconds * 1000);
    const commandId = crypto.randomUUID(), proposalHash = input.proposalHash ?? null;
    const approvalReference = `GP-PI-APR-${sha256(JSON.stringify({ commandId, expiresAt: expiresAt.toISOString(), issuedAt: issuedAt.toISOString(), nodeId: input.nodeId, operation: input.operation, parameters: input.parameters, proposalHash, requestedBy: input.requestedBy, sequence: node.sequence })).toUpperCase()}`;
    const command: PiCommandEnvelope = { version:"gp.pi-command.v1", commandId, nodeId:input.nodeId, sequence:node.sequence, operation:input.operation, parameters:input.parameters, issuedAt:issuedAt.toISOString(), expiresAt:expiresAt.toISOString(), approvalReference, proposalHash };
    const commandHash = sha256(canonicalCommand(command));
    await tx.insert(fpePiCommands).values({ commandId, nodeId:input.nodeId, sequence:node.sequence, operation:input.operation, parameters:input.parameters, requestedBy:input.requestedBy, approvalReference, proposalHash, commandHash, issuedAt, expiresAt });
    return { command, commandHash };
}

export async function leasePiCommand(nodeId: string) {
  await ensurePiCommandTablesReady();
  const leaseToken = crypto.randomUUID();
  const leased = await db.execute(sql`WITH candidate AS (
    SELECT id FROM fpe_pi_commands WHERE node_id=${nodeId} AND expires_at > NOW()
    AND (status='pending' OR (status='delivered' AND lease_expires_at < NOW()))
    ORDER BY sequence ASC FOR UPDATE SKIP LOCKED LIMIT 1
  ) UPDATE fpe_pi_commands AS command SET status='delivered', delivered_at=COALESCE(command.delivered_at,NOW()),
    lease_token=${leaseToken}, lease_expires_at=NOW() + INTERVAL '60 seconds'
    FROM candidate WHERE command.id=candidate.id RETURNING command.*`);
  const raw = leased.rows[0] as Record<string, unknown> | undefined;
  if (!raw) return null;
  const command: PiCommandEnvelope = { version:"gp.pi-command.v1", commandId:String(raw.command_id), nodeId:String(raw.node_id), sequence:Number(raw.sequence), operation:String(raw.operation) as PiOperation, parameters:raw.parameters as Record<string, unknown>, issuedAt:new Date(String(raw.issued_at)).toISOString(), expiresAt:new Date(String(raw.expires_at)).toISOString(), approvalReference:String(raw.approval_reference), proposalHash:raw.proposal_hash ? String(raw.proposal_hash) : null };
  return { command, leaseToken };
}

export async function acknowledgePiCommand(nodeId: string, commandId: string, status: string, leaseToken: string, result: unknown) {
  await ensurePiCommandTablesReady();
  const resultSummary = JSON.stringify(result ?? {}).slice(0, 4000), terminal = status !== "accepted";
  const terminalPredicate = status === "rejected" && leaseToken === "" ? and(eq(fpePiCommands.commandId,commandId),eq(fpePiCommands.nodeId,nodeId),or(eq(fpePiCommands.status,"accepted"),and(inArray(fpePiCommands.status,["pending","delivered"]),sql`${fpePiCommands.expiresAt} <= NOW()`))) : and(eq(fpePiCommands.commandId,commandId),eq(fpePiCommands.nodeId,nodeId),eq(fpePiCommands.status,"accepted"));
  const updated = await db.update(fpePiCommands).set({ status, acknowledgedAt:terminal ? new Date() : null, resultSummary, resultHash:sha256(resultSummary), leaseExpiresAt:null }).where(terminal ? terminalPredicate : and(eq(fpePiCommands.commandId,commandId),eq(fpePiCommands.nodeId,nodeId),eq(fpePiCommands.status,"delivered"),eq(fpePiCommands.leaseToken,leaseToken),sql`${fpePiCommands.leaseExpiresAt} > NOW()`,sql`${fpePiCommands.expiresAt} > NOW()`)).returning({ commandId:fpePiCommands.commandId });
  if (!updated.length && status==="accepted" && leaseToken==="") {
    const existing = await db.select({ commandId:fpePiCommands.commandId }).from(fpePiCommands).where(and(eq(fpePiCommands.commandId,commandId),eq(fpePiCommands.nodeId,nodeId),eq(fpePiCommands.status,"accepted"),sql`${fpePiCommands.expiresAt} > NOW()`)).limit(1);
    if (existing.length) return { idempotent:true, resultHash:sha256(resultSummary) };
  }
  if (!updated.length) throw new Error("unknown_or_final_command");
  return { idempotent:false, resultHash:sha256(resultSummary) };
}