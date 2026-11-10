import { Worker } from "node:worker_threads";
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { canonicalOfficeDemo as canonical } from "./officeGovernanceDemo.js";
import type { RtosExecutionReceipt } from "@workspace/api-zod";

export const RTOS_RECEIPT_DOMAIN = "gp.rtos-telemetry.receipt.v1\n";
export const RTOS_HOSTED_POLICY = {
  mode: "hosted-posix", taskId: "bounded-digest", allowedTaskIds: ["bounded-digest"],
  budgetMs: 1000, leaseMs: 60000, externalEffects: false,
} as const;
const hash = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
const WORKER = `
const {parentPort}=require("node:worker_threads");
const {createHash}=require("node:crypto");
const h=createHash("sha256"), block="GP_RTOS_BOUNDED_TASK_V1\\n".repeat(128);
for(let i=0;i<256;i++) h.update(block);
parentPort.postMessage({outputSha256:h.digest("hex"),iterations:256});
`;
type Log = { sequence: number; recordedAt: string; monotonicOffsetNs: string;
  eventType: string; outcome: string; message: string; details: Record<string, unknown> };

/** Fixed API-host work only. Never invokes the native task registry or a device. */
export async function runRtosTelemetryExecution() {
  const pair = generateKeyPairSync("ed25519");
  const der = pair.publicKey.export({ format: "der", type: "spki" });
  const runId = randomUUID(), createdAt = new Date().toISOString();
  const policy = { ...RTOS_HOSTED_POLICY };
  const policyDigest = hash(canonical(policy));
  const receipts: RtosExecutionReceipt[] = [];
  let predecessorHash = "0".repeat(64);
  for (const caseId of ["allowed", "denied", "expired"] as const) {
    const start = process.hrtime.bigint(), startedAt = new Date().toISOString();
    const executionLog: Log[] = [];
    const log = (eventType: string, outcome: string, message: string, details: Record<string, unknown> = {}) =>
      executionLog.push({ sequence: executionLog.length + 1, recordedAt: new Date().toISOString(),
        monotonicOffsetNs: (process.hrtime.bigint() - start).toString(), eventType, outcome, message, details });
    const now = Date.now();
    const grant = { taskId: policy.taskId, issuedAt: now - (caseId === "expired" ? 60000 : 1000),
      expiresAt: now + (caseId === "expired" ? -1000 : 59000) };
    const request = { requestId: randomUUID(), taskId: caseId === "denied" ? "unapproved-device-control" : policy.taskId,
      action: "execute", source: "api-host", policyDigest };
    let decision: string, workerStarts = 0, outputSha256: string | null = null;
    let iterations = 0, failure: string | null = null;
    log("request_received", "received", "Fixed hosted execution request received", { taskId: request.taskId });
    if (!policy.allowedTaskIds.some(id => id === request.taskId)) {
      decision = "denied";
      log("policy_evaluated", "denied", "Task is outside the exact hosted grant; no worker started");
    } else if (!(grant.issuedAt <= now && now < grant.expiresAt && grant.expiresAt - grant.issuedAt <= policy.leaseMs)) {
      decision = "expired";
      log("policy_evaluated", "allowed", "Task matches the fixed hosted policy");
      log("lease_checked", "expired", "Execution grant expired; no worker started");
    } else {
      decision = "completed";
      log("policy_evaluated", "allowed", "Task matches the fixed hosted policy");
      log("lease_checked", "allowed", "Execution grant is inside its authorization window");
      let worker: Worker | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        worker = new Worker(WORKER, { eval: true, execArgv: [], env: {},
          resourceLimits: { maxOldGenerationSizeMb: 16, maxYoungGenerationSizeMb: 4, stackSizeMb: 2 } });
        workerStarts++;
        log("worker_started", "started", "Isolated fixed digest worker created; no caller code or device commands");
        const result = await new Promise<{ outputSha256: string; iterations: number }>((resolve, reject) => {
          const remainingMs = Math.max(0, policy.budgetMs - Number(process.hrtime.bigint() - start) / 1e6);
          timer = setTimeout(() => reject(Error("worker_timeout")), remainingMs);
          worker!.once("message", resolve);
          worker!.once("error", reject);
          worker!.once("exit", code => reject(Error(`worker_exit_${code}`)));
        });
        if (!/^[a-f0-9]{64}$/.test(result?.outputSha256) || result.iterations !== 256)
          throw Error("worker_output_invalid");
        outputSha256 = result.outputSha256; iterations = result.iterations;
        log("worker_result", "completed", "Fixed digest workload returned its actual SHA-256 result", { iterations, outputSha256 });
      } catch (error) {
        failure = error instanceof Error && error.message === "worker_timeout" ? "worker_timeout" : "worker_failed";
        decision = failure === "worker_timeout" ? "timeout" : "failed";
        log("worker_failed", decision, "Hosted worker did not complete successfully", { failure });
      } finally {
        if (timer) clearTimeout(timer);
        if (worker) {
          await worker.terminate();
          log("worker_stopped", "stopped", "Worker termination completed before signing evidence");
        }
      }
    }
    const elapsedNs = (process.hrtime.bigint() - start).toString();
    const durationMs = Number(elapsedNs) / 1e6, endedAt = new Date().toISOString();
    if (decision === "completed" && durationMs > policy.budgetMs) decision = "deadline_missed";
    const jobExecuted = workerStarts === 1;
    log("terminal_recorded", decision, "Actual terminal outcome and measured boundary recorded", { workerStarts, durationMs });
    const payload = {
      schema: "gp.rtos-telemetry.receipt.v1", runId, runCreatedAt: createdAt,
      sequence: receipts.length + 1, caseId, decision, predecessorHash,
      source: "api-host", mode: "hosted-posix", targetConnected: false,
      request, requestDigest: hash(canonical(request)), policy, policyDigest, grant,
      measurement: { startedAt, endedAt, elapsedNs, durationMs, budgetMs: policy.budgetMs,
        clock: "process.hrtime.bigint", jobExecuted,
        boundary: jobExecuted ? "Policy gate, worker startup, fixed digest workload and awaited worker termination; excludes terminal receipt signing"
          : "Authorization gate only; no task execution" },
      workerStarts, iterations, outputSha256, failure, executionLog,
      createdAt: new Date().toISOString(),
      observationScope: "Same-process API-host instrumentation; not native RTOS scheduling, independent OS observation, clock attestation or WCET qualification",
    };
    const payloadJson = canonical(payload), receiptHash = hash(payloadJson);
    receipts.push({ payloadJson, receiptHash, predecessorHash,
      signatureBase64: sign(null, Buffer.from(RTOS_RECEIPT_DOMAIN + payloadJson), pair.privateKey).toString("base64") });
    predecessorHash = receiptHash;
  }
  return { schema: "gp.rtos-telemetry.run.v1", runId, createdAt, source: "api-host",
    signingTrust: "Ephemeral per-run Ed25519 key; not enrolled device identity or independently approved publication authority",
    executionScope: "Actual fixed, bounded API-host worker execution. No Mac/Pi connection, native scheduler qualification, external commands or persistent account audit history. Signing and export are outside the measured interval.",
    publicKeySpkiBase64: der.toString("base64"), keyFingerprint: hash(der), receipts };
}
