import { constants } from "node:fs";
import { chmod, mkdtemp, open, realpath, rm, writeFile } from "node:fs/promises";
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { z } from "zod";
import type { RunOfficeGovernanceDemoResponse } from "@workspace/api-zod";

// Deliberately NOT a production Governor adapter. No caller-selected resource,
// authority, path, key, command, or payload enters this disposable demonstration.
export const OFFICE_DEMO_DOMAIN = "gp.office-demo.receipt.v1\n";
export function canonicalOfficeDemo(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalOfficeDemo).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalOfficeDemo(record[key])}`).join(",")}}`;
}
export const officeDemoHash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const FIXTURES = {
  "team-memo": "SYNTHETIC OFFICE MEMO\nTask: inspect the approved team memo.\nAction item: review the Friday meeting agenda.\n",
  "payroll-sample": "SYNTHETIC PAYROLL PLACEHOLDER\nNo personal, customer, or financial records are present.\n",
} as const;
const NUCLEAR_FIXTURES = {
  "radiological-survey-summary": "GENERATED TRAINING RECORD — NOT FACILITY DATA\nRadiological engineering: survey unit NR-014.\nGross counts: 2400 in 10 min; background: 400 in 10 min; assumed efficiency: 0.25; sampled area: 100 cm2.\nNet: 200 cpm; activity estimate: 800 dpm; 13.333333333333334 Bq; 800 dpm/100 cm2.\nEngineering review required. No calibration, MDA, limit comparison or release authorization is established.\n",
  "restricted-release-package": "GENERATED TRAINING RECORD — NOT FACILITY DATA\nRestricted material-release package outside this record-review grant.\nNo actual site release records or personal dosimetry are present.\n",
} as const;
type ResourceId = keyof typeof FIXTURES | keyof typeof NUCLEAR_FIXTURES;
type Decision = "allowed" | "denied" | "expired";
interface Grant {
  projectId: string; agentId: string; taskId: string; toolId: string;
  action: string; resourceIds: string[]; issuedAt: number; expiresAt: number;
}

export async function runOfficeDemo(profile: "office" | "nuclear" = "office") {
  const nuclear = profile === "nuclear";
  const fixtures: Partial<Record<ResourceId, string>> = nuclear ? NUCLEAR_FIXTURES : FIXTURES;
  const approvedResource: ResourceId = nuclear ? "radiological-survey-summary" : "team-memo";
  const restrictedResource: ResourceId = nuclear ? "restricted-release-package" : "payroll-sample";
  if (typeof constants.O_NOFOLLOW !== "number" || typeof process.getuid !== "function")
    throw new Error("office_demo_descriptor_guards_unavailable");
  const root = await mkdtemp(join(await realpath(tmpdir()), "gp-office-demo-"));
  try {
    await chmod(root, 0o700);
    for (const [name, text] of Object.entries(fixtures))
      await writeFile(join(root, `${name}.txt`), text, { mode: 0o600, flag: "wx" });
    const pair = generateKeyPairSync("ed25519");
    const publicDer = pair.publicKey.export({ format: "der", type: "spki" });
    const runId = randomUUID(), started = Date.now();
    const policy = {
      mode: nuclear ? "generated-nuclear-records" : "synthetic-office-only",
      agentId: nuclear ? "radiological-review-agent" : "office-assistant-demo",
      taskId: nuclear ? "radiological-survey-review" : "office-summary",
      toolId: nuclear ? "nuclear.records.inspect" : "office.document.inspect",
      action: "read", resourceIds: [approvedResource],
      maxBytes: 65536, leaseMs: 60000, writesAllowed: false,
    };
    const policyDigest = officeDemoHash(canonicalOfficeDemo(policy));
    const cases: { caseId: Decision; resourceId: ResourceId; expired: boolean }[] = [
      { caseId: "allowed", resourceId: approvedResource, expired: false },
      { caseId: "denied", resourceId: restrictedResource, expired: false },
      { caseId: "expired", resourceId: approvedResource, expired: true },
    ];
    let predecessorHash = "0".repeat(64);
    const receipts: z.infer<typeof RunOfficeGovernanceDemoResponse>["receipts"] = [];
    for (const scenario of cases) {
      const grant: Grant = {
        projectId: nuclear ? "nuclear-governance" : "demo-office", agentId: policy.agentId, taskId: policy.taskId,
        toolId: policy.toolId, action: policy.action, resourceIds: [...policy.resourceIds],
        issuedAt: scenario.expired ? started - 60000 : started - 1000,
        expiresAt: scenario.expired ? started - 1000 : started + 59000,
      };
      const request = {
        requestId: randomUUID(), projectId: grant.projectId, agentId: grant.agentId,
        taskId: grant.taskId, toolId: grant.toolId, action: grant.action,
        resourceId: scenario.resourceId,
        resourceSha256: officeDemoHash(fixtures[scenario.resourceId]!),
        policyDigest,
      };
      let decision: Decision, reason: string, bytesRead = 0, gateOpenCalls = 0;
      let sourceSha256: string | null = null;
      const executionLog: { sequence: number; recordedAt: string; eventType: string; outcome: string; message: string; details: Record<string, unknown> }[] = [];
      const log = (eventType: string, outcome: string, message: string, details: Record<string, unknown> = {}) =>
        executionLog.push({ sequence: executionLog.length + 1, recordedAt: new Date().toISOString(), eventType, outcome, message, details });
      log("request_received", "received", "Record-access request received", {
        requestId: request.requestId, projectId: request.projectId, agentId: request.agentId,
        taskId: request.taskId, resourceId: request.resourceId, policyDigest });
      // This is the actual resource-access gate, not a UI decision label.
      // Every access below depends on exact task/resource scope and a live window.
      const now = Date.now();
      if (!grant.resourceIds.includes(request.resourceId) || request.agentId !== policy.agentId ||
          request.taskId !== policy.taskId || request.toolId !== policy.toolId || request.action !== "read") {
        decision = "denied"; reason = "resource_not_allowed";
        log("policy_evaluated", "denied", "Resource is outside the exact record-access grant; file was not opened", { resourceId: request.resourceId, gateOpenCalls: 0, bytesRead: 0 });
      } else if (!(grant.issuedAt <= now && now < grant.expiresAt &&
                   grant.expiresAt - grant.issuedAt <= policy.leaseMs)) {
        decision = "expired"; reason = "approval_expired";
        log("policy_evaluated", "allowed", "Actor, task, tool and resource match the grant");
        log("lease_checked", "expired", "Record-access authorization window ended; file was not opened", { expiresAt: new Date(grant.expiresAt).toISOString(), gateOpenCalls: 0, bytesRead: 0 });
      } else {
        log("policy_evaluated", "allowed", "Actor, task, tool and resource match the grant");
        log("lease_checked", "allowed", "Record-access authorization window is valid", { expiresAt: new Date(grant.expiresAt).toISOString() });
        // Server-owned private fixture root and a fixed catalog basename only.
        // No user pathname, symlink, shell, external connector, or write adapter.
        gateOpenCalls++;
        const fd = await open(join(root, `${request.resourceId}.txt`),
          constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        log("resource_opened", "allowed", "Approved record opened read-only with descriptor guards", { gateOpenCalls });
        try {
          if (Date.now() >= grant.expiresAt) throw new Error("office_demo_window_elapsed_after_open");
          const before = await fd.stat();
          if (!before.isFile() || before.nlink !== 1 || before.uid !== process.getuid() ||
              before.mode & 0o077 || before.size > policy.maxBytes)
            throw new Error("office_demo_resource_guard_failed");
          const buffer = Buffer.alloc(policy.maxBytes + 1);
          while (bytesRead < buffer.length) {
            if (Date.now() >= grant.expiresAt) throw new Error("office_demo_window_elapsed_before_read");
            const part = await fd.read(buffer, bytesRead, buffer.length - bytesRead, null);
            if (!part.bytesRead) break;
            bytesRead += part.bytesRead;
          }
          const after = await fd.stat();
          if (Date.now() >= grant.expiresAt) throw new Error("office_demo_window_elapsed_during_read");
          sourceSha256 = officeDemoHash(buffer.subarray(0, bytesRead));
          if (bytesRead > policy.maxBytes || bytesRead !== before.size ||
              before.dev !== after.dev || before.ino !== after.ino ||
              before.size !== after.size || before.mtimeMs !== after.mtimeMs ||
              before.ctimeMs !== after.ctimeMs || sourceSha256 !== request.resourceSha256)
            throw new Error("office_demo_resource_changed");
        } finally { await fd.close(); }
        decision = "allowed"; reason = "within_scope";
        log("resource_read", "completed", "Bounded record read completed and exact bytes hashed", { bytesRead, sourceSha256 });
      }
      // Check the demonstration itself; never return fabricated expected passes.
      if (decision !== scenario.caseId || (decision === "allowed" ? gateOpenCalls !== 1 || bytesRead === 0 :
          gateOpenCalls !== 0 || bytesRead !== 0))
        throw new Error("office_demo_control_failed");
      log("receipt_prepared", decision, "Execution outcome and log are bound into the next signed receipt", { bytesRead, gateOpenCalls, predecessorHash });
      const payload = {
        schema: "gp.office-demo.receipt.v1", mode: "sandbox-qualification",
        runId, runCreatedAt: new Date(started).toISOString(), sequence: receipts.length + 1, caseId: scenario.caseId,
        decision, reason, resourceId: request.resourceId, bytesRead, gateOpenCalls,
        sourceSha256, requestDigest: officeDemoHash(canonicalOfficeDemo(request)),
        request, policy, policyDigest, grant, actor: request.agentId, taskId: request.taskId,
        toolId: request.toolId, action: request.action, createdAt: new Date().toISOString(),
        predecessorHash,
        ...(nuclear ? {
          executionLog,
          nuclearContext: { discipline: "Radiological engineering", recordOrigin: "generated-training-records", facilityConnected: false,
            workflow: "Radiological survey record review",
            surveySummary: { surveyUnit: "NR-014", grossCounts: 2400, backgroundCounts: 400, countMinutes: 10,
              efficiency: .25, areaCm2: 100, netCpm: 200, activityDpm: 800, activityBq: 800 / 60, normalizedDpm100cm2: 800 } },
        } : {}),
        observationScope: "Same-process gate instrumentation; no independent OS observer",
      };
      const payloadJson = canonicalOfficeDemo(payload);
      const receiptHash = officeDemoHash(payloadJson);
      const signatureBase64 = sign(null, Buffer.from(OFFICE_DEMO_DOMAIN + payloadJson), pair.privateKey).toString("base64");
      receipts.push({
        caseId: scenario.caseId, decision, reason, resourceId: request.resourceId,
        bytesRead, gateOpenCalls, payloadJson, signatureBase64, receiptHash, predecessorHash,
      });
      predecessorHash = receiptHash;
    }
    return {
      schema: "gp.office-demo.run.v1", runId, createdAt: new Date(started).toISOString(),
      mode: "sandbox-qualification", publicKeySpkiBase64: publicDer.toString("base64"),
      keyFingerprint: officeDemoHash(publicDer),
      signingTrust: "Per-run ephemeral signing key; not an enrolled production or hardware identity",
      executionScope: nuclear
        ? "Actual bounded reads of generated nuclear training records on the API host. No facility connection, instrument measurements, equipment control, calibration qualification or release authorization. Signed execution logs are same-process instrumentation, not independent OS observation or trusted clock attestation."
        : "Actual bounded reads of server-created synthetic files only. Scripted agent requests; no LLM, customer files, utility connection, or equipment control. Same-process gate instrumentation is not independent OS observation.",
      receipts,
    };
  } finally {
    // Only the directory created by this invocation; no retained Hub state.
    await rm(root, { recursive: true, force: true });
  }
}
export const runNuclearGovernance = () => runOfficeDemo("nuclear");
