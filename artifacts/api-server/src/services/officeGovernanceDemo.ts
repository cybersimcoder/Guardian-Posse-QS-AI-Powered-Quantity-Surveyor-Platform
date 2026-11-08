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
type ResourceId = keyof typeof FIXTURES;
type Decision = "allowed" | "denied" | "expired";
interface Grant {
  projectId: string; agentId: string; taskId: string; toolId: string;
  action: string; resourceIds: string[]; issuedAt: number; expiresAt: number;
}

export async function runOfficeDemo() {
  if (typeof constants.O_NOFOLLOW !== "number" || typeof process.getuid !== "function")
    throw new Error("office_demo_descriptor_guards_unavailable");
  const root = await mkdtemp(join(await realpath(tmpdir()), "gp-office-demo-"));
  try {
    await chmod(root, 0o700);
    for (const [name, text] of Object.entries(FIXTURES))
      await writeFile(join(root, `${name}.txt`), text, { mode: 0o600, flag: "wx" });
    const pair = generateKeyPairSync("ed25519");
    const publicDer = pair.publicKey.export({ format: "der", type: "spki" });
    const runId = randomUUID(), started = Date.now();
    const policy = {
      mode: "synthetic-office-only", agentId: "office-assistant-demo", taskId: "office-summary",
      toolId: "office.document.inspect", action: "read", resourceIds: ["team-memo"],
      maxBytes: 65536, leaseMs: 60000, writesAllowed: false,
    };
    const policyDigest = officeDemoHash(canonicalOfficeDemo(policy));
    const cases: { caseId: Decision; resourceId: ResourceId; expired: boolean }[] = [
      { caseId: "allowed", resourceId: "team-memo", expired: false },
      { caseId: "denied", resourceId: "payroll-sample", expired: false },
      { caseId: "expired", resourceId: "team-memo", expired: true },
    ];
    let predecessorHash = "0".repeat(64);
    const receipts: z.infer<typeof RunOfficeGovernanceDemoResponse>["receipts"] = [];
    for (const scenario of cases) {
      const grant: Grant = {
        projectId: "demo-office", agentId: policy.agentId, taskId: policy.taskId,
        toolId: policy.toolId, action: policy.action, resourceIds: [...policy.resourceIds],
        issuedAt: scenario.expired ? started - 60000 : started - 1000,
        expiresAt: scenario.expired ? started - 1000 : started + 59000,
      };
      const request = {
        requestId: randomUUID(), projectId: grant.projectId, agentId: grant.agentId,
        taskId: grant.taskId, toolId: grant.toolId, action: grant.action,
        resourceId: scenario.resourceId,
        resourceSha256: officeDemoHash(FIXTURES[scenario.resourceId]),
        policyDigest,
      };
      let decision: Decision, reason: string, bytesRead = 0, gateOpenCalls = 0;
      let sourceSha256: string | null = null;
      // This is the actual resource-access gate, not a UI decision label.
      // Every access below depends on exact task/resource scope and a live window.
      const now = Date.now();
      if (!grant.resourceIds.includes(request.resourceId) || request.agentId !== policy.agentId ||
          request.taskId !== policy.taskId || request.toolId !== policy.toolId || request.action !== "read") {
        decision = "denied"; reason = "resource_not_allowed";
      } else if (!(grant.issuedAt <= now && now < grant.expiresAt &&
                   grant.expiresAt - grant.issuedAt <= policy.leaseMs)) {
        decision = "expired"; reason = "approval_expired";
      } else {
        // Server-owned private fixture root and a fixed catalog basename only.
        // No user pathname, symlink, shell, external connector, or write adapter.
        gateOpenCalls++;
        const fd = await open(join(root, `${request.resourceId}.txt`),
          constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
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
      }
      // Check the demonstration itself; never return fabricated expected passes.
      if (decision !== scenario.caseId || (decision === "allowed" ? gateOpenCalls !== 1 || bytesRead === 0 :
          gateOpenCalls !== 0 || bytesRead !== 0))
        throw new Error("office_demo_control_failed");
      const payload = {
        schema: "gp.office-demo.receipt.v1", mode: "sandbox-qualification",
        runId, runCreatedAt: new Date(started).toISOString(), sequence: receipts.length + 1, caseId: scenario.caseId,
        decision, reason, resourceId: request.resourceId, bytesRead, gateOpenCalls,
        sourceSha256, requestDigest: officeDemoHash(canonicalOfficeDemo(request)),
        request, policy, policyDigest, grant, actor: request.agentId, taskId: request.taskId,
        toolId: request.toolId, action: request.action, createdAt: new Date().toISOString(),
        predecessorHash,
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
      signingTrust: "Per-run ephemeral demo key; not an enrolled production or hardware identity",
      executionScope: "Actual bounded reads of server-created synthetic files only. Scripted agent requests; no LLM, customer files, utility connection, or equipment control. Same-process gate instrumentation is not independent OS observation.",
      receipts,
    };
  } finally {
    // Only the directory created by this invocation; no retained Hub state.
    await rm(root, { recursive: true, force: true });
  }
}
