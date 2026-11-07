import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { timingPreimage, timingApprovalDigest, type SignedTimingApproval } from "../rtosTimingAdmission.js";

/** Synthetic keys and measurements, exclusively for disposable tests. */
export function timingFixture() {
  const authority = generateKeyPairSync("ed25519"), node = generateKeyPairSync("ed25519");
  const pem = (key: typeof node.publicKey) => key.export({ type: "spki", format: "pem" }).toString();
  const now = Date.now();
  const body: SignedTimingApproval["body"] = {
    schema: "gp.rtos.timing.approval.v1", environment: "platform",
    sourceId: `fixture_${randomUUID().replaceAll("-", "")}`, ownerId: "fixture_owner",
    workspaceId: "fixture_workspace", projectId: "fixture_project",
    nodePublicKey: pem(node.publicKey), binarySha256: "a".repeat(64), policySha256: "b".repeat(64),
    scope: "hosted_posix", deadlineMs: 100, sequence: 1, enabled: true, publicTimingApproved: true,
    issuedAt: new Date(now - 10000).toISOString(), expiresAt: new Date(now + 3600000).toISOString(),
  };
  function approve(value = body): SignedTimingApproval {
    return { body: value, signature: sign(null, timingPreimage("approval", value), authority.privateKey).toString("base64") };
  }
  const approval = approve();
  const measurement = {
    schema: "gp.rtos.timing.measurement.v1" as const, environment: "platform" as const,
    sourceId: body.sourceId, ownerId: body.ownerId, workspaceId: body.workspaceId, projectId: body.projectId,
    runId: randomUUID(), binarySha256: body.binarySha256, policySha256: body.policySha256,
    approvalSha256: timingApprovalDigest(approval), scope: body.scope,
    clock: "monotonic_process_elapsed" as const, observedAt: new Date(now - 5).toISOString(),
    durationMs: 12.25, deadlineMs: 100, outcome: "completed" as "completed" | "failed" | "timeout",
  };
  function submit(value = measurement) {
    return { measurement: value, signature: sign(null, timingPreimage("measurement", value), node.privateKey).toString("base64") };
  }
  return { authority, node, authorityPem: pem(authority.publicKey), body, approval, approve, measurement, submit, now };
}
