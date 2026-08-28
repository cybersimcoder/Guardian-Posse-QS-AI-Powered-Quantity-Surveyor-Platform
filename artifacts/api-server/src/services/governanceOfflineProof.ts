import crypto from "node:crypto";
import { deflateSync } from "node:zlib";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { appendChainedAudit, loadAndVerifyChain } from "../lib/audit-chain.js";
import {
  dispatchGovernanceCommand,
  relayState,
} from "../lib/guardianPosseRelay.js";
import { reviewLocalAgentAction } from "../routes/agents.js";
import { projectGovernanceEvidence } from "../routes/evidence-packages.js";

export const GOVERNANCE_PROOF_STEPS = [
  { id: "input", receiptId: "INPUT-CR", capability: "local.input.hash" },
  { id: "pcm", receiptId: "NFSC-CR", capability: "local.codec.deflate" },
  { id: "vg-a", receiptId: "VGA-CR", capability: "local.verigate.structural" },
  { id: "vg-b", receiptId: "VGB-CR", capability: "local.verigate.semantic" },
  { id: "governer", receiptId: "GGAV-CR", capability: "local.govrnd.decision" },
  { id: "spiderclaw", receiptId: "SC2VG-CR", capability: "local.agent.action-review" },
  { id: "pi-mesh", receiptId: "PCTHB-CR", capability: "local.govrnd.dispatch-feedback" },
  { id: "evidence", receiptId: "EVCC-CR", capability: "local.evidence.projection" },
  { id: "compliance", receiptId: "OICDB-CR", capability: "local.compliance.posture" },
  { id: "legal", receiptId: "SLNB-CR", capability: "local.legal.references" },
  { id: "seal", receiptId: "CRTA-CR", capability: "local.audit.terminal-verification" },
] as const;

export type GovernanceStepStatus =
  | "passed"
  | "queued"
  | "degraded"
  | "failed"
  | "skipped";

export interface GovernanceStepReceipt {
  index: number;
  id: string;
  receiptId: string;
  capability: string;
  status: GovernanceStepStatus;
  inputHash: string;
  /** Durable preimage for inputHash; retained for portable structural review. */
  inputPayload: unknown;
  outputHash: string;
  /** Immutable preimage for outputHash; finalization errors may be recorded later. */
  outputPayload: {
    runId: string;
    receiptId: string;
    status: GovernanceStepStatus;
    result: Record<string, unknown>;
    failureReason: string | null;
  };
  predecessorHash: string;
  auditId: number | null;
  result: Record<string, unknown>;
  failureReason: string | null;
  replay: {
    capability: "relay.replay";
    runId: string;
    reason: string;
    endpoint: string;
    method: "POST";
  } | null;
}

export interface GovernanceRunRequest {
  subject?: unknown;
  operation?: unknown;
  input?: unknown;
}

export interface GovernanceRunResult {
  contract: "GP-GOVERNANCE-RUN-v1";
  runId: string;
  subject: string;
  operation: string;
  mode: "online" | "offline";
  status: "completed" | "degraded" | "failed";
  startedAt: string;
  finishedAt: string;
  steps: GovernanceStepReceipt[];
  evidenceProjection: ReturnType<typeof projectGovernanceEvidence> | null;
  relay: {
    available: boolean;
    status: "available" | "queued";
    replayable: boolean;
  };
  terminal: {
    sealed: boolean;
    candidateHash: unknown;
    verification: {
      valid: boolean;
      count: number;
      brokenAt: number;
      reason: string;
      ids: (number | string)[];
      truncated: boolean;
    };
    failureReason: string | null;
  };
  demo: {
    subject: string;
    receiptIds: readonly string[];
    operationalStatus: "completed" | "degraded" | "failed";
  };
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>)
    .sort()
    .map(key => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`)
    .join(",")}}`;
}

function digest(value: unknown): string {
  return crypto.createHash("sha256").update(canonicalJson(value)).digest("hex");
}

function hmac(parts: unknown[]): string {
  const signingSecret = process.env["SESSION_SECRET"];
  if (!signingSecret) {
    throw new Error(
      "SESSION_SECRET is required for Gov^rnd decision and feedback seals",
    );
  }
  return crypto
    .createHmac("sha256", signingSecret)
    .update(parts.map(part => JSON.stringify(part)).join(":"))
    .digest("hex");
}

function relayReplay(runId: string, reason: string) {
  return {
    capability: "relay.replay" as const,
    runId,
    reason,
    endpoint: `/api/gpcr/governance-runs/${encodeURIComponent(runId)}/replay`,
    method: "POST" as const,
  };
}

/**
 * Convert abandoned in-progress records into explicit failures and release
 * expired replay leases. A process crash cannot leave a receipt looking passed
 * without an audit row or leave relay work permanently unclaimable.
 */
async function reconcileInterruptedGovernanceState(actor: string): Promise<void> {
  const interrupted = await db.execute(sql`
    SELECT
      r.id,
      r.run_id,
      r.receipt_id,
      r.output_hash,
      r.predecessor_hash
    FROM gpcr_governance_receipts r
    JOIN gpcr_governance_runs g ON g.run_id = r.run_id
    WHERE g.owner_actor = ${actor}
      AND r.audit_log_id IS NULL
      AND r.status NOT IN ('failed', 'skipped')
      AND r.created_at < now() - interval '5 minutes'
  `);
  for (const rawRow of interrupted.rows) {
    const row = rawRow as {
      id?: number;
      run_id?: string;
      receipt_id?: string;
      output_hash?: string;
      predecessor_hash?: string;
    };
    if (!row.id || !row.run_id || !row.receipt_id) continue;
    const recoveredAudit = await db.execute(sql`
      SELECT id AS audit_id, metadata
      FROM qs_audit_logs
      WHERE event_type = 'governance.proof.step'
        AND user_email = ${actor}
        AND metadata ->> 'runId' = ${row.run_id}
        AND metadata ->> 'receiptId' = ${row.receipt_id}
      ORDER BY id DESC
      LIMIT 1
    `);
    const auditRow = recoveredAudit.rows[0] as
      | { audit_id?: number; metadata?: Record<string, unknown> }
      | undefined;
    const metadata = auditRow?.metadata;
    const auditMatchesReceipt =
      Boolean(auditRow?.audit_id) &&
      metadata?.["outputHash"] === row.output_hash &&
      metadata?.["predecessorHash"] === row.predecessor_hash;
    if (auditMatchesReceipt) {
      await db.execute(sql`
        UPDATE gpcr_governance_receipts
        SET audit_log_id = ${auditRow!.audit_id!},
            status = ${String(metadata?.["status"] ?? "failed")},
            failure_reason = ${
              typeof metadata?.["failureReason"] === "string"
                ? metadata["failureReason"]
                : null
            }
        WHERE id = ${row.id}
          AND audit_log_id IS NULL
          AND output_hash = ${row.output_hash}
          AND predecessor_hash = ${row.predecessor_hash}
      `);
    }
  }

  await db.execute(sql`
    UPDATE gpcr_governance_runs
    SET status = 'failed',
        failure_reason = COALESCE(
          failure_reason,
          'interrupted before terminal run finalization'
        ),
        finished_at = COALESCE(finished_at, now())
    WHERE owner_actor = ${actor}
      AND status = 'running'
      AND started_at < now() - interval '5 minutes'
  `);
  await db.execute(sql`
    UPDATE gpcr_governance_runs
    SET replay_claimed_at = NULL,
        relay_state = 'queued',
        last_replay_error = COALESCE(
          last_replay_error,
          'expired replay lease recovered'
        )
    WHERE owner_actor = ${actor}
      AND replayed_at IS NULL
      AND replay_claimed_at < now() - interval '5 minutes'
  `);
}

function normalizeRequest(body: GovernanceRunRequest) {
  const subject =
    typeof body.subject === "string" && body.subject.trim()
      ? body.subject.trim().slice(0, 240)
      : "DOE facility governance demonstration";
  const operation =
    typeof body.operation === "string" && body.operation.trim()
      ? body.operation.trim().slice(0, 120)
      : "governed-decision";
  // Omitted input uses the documented demonstration fixture. Explicit input is
  // preserved exactly so the INPUT-CR boundary can reject null, arrays,
  // primitives, and empty objects instead of silently replacing them.
  const input = Object.prototype.hasOwnProperty.call(body, "input")
    ? body.input
    : { source: "guardian-posse-governance-demonstration" };
  return { subject, operation, input };
}

function rawInputErrors(input: unknown): string[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return ["input must be a non-empty JSON object"];
  }
  if (Object.keys(input as Record<string, unknown>).length === 0) {
    return ["input must contain at least one governed field"];
  }
  return [];
}

/**
 * Execute the eleven-step governance contract against local capabilities.
 *
 * Relay absence is not an execution error: the affected stages are recorded as
 * degraded/queued with replay metadata. Local database, audit append, or
 * terminal verification failures are required-dependency failures and prevent
 * a completed/proven result.
 */
export async function runGovernanceOfflineProof(
  request: GovernanceRunRequest,
  actor: string,
): Promise<GovernanceRunResult> {
  const { subject, operation, input } = normalizeRequest(request);
  const runId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const payload = { subject, operation, input };
  const stream = `governance-proof:${runId}`;
  const governanceAuditKey = process.env["SESSION_SECRET"];
  const relayAvailable = relayState.online === true && relayState.registered === true;
  const steps: GovernanceStepReceipt[] = [];
  let predecessorHash = digest(`${stream}:genesis`);
  let halted = false;
  let decisionId: number | null = null;
  let decisionCrtaHash: string | null = null;
  let evidenceProjection: ReturnType<typeof projectGovernanceEvidence> | null = null;
  let receiptFinalizationFailure: string | null = null;

  await reconcileInterruptedGovernanceState(actor);
  await db.execute(sql`
    INSERT INTO gpcr_governance_runs(
      run_id, owner_actor, subject, operation, input_payload, status, relay_state, started_at
    )
    VALUES (
      ${runId}, ${actor}, ${subject}, ${operation}, ${JSON.stringify(payload)}, 'running',
      ${relayAvailable ? "available" : "queued"}, ${startedAt}
    )
  `);

  const addStep = async (
    definition: (typeof GOVERNANCE_PROOF_STEPS)[number],
    index: number,
    params: {
      status: GovernanceStepStatus;
      input: unknown;
      result?: Record<string, unknown>;
      failureReason?: string | null;
      replay?: GovernanceStepReceipt["replay"];
    },
  ) => {
    const result = params.result ?? {};
    const outputPayload = {
      runId,
      receiptId: definition.receiptId,
      status: params.status,
      result,
      failureReason: params.failureReason ?? null,
    };
    const step: GovernanceStepReceipt = {
      index,
      id: definition.id,
      receiptId: definition.receiptId,
      capability: definition.capability,
      status: params.status,
      inputHash: digest(params.input),
      inputPayload: params.input,
      outputHash: digest(outputPayload),
      outputPayload,
      predecessorHash,
      auditId: null,
      result,
      failureReason: params.failureReason ?? null,
      replay: params.replay ?? null,
    };

    try {
      await db.execute(sql`
        INSERT INTO gpcr_governance_receipts(
          run_id, step_index, step_id, receipt_id, capability, status,
           input_hash, input_payload, output_hash, output_payload, predecessor_hash, result, failure_reason, replay
        )
        VALUES (
          ${runId}, ${step.index}, ${step.id}, ${step.receiptId}, ${step.capability},
           'recording', ${step.inputHash}, ${JSON.stringify(step.inputPayload)}, ${step.outputHash}, ${JSON.stringify(step.outputPayload)}, ${step.predecessorHash},
          ${JSON.stringify(step.result)}, ${step.failureReason},
          ${step.replay ? JSON.stringify(step.replay) : null}
        )
      `);
    } catch (error) {
      step.status = "failed";
      step.failureReason =
        error instanceof Error
          ? `local governance receipt persistence unavailable: ${error.message}`
          : "local governance receipt persistence unavailable";
      step.outputHash = digest({
        runId,
        receiptId: definition.receiptId,
        status: step.status,
        result,
        failureReason: step.failureReason,
      });
      halted = true;
      steps.push(step);
      predecessorHash = step.outputHash;
      return step;
    }

    step.auditId = await appendChainedAudit({
      stream,
      signingKey: governanceAuditKey,
      eventType: "governance.proof.step",
      userEmail: actor,
      method: "POST",
      path: "/api/gpcr/governance-run",
      statusCode: step.status === "failed" ? 500 : 200,
      metadata: {
        runId,
        stepId: step.id,
        receiptId: step.receiptId,
        capability: step.capability,
        status: step.status,
        inputHash: step.inputHash,
        outputHash: step.outputHash,
        predecessorHash: step.predecessorHash,
        result: step.result,
        failureReason: step.failureReason,
        replay: step.replay,
      },
    });

    if (step.auditId === null) {
      step.failureReason = "local audit-chain append unavailable";
      receiptFinalizationFailure = step.failureReason;
      halted = true;
    } else try {
      await db.execute(sql`
        UPDATE gpcr_governance_receipts
        SET status = ${step.status},
            audit_log_id = ${step.auditId},
            failure_reason = ${step.failureReason}
        WHERE run_id = ${runId}
          AND step_index = ${step.index}
      `);
    } catch (error) {
      receiptFinalizationFailure =
        error instanceof Error
          ? `governance receipt finalization failed: ${error.message}`
          : "governance receipt finalization failed";
      halted = true;
    }

    steps.push(step);
    predecessorHash = step.outputHash;
    return step;
  };

  for (let index = 0; index < GOVERNANCE_PROOF_STEPS.length; index += 1) {
    const definition = GOVERNANCE_PROOF_STEPS[index]!;
    const prior = steps[steps.length - 1];

    if (halted && definition.id !== "seal") {
      await addStep(definition, index, {
        status: "skipped",
        input: { predecessorHash, blockedBy: prior?.id ?? "unknown" },
        failureReason: `blocked by required step failure: ${prior?.id ?? "unknown"}`,
      });
      continue;
    }

    try {
      switch (definition.id) {
        case "input":
          {
          const inputErrors = rawInputErrors(input);
          await addStep(definition, index, {
            status: inputErrors.length ? "failed" : "passed",
            input: payload,
            result: {
              subject,
              operation,
              inputHash: digest(payload),
              capturedAt: startedAt,
              inputErrors,
            },
            failureReason: inputErrors.length ? inputErrors.join("; ") : null,
          });
          if (inputErrors.length) halted = true;
          break;
          }

        case "pcm": {
          const raw = Buffer.from(JSON.stringify(payload), "utf8");
          const compressed = deflateSync(raw);
          await addStep(definition, index, {
            status: "passed",
            input: { predecessorHash, bytes: raw.length },
            result: {
              codec: "node:zlib.deflateSync",
              inputBytes: raw.length,
              outputBytes: compressed.length,
              ratio: raw.length
                ? Number((compressed.length / raw.length).toFixed(4))
                : 1,
              lossless: true,
            },
          });
          break;
        }

        case "vg-a": {
          const structuralErrors: string[] = [];
          if (!subject) structuralErrors.push("subject is required");
          if (!operation) structuralErrors.push("operation is required");
          const status = structuralErrors.length ? "failed" : "passed";
          await addStep(definition, index, {
            status,
            input: { subject, operation, inputType: typeof input },
            result: { schema: "GP-GOVERNANCE-RUN-v1", structuralErrors },
            failureReason: structuralErrors.length
              ? structuralErrors.join("; ")
              : null,
          });
          if (structuralErrors.length) halted = true;
          break;
        }

        case "vg-b": {
          const semanticErrors: string[] = [];
          if (!/^[\w][\w .:/-]{2,239}$/i.test(subject)) {
            semanticErrors.push("subject is outside the local subject grammar");
          }
          if (!/^[\w][\w .:/-]{2,119}$/i.test(operation)) {
            semanticErrors.push("operation is outside the local operation grammar");
          }
          const status = semanticErrors.length ? "failed" : "passed";
          await addStep(definition, index, {
            status,
            input: { subject, operation, predecessorHash },
            result: { semanticErrors, replayGuard: "run-scoped" },
            failureReason: semanticErrors.length
              ? semanticErrors.join("; ")
              : null,
          });
          if (semanticErrors.length) halted = true;
          break;
        }

        case "governer": {
          const crtaHash = hmac([
            "gpcr:governance-run",
            runId,
            subject,
            operation,
          ]);
          const decision = await db.execute(sql`
            INSERT INTO gpcr_decisions(
              agent_id, verdict, council_epoch, layers_affected,
              rationale, ai_confidence, crta_hash
            )
            VALUES (
              'GGAV', 'approve', ${runId},
              ARRAY(
                SELECT jsonb_array_elements_text(
                  ${JSON.stringify(["governance-proof"])}::jsonb
                )
              ),
              ${"Local governance proof decision"}, 1, ${crtaHash}
            )
            RETURNING id, created_at
          `);
          const row = decision.rows[0] as
            | { id: number; created_at: string }
            | undefined;
          if (!row) {
            throw new Error(
              "local Gov^rnd decision did not return a decision id",
            );
          }
          decisionId = row.id;
          decisionCrtaHash = crtaHash;
          await db.execute(sql`
            UPDATE gpcr_governance_runs
            SET decision_id = ${decisionId}
            WHERE run_id = ${runId}
              AND owner_actor = ${actor}
          `);
          await addStep(definition, index, {
            status: "passed",
            input: { subject, operation, predecessorHash },
            result: {
              decisionId: row.id,
              verdict: "approve",
              agentId: "GGAV",
              crtaHash,
              createdAt: row.created_at,
            },
          });
          break;
        }

        case "spiderclaw": {
          const review = reviewLocalAgentAction(
            "guardian-posse-relay",
            operation,
          );
          await addStep(definition, index, {
            status: review.status,
            input: { decisionId, operation, predecessorHash },
            result: { ...review },
            failureReason: review.status === "passed" ? null : review.reason,
            replay:
              review.status === "passed"
                ? null
                : relayReplay(runId, review.reason),
          });
          break;
        }

        case "pi-mesh": {
          if (!decisionId || !decisionCrtaHash) {
            throw new Error(
              "cannot dispatch without a local Gov^rnd decision",
            );
          }
          let dispatch: Record<string, unknown>;
          let feedback: Record<string, unknown>;
          let dispatchAcknowledged = false;

          if (relayAvailable) {
            const acknowledgement = await dispatchGovernanceCommand({
              requestId: `GPCR-GOV-${runId}`,
              decisionId,
              subject,
              operation,
              crtaHash: decisionCrtaHash,
            });
            dispatchAcknowledged = acknowledgement.accepted;
            dispatch = {
              status: acknowledgement.status,
              dispatchId: acknowledgement.dispatchId,
              httpStatus: acknowledgement.httpStatus,
              reason: acknowledgement.reason,
            };
            if (acknowledgement.accepted && acknowledgement.dispatchId) {
              await db.execute(sql`
                UPDATE gpcr_decisions
                SET fcc_command_id = ${acknowledgement.dispatchId},
                    dispatched_at = now()
                WHERE id = ${decisionId}
              `);
              const feedbackHash = hmac([
                "gpcr:governance-run:feedback",
                runId,
                decisionId,
                acknowledgement.dispatchId,
              ]);
              const insertedFeedback = await db.execute(sql`
                INSERT INTO gpcr_feedback(
                  decision_id, source_layer, outcome, outcome_metric, crta_hash
                )
                VALUES (
                  ${decisionId}, 'relay', 'accepted',
                  ${JSON.stringify({
                    runId,
                    relayAccepted: true,
                    dispatchId: acknowledgement.dispatchId,
                    httpStatus: acknowledgement.httpStatus,
                  })},
                  ${feedbackHash}
                )
                RETURNING id, recorded_at
              `);
              feedback = {
                status: "relay-acknowledged",
                feedbackId:
                  (insertedFeedback.rows[0] as { id?: number } | undefined)?.id ??
                  null,
                crtaHash: feedbackHash,
              };
            } else {
              feedback = {};
            }
          } else {
            dispatch = {
              status: "queued",
              reason: "relay unavailable; no remote dispatch was attempted",
              replay: relayReplay(
                runId,
                "replay dispatch when relay connectivity returns",
              ),
            };
            feedback = {};
          }

          if (!dispatchAcknowledged) {
            const feedbackHash = hmac([
              "gpcr:governance-run:feedback",
              runId,
              decisionId,
              "pending",
            ]);
            const insertedFeedback = await db.execute(sql`
              INSERT INTO gpcr_feedback(
                decision_id, source_layer, outcome, outcome_metric, crta_hash
              )
              VALUES (
                ${decisionId}, 'pi', 'pending',
                ${JSON.stringify({ runId, queued: true })}, ${feedbackHash}
              )
              RETURNING id, recorded_at
            `);
            feedback = {
              status: "queued",
              feedbackId:
                (insertedFeedback.rows[0] as { id?: number } | undefined)?.id ??
                null,
              crtaHash: feedbackHash,
              reason:
                "feedback awaits an authenticated relay acknowledgement",
            };
          }

          await addStep(definition, index, {
            status: dispatchAcknowledged ? "passed" : "queued",
            input: { decisionId, predecessorHash },
            result: {
              relayOnline: relayAvailable,
              relayAcknowledged: dispatchAcknowledged,
              dispatch,
              feedback,
            },
            failureReason: dispatchAcknowledged
              ? null
              : String(
                  dispatch.reason ??
                    "relay did not acknowledge dispatch; work queued",
                ),
            replay: dispatchAcknowledged
              ? null
              : relayReplay(runId, "replay dispatch and feedback"),
          });
          break;
        }

        case "evidence":
          evidenceProjection = projectGovernanceEvidence({
            runId,
            subject,
            steps: steps.map(step => ({
              receiptId: step.receiptId,
              outputHash: step.outputHash,
              status: step.status,
            })),
          });
          await addStep(definition, index, {
            status: "passed",
            input: { runId, predecessorHash },
            result: { ...evidenceProjection },
          });
          break;

        case "compliance": {
          const [decisionCount, feedbackCount] = await Promise.all([
            db.execute(sql`
              SELECT COUNT(*)::int AS n
              FROM gpcr_decisions
              WHERE council_epoch = ${runId}
            `),
            db.execute(sql`
              SELECT COUNT(*)::int AS n
              FROM gpcr_feedback f
              JOIN gpcr_decisions d ON d.id = f.decision_id
              WHERE d.council_epoch = ${runId}
            `),
          ]);
          await addStep(definition, index, {
            status: "passed",
            input: { runId, predecessorHash },
            result: {
              posture: "observed-local-state",
              decisionCount: Number(
                (decisionCount.rows[0] as { n?: number } | undefined)?.n ?? 0,
              ),
              feedbackCount: Number(
                (feedbackCount.rows[0] as { n?: number } | undefined)?.n ?? 0,
              ),
              frameworks: [
                "NIST AI RMF",
                "CMMC L2",
                "DOE facility governance",
              ],
              certificationClaim: false,
            },
          });
          break;
        }

        case "legal":
          await addStep(definition, index, {
            status: "passed",
            input: { runId, subject, predecessorHash },
            result: {
              bundle: "local-reference-index",
              references: [
                "ABA AI governance",
                "NIST AI RMF",
                "EU AI Act",
              ],
              runBound: true,
              legalAdvice: false,
            },
          });
          break;

        case "seal": {
          const candidateHash = digest({
            runId,
            subject,
            steps: steps.map(step => [
              step.receiptId,
              step.outputHash,
              step.status,
            ]),
          });
          await addStep(definition, index, {
            status: halted ? "failed" : "passed",
            input: { runId, predecessorHash },
            result: { candidateHash, stream },
            failureReason: halted
              ? "terminal seal blocked by an earlier required step failure"
              : null,
          });
          break;
        }
      }
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : String(error);
      await addStep(definition, index, {
        status: "failed",
        input: { runId, predecessorHash },
        failureReason: reason,
      });
      halted = true;
    }
  }

  let verification: GovernanceRunResult["terminal"]["verification"];
  try {
    verification = await loadAndVerifyChain(stream, 2000, 200_000, {
      explicitKey: governanceAuditKey,
    });
  } catch (error) {
    verification = {
      valid: false,
      count: 0,
      brokenAt: -1,
      reason:
        error instanceof Error
          ? `terminal verification unavailable: ${error.message}`
          : "terminal verification unavailable",
      ids: [],
      truncated: false,
    };
  }

  const terminalStep = steps[steps.length - 1];
  const terminalSealed =
    terminalStep?.id === "seal" &&
    terminalStep.status === "passed" &&
    terminalStep.auditId !== null &&
    receiptFinalizationFailure === null;
  const relayDependentQueued = steps.some(
    step => step.status === "queued" || step.status === "degraded",
  );
  let status: GovernanceRunResult["status"] =
    terminalSealed && verification.valid && !relayDependentQueued
      ? "completed"
      : terminalSealed && verification.valid
        ? "degraded"
        : "failed";

  let runPersistenceFailure: string | null = null;
  try {
    await db.execute(sql`
      UPDATE gpcr_governance_runs
      SET status = ${status},
          terminal_hash = ${terminalStep?.result.candidateHash ?? null},
          terminal_verified = ${
            terminalSealed && verification.valid
          },
          failure_reason = ${
            terminalSealed &&
            verification.valid &&
            receiptFinalizationFailure === null
              ? null
              : receiptFinalizationFailure ??
                (verification.reason || "terminal seal did not complete")
          },
          finished_at = now()
      WHERE run_id = ${runId}
        AND owner_actor = ${actor}
    `);
  } catch (error) {
    status = "failed";
    runPersistenceFailure =
      error instanceof Error
        ? `governance run finalization failed: ${error.message}`
        : "governance run finalization failed";
  }

  return {
    contract: "GP-GOVERNANCE-RUN-v1",
    runId,
    subject,
    operation,
    mode: relayAvailable ? "online" : "offline",
    status,
    startedAt,
    finishedAt: new Date().toISOString(),
    steps,
    evidenceProjection,
    relay: {
      available: relayAvailable,
      status: relayAvailable ? "available" : "queued",
      replayable: !relayAvailable,
    },
    terminal: {
      sealed: terminalSealed,
      candidateHash: terminalStep?.result.candidateHash ?? null,
      verification,
      failureReason:
        runPersistenceFailure ??
        receiptFinalizationFailure ??
        (terminalSealed && verification.valid
          ? null
          : verification.reason || "terminal seal did not complete"),
    },
    demo: {
      subject,
      receiptIds: GOVERNANCE_PROOF_STEPS.map(step => step.receiptId),
      operationalStatus: status,
    },
  };
}

export interface GovernanceReplayResult {
  runId: string;
  status: "completed" | "already_replayed" | "queued" | "failed" | "not_found";
  replayed: boolean;
  fccCommandId: string | null;
  decisionId: number | null;
  feedbackIds: number[];
  auditId: number | null;
  reason: string | null;
}

/**
 * Replay the relay-dependent dispatch and feedback for a prior offline run.
 * The original proof stream remains immutable; replay is written to a separate
 * run-scoped stream so the prior terminal receipt cannot be retroactively
 * rewritten.
 */
export async function replayQueuedGovernanceRun(
  runId: string,
  actor: string,
): Promise<GovernanceReplayResult> {
  if (!/^[0-9a-f-]{36}$/i.test(runId)) {
    return {
      runId,
      status: "failed",
      replayed: false,
      fccCommandId: null,
      decisionId: null,
      feedbackIds: [],
      auditId: null,
      reason: "invalid governance run id",
    };
  }

  if (!(relayState.online && relayState.registered)) {
    return {
      runId,
      status: "queued",
      replayed: false,
      fccCommandId: null,
      decisionId: null,
      feedbackIds: [],
      auditId: null,
      reason: "relay remains unavailable; replay is still queued",
    };
  }

  await reconcileInterruptedGovernanceState(actor);
  const claim = await db.execute(sql`
    UPDATE gpcr_governance_runs
    SET replay_claimed_at = now(),
        last_replay_error = NULL
    WHERE run_id = ${runId}
      AND owner_actor = ${actor}
      AND relay_state IN ('queued', 'dispatched_pending_audit')
      AND (
        replay_claimed_at IS NULL
        OR replay_claimed_at < now() - interval '5 minutes'
      )
      AND replayed_at IS NULL
    RETURNING decision_id
  `);
  const decisionId =
    (claim.rows[0] as { decision_id?: number } | undefined)?.decision_id ?? null;
  if (!decisionId) {
    const state = await db.execute(sql`
      SELECT relay_state, replayed_at
      FROM gpcr_governance_runs
      WHERE run_id = ${runId}
        AND owner_actor = ${actor}
      LIMIT 1
    `);
    const row = state.rows[0] as
      | { relay_state?: string; replayed_at?: string | null }
      | undefined;
    if (row?.replayed_at || row?.relay_state === "replayed") {
      return {
        runId,
        status: "already_replayed",
        replayed: false,
        fccCommandId: null,
        decisionId: null,
        feedbackIds: [],
        auditId: null,
        reason: "queued governance work was already replayed",
      };
    }
    return {
      runId,
      status: "not_found",
      replayed: false,
      fccCommandId: null,
      decisionId: null,
      feedbackIds: [],
      auditId: null,
      reason:
        row
          ? "queued governance replay is already claimed by another request"
          : "no owner-scoped local governance run exists for this actor",
    };
  }

  let fccCommandId: string | null = null;
  let feedbackIds: number[] = [];
  try {
    const contextQuery = await db.execute(sql`
      SELECT g.subject, g.operation, d.crta_hash
      FROM gpcr_governance_runs g
      JOIN gpcr_decisions d ON d.id = g.decision_id
      WHERE g.run_id = ${runId}
        AND g.owner_actor = ${actor}
        AND d.id = ${decisionId}
      LIMIT 1
    `);
    const context = contextQuery.rows[0] as
      | { subject?: string; operation?: string; crta_hash?: string }
      | undefined;
    if (!context?.subject || !context.operation || !context.crta_hash) {
      throw new Error("governance replay decision context is unavailable");
    }
    const acknowledgement = await dispatchGovernanceCommand({
      requestId: `GPCR-GOV-${runId}`,
      decisionId,
      subject: context.subject,
      operation: context.operation,
      crtaHash: context.crta_hash,
    });
    if (!acknowledgement.accepted || !acknowledgement.dispatchId) {
      throw new Error(
        acknowledgement.reason ??
          "relay did not acknowledge the governance replay",
      );
    }
    fccCommandId = acknowledgement.dispatchId;

    feedbackIds = await db.transaction(async tx => {
      await tx.execute(sql`
        UPDATE gpcr_decisions
        SET fcc_command_id = ${fccCommandId},
            dispatched_at = COALESCE(dispatched_at, now())
        WHERE id = ${decisionId}
      `);
      await tx.execute(sql`
        UPDATE gpcr_feedback
        SET outcome = 'accepted',
            outcome_metric = outcome_metric || ${JSON.stringify({
              replayed: true,
              replayedAt: new Date().toISOString(),
              relayAccepted: true,
              dispatchId: acknowledgement.dispatchId,
              httpStatus: acknowledgement.httpStatus,
            })}::jsonb
        WHERE decision_id = ${decisionId}
          AND outcome = 'pending'
      `);
      const feedback = await tx.execute(sql`
        SELECT id
        FROM gpcr_feedback
        WHERE decision_id = ${decisionId}
        ORDER BY id
      `);
      await tx.execute(sql`
        UPDATE gpcr_governance_runs
        SET relay_state = 'dispatched_pending_audit'
        WHERE run_id = ${runId}
          AND owner_actor = ${actor}
          AND decision_id = ${decisionId}
      `);
      return feedback.rows
        .map(row => Number((row as { id?: number }).id))
        .filter(Number.isFinite);
    });

    const replayAttemptId = `GPCR-REPLAY-${runId}`;
    const existingAudit = await db.execute(sql`
      SELECT id AS audit_id
      FROM qs_audit_logs
      WHERE event_type = 'governance.proof.replay'
        AND user_email = ${actor}
        AND metadata ->> 'replayAttemptId' = ${replayAttemptId}
      ORDER BY id DESC
      LIMIT 1
    `);
    const existingAuditId =
      (existingAudit.rows[0] as { audit_id?: number } | undefined)?.audit_id ??
      null;
    const auditId =
      existingAuditId ??
      (await appendChainedAudit({
        stream: `governance-replay:${runId}`,
        eventType: "governance.proof.replay",
        userEmail: actor,
        method: "POST",
        path: `/api/gpcr/governance-runs/${runId}/replay`,
        statusCode: 200,
        metadata: {
          replayAttemptId,
          runId,
          decisionId,
          fccCommandId,
          relayAcknowledged: true,
          relayHttpStatus: acknowledgement.httpStatus,
          feedbackIds,
          replayed: true,
        },
      }));
    if (auditId === null) {
      throw new Error("replay audit append failed");
    }
    await db.execute(sql`
      UPDATE gpcr_governance_runs
      SET relay_state = 'replayed',
          replayed_at = now(),
          replay_claimed_at = NULL,
          replay_audit_id = ${auditId},
          last_replay_error = NULL
      WHERE run_id = ${runId}
        AND owner_actor = ${actor}
        AND decision_id = ${decisionId}
    `);
    return {
      runId,
      status: "completed",
      replayed: true,
      fccCommandId,
      decisionId,
      feedbackIds,
      auditId,
      reason: null,
    };
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "relay replay failed";
    await db.execute(sql`
      UPDATE gpcr_governance_runs
      SET replay_claimed_at = NULL,
          relay_state = 'queued',
          last_replay_error = ${reason}
      WHERE run_id = ${runId}
        AND owner_actor = ${actor}
        AND decision_id = ${decisionId}
        AND replayed_at IS NULL
    `).catch(() => undefined);
    return {
      runId,
      status: "failed",
      replayed: false,
      fccCommandId,
      decisionId,
      feedbackIds,
      auditId: null,
      reason,
    };
  }
}