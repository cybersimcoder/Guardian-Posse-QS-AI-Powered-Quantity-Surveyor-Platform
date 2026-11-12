import { beforeAll, describe, expect, it } from "vitest";
import { createHash, generateKeyPairSync, sign, webcrypto } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runRtosTelemetryExecution, RTOS_RECEIPT_DOMAIN } from "./rtosTelemetryExecution.js";
import { canonicalRtos, verifyRtosRun } from "../../../guardian-qs/public/rtos-telemetry-verifier.mjs";

type Packet = Awaited<ReturnType<typeof runRtosTelemetryExecution>>;
let packet: Packet;
const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
function resign(change: (payload: Record<string, any>, index: number) => void) {
  const copy = structuredClone(packet), pair = generateKeyPairSync("ed25519");
  const der = pair.publicKey.export({ format: "der", type: "spki" });
  copy.publicKeySpkiBase64 = der.toString("base64"); copy.keyFingerprint = sha(der);
  let predecessor = "0".repeat(64);
  for (const [i, r] of copy.receipts.entries()) {
    const p = JSON.parse(r.payloadJson);
    change(p, i); p.predecessorHash = predecessor; r.predecessorHash = predecessor;
    r.payloadJson = canonicalRtos(p); r.receiptHash = sha(r.payloadJson);
    r.signatureBase64 = sign(null, Buffer.from(RTOS_RECEIPT_DOMAIN + r.payloadJson), pair.privateKey).toString("base64");
    predecessor = r.receiptHash;
  }
  return copy;
}
describe("bounded hosted RTOS execution and independent evidence verification", () => {
  beforeAll(async () => { packet = await runRtosTelemetryExecution(); });
  it("executes one real worker and cryptographically verifies all fourteen execution events", async () => {
    const result = await verifyRtosRun(packet, packet.keyFingerprint, webcrypto.subtle);
    expect(result.error).toBeUndefined(); expect(result.ok).toBe(true);
    const payloads = packet.receipts.map(r => JSON.parse(r.payloadJson));
    expect(payloads.map(p => p.workerStarts)).toEqual([1, 0, 0]);
    expect(payloads.map(p => p.decision)).toEqual(["completed", "denied", "expired"]);
    expect(payloads.reduce((n, p) => n + p.executionLog.length, 0)).toBe(14);
    expect(payloads[0].iterations).toBe(256);
    expect(payloads[0].outputSha256).toBe(sha("GP_RTOS_BOUNDED_TASK_V1\n".repeat(128 * 256)));
    for (const p of payloads) {
      expect(p.targetConnected).toBe(false);
      expect(p.measurement.clock).toBe("process.hrtime.bigint");
      expect(p.measurement.durationMs).toBe(Number(p.measurement.elapsedNs) / 1e6);
    }
  });
  it("rejects altered signed logs, changed fingerprints and truncated chains", async () => {
    const tampered = structuredClone(packet);
    tampered.receipts[0].payloadJson = tampered.receipts[0].payloadJson.replace("worker_started", "worker_forged");
    expect((await verifyRtosRun(tampered, undefined, webcrypto.subtle)).ok).toBe(false);
    expect((await verifyRtosRun(packet, "f".repeat(64), webcrypto.subtle)).ok).toBe(false);
    expect((await verifyRtosRun({ ...packet, receipts: packet.receipts.slice(1) }, undefined, webcrypto.subtle)).ok).toBe(false);
    expect((await verifyRtosRun({ ...packet, signingTrust: "enrolled hardware identity" }, undefined, webcrypto.subtle)).ok).toBe(false);
    expect((await verifyRtosRun({ ...packet, executionScope: "qualified bare-metal execution" }, undefined, webcrypto.subtle)).ok).toBe(false);
  });
  it.each(["provenance", "scope", "measurement", "budget", "log-order", "blocked-work"])("rejects correctly signed but invalid %s claims", async field => {
    const copy = resign((p, i) => {
      if (field === "provenance") p.targetConnected = true;
      if (field === "scope") { p.policy.externalEffects = true; p.policyDigest = sha(canonicalRtos(p.policy)); }
      if (field === "measurement") p.measurement.durationMs += 1;
      if (field === "budget") p.measurement.budgetMs = 100000;
      if (field === "log-order") p.executionLog[0].sequence = 99;
      if (field === "blocked-work" && i === 1) p.workerStarts = 1;
    });
    expect((await verifyRtosRun(copy, undefined, webcrypto.subtle)).ok).toBe(false);
  });
  it("fails closed when browser cryptography is unavailable", async () => {
    expect((await verifyRtosRun(packet, undefined, null)).ok).toBe(false);
  });
  it("verifies the actual downloaded-format packet offline and fails on corruption", () => {
    const verifier = fileURLToPath(new URL("../../../guardian-qs/public/rtos-telemetry-verifier.mjs", import.meta.url));
    const check = (p: unknown) => spawnSync(process.execPath, [verifier, "-", packet.keyFingerprint],
      { input: JSON.stringify(p), encoding: "utf8", timeout: 10000 });
    expect(check(packet).status).toBe(0);
    expect(check({ ...packet, runId: "00000000-0000-0000-0000-000000000000" }).status).toBe(1);
  });
});
