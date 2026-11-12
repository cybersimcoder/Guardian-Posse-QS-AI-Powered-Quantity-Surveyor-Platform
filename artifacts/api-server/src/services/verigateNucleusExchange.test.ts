import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateKeyPairSync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import child from "node:child_process";
import net from "node:net";
import * as codec from "@guardian-posse/nucleus-sdk/nc2";
import { hash, type VerifiedApproval } from "./pcmRoundTripContract.js";
import { PcmRoundTripSandbox } from "./pcmRoundTripSandbox.js";
import { signBody, type ExpectedEvidence } from "./verigateNucleusContract.js";
import { NucleusVeriGateOutbox, VeriGateNucleusReceiver } from "./verigateNucleusExchange.js";

const cleanup: Array<() => void> = [];
const denied = () => { throw Error("PROCESS_OR_NETWORK_NOT_AUTHORIZED"); };
beforeEach(() => {
  for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const)
    vi.spyOn(child, name).mockImplementation(denied);
  vi.spyOn(net.Socket.prototype, "connect").mockImplementation(denied);
  vi.stubGlobal("fetch", denied);
});
afterEach(() => {
  vi.restoreAllMocks(); vi.unstubAllGlobals();
  for (const close of cleanup.splice(0).reverse()) close();
});
async function fixture(input = Buffer.from("approved synthetic telemetry ".repeat(64))) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-verigate-nc2-"));
  cleanup.push(() => fs.rmSync(root, { recursive: true, force: true }));
  const sourceKeys = generateKeyPairSync("ed25519"), receiverKeys = generateKeyPairSync("ed25519");
  const approvals = new Map<string, VerifiedApproval>();
  const core = new PcmRoundTripSandbox(path.join(root, "broker"),
    async (_id, ref) => approvals.get(ref) ?? null,
    () => ({ sourceDigest: hash("test source"), codecDigest: codec.nc2RuntimeDigest(), toolchainDigest: hash(process.version) }));
  cleanup.push(() => core.close());
  const { job, digest } = core.request("test-operator@example.invalid", input.toString("base64"));
  const approval = { reference: `test-review:${job.id}`, approver: "test-reviewer@example.invalid",
    jobDigest: digest, decidedAt: Date.now(), expiresAt: Date.now() + 60_000 };
  approvals.set(approval.reference, approval);
  await core.authorize(job.id, approval.reference);
  await core.run(job.id);
  const evidence = await core.verifiedTransferEvidence(job.id);
  let expected: ExpectedEvidence | null = { job: evidence.job, approval: evidence.approval,
    admissionDigest: evidence.admissionDigest, receiptDigest: hash(evidence.receipt) };
  const reader = vi.fn(async (workspace, source, id) =>
    workspace === "test-workspace" && source === "test-source" && id === job.id ? expected : null);
  const source = { workspace: "test-workspace", source: "test-source", keyId: "source-test",
    publicKey: sourceKeys.publicKey };
  const receiver = { receiver: "verigate-test", keyId: "receiver-test", publicKey: receiverKeys.publicKey };
  let receiverInstance: VeriGateNucleusReceiver;
  let outbox: NucleusVeriGateOutbox;
  const openReceiver = () => {
    receiverInstance = new VeriGateNucleusReceiver(path.join(root, "receiver"), source,
      receiver.receiver, { id: receiver.keyId, key: receiverKeys.privateKey }, receiver.publicKey, reader);
  };
  const openOutbox = () => {
    outbox = new NucleusVeriGateOutbox(path.join(root, "source"), source,
      { id: source.keyId, key: sourceKeys.privateKey }, receiver, 100);
  };
  openReceiver(); openOutbox();
  cleanup.push(() => receiverInstance.close(), () => outbox.close());
  const envelope = outbox!.enqueue(evidence);
  return {
    core, job, evidence, envelope, root, sourceKeys, receiverKeys, reader,
    get receiver() { return receiverInstance; }, get outbox() { return outbox; },
    forgetAuthority: () => { expected = null; },
    substituteExpectedReceipt: (receipt: unknown) => { expected = { ...expected!, receiptDigest: hash(receipt) }; },
    restart: () => { receiverInstance.close(); outbox.close(); openReceiver(); openOutbox(); },
    resign: (e: typeof envelope) => { e.signature = signBody(e.body, sourceKeys.privateKey); return e; },
    deliver: () => outbox.deliver(envelope,
      e => receiverInstance.accept(e), e => receiverInstance.readback(e)),
  };
}
describe("VeriGate NC2 host-component round trip (disposable trust, no native execution)", () => {
  it("runs real broker/NC2, verifies receiver evidence, and closes only after retained readback", async () => {
    const f = await fixture(), encode = vi.spyOn(codec, "encodeNC2");
    expect(await f.deliver()).toMatchObject({
      status: "HOST_COMPONENT_ROUNDTRIP_COMPLETE", sourceEnvelopeSignatureVerified: true,
      receiverAcknowledgementVerified: true, receiverRetainedReadbackVerified: true,
      nativeRtosDispatch: false, generatedCodebookCrta: false, productionReady: false,
    });
    expect(f.reader).toHaveBeenCalledWith("test-workspace", "test-source", f.job.id);
    expect(encode).not.toHaveBeenCalled();
    await expect(f.core.run(f.job.id)).rejects.toThrow("authority_denied");
  });
  it("keeps exact raw passthrough evidence valid without claiming compression savings", async () => {
    const f = await fixture(Buffer.from([1, 254, 2, 3, 4]));
    expect(f.evidence.receipt.strategy).toBe("raw-passthrough");
    expect((await f.deliver()).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
  });
  it("bounds a hung delivery, signals cancellation, and preserves pending evidence", async () => {
    const f = await fixture();
    let signal: AbortSignal | undefined;
    expect(await f.outbox.deliver(f.envelope, async (_e, s) => {
      signal = s; return new Promise(() => {});
    }, async () => null)).toMatchObject({
      status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING", reason: "DELIVERY_UNCONFIRMED",
    });
    expect(signal?.aborted).toBe(true);
    expect((await f.deliver()).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
  });
  it("preserves pending state during outage and resumes after both stores reopen, without encoding", async () => {
    const f = await fixture(), encode = vi.spyOn(codec, "encodeNC2");
    const pending = await f.outbox.deliver(f.envelope, async () => { throw Error("offline"); }, async () => null);
    expect(pending).toMatchObject({ status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING",
      reason: "DELIVERY_UNCONFIRMED", executionRetryAllowed: false });
    f.restart();
    expect(f.outbox.enqueue(f.evidence)).toEqual(f.envelope);
    expect((await f.deliver()).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
    expect(encode).not.toHaveBeenCalled();
  });
  it("recovers a lost acknowledgement after receiver commit with the exact original ack", async () => {
    const f = await fixture(), ack = await f.receiver.accept(f.envelope);
    const pending = await f.outbox.deliver(f.envelope, async () => { throw Error("reply lost"); }, async () => null);
    expect(pending.status).toBe("LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
    f.restart();
    expect(await f.receiver.accept(f.envelope, Date.now() + 900_000)).toEqual(ack);
    expect((await f.deliver()).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
  });
  it("does not trust an HTML success response, unrelated JSON or a valid ack from another run", async () => {
    const f = await fixture(), other = await fixture();
    const unrelated = await other.receiver.accept(other.envelope);
    for (const reply of ["<html>sign in</html>", { ok: true }, unrelated]) {
      expect(await f.outbox.deliver(f.envelope, async () => reply, async () => null))
        .toMatchObject({ status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING", reason: "ACKNOWLEDGEMENT_INVALID" });
    }
  });
  it("will not close on a signed acknowledgement without matching retained receiver record", async () => {
    const f = await fixture();
    expect(await f.outbox.deliver(f.envelope, e => f.receiver.accept(e), async () => null))
      .toMatchObject({ status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING", reason: "RECEIVER_RETENTION_UNCONFIRMED" });
    expect((await f.deliver()).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
  });
  it("rejects altered input, encoded bytes, approval and admission even if the source re-signs", async () => {
    const f = await fixture();
    for (const change of [
      (e: typeof f.envelope) => { e.body.evidence.job.inputDigest = hash("altered"); },
      (e: typeof f.envelope) => { e.body.evidence.receipt.encodedBase64 = Buffer.from("bad bytes").toString("base64"); },
      (e: typeof f.envelope) => { e.body.evidence.approval.approver = "forged"; },
      (e: typeof f.envelope) => { e.body.evidence.admissionDigest = hash("invented admission"); },
    ]) {
      const altered = structuredClone(f.envelope); change(altered); f.resign(altered);
      await expect(f.receiver.accept(altered)).rejects.toThrow("independent_authority_or_result_unavailable");
    }
  });
  it("independently decodes bytes rather than trusting a source digest or verification label", async () => {
    const f = await fixture(), altered = structuredClone(f.envelope);
    altered.body.evidence.receipt.restoredDigest = hash("false restored digest");
    f.substituteExpectedReceipt(altered.body.evidence.receipt);
    await expect(f.receiver.accept(f.resign(altered))).rejects.toThrow("restored_input_mismatch");
  });
  it("fails closed without historical authority/result custody or when its reader fails", async () => {
    const f = await fixture(); f.forgetAuthority();
    await expect(f.receiver.accept(f.envelope)).rejects.toThrow("independent_authority_or_result_unavailable");
    f.reader.mockRejectedValueOnce(Error("store unavailable"));
    expect((await f.deliver()).status).toBe("LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
  });
  it("rejects wrong workspace/source/key, a forged signature, future and stale first deliveries", async () => {
    const f = await fixture();
    for (const field of ["workspace", "source", "keyId"] as const) {
      const altered = structuredClone(f.envelope); altered.body[field] = "wrong"; f.resign(altered);
      await expect(f.receiver.accept(altered)).rejects.toThrow("source_not_enrolled_for_workspace");
    }
    const forged = structuredClone(f.envelope);
    forged.signature = signBody(forged.body, generateKeyPairSync("ed25519").privateKey);
    await expect(f.receiver.accept(forged)).rejects.toThrow("signature_not_verified");
    await expect(f.receiver.accept(f.envelope, f.envelope.body.createdAt - 1)).rejects.toThrow("delivery_not_fresh");
    await expect(f.receiver.accept(f.envelope, f.envelope.body.createdAt + 300_001)).rejects.toThrow("delivery_not_fresh");
  });
  it("returns one stable acceptance for concurrent exact retries and rejects conflicting re-envelope", async () => {
    const f = await fixture();
    const acks = await Promise.all([f.receiver.accept(f.envelope), f.receiver.accept(f.envelope)]);
    expect(acks[0]).toEqual(acks[1]);
    const altered = structuredClone(f.envelope); altered.body.createdAt += 1; f.resign(altered);
    await expect(f.receiver.accept(altered)).rejects.toThrow("conflicting_delivery");
  });
  it("detects a corrupted retained acknowledgement even after local completion", async () => {
    const f = await fixture();
    expect((await f.deliver()).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
    const db = new DatabaseSync(path.join(f.root, "receiver", "verigate-nc2.sqlite"));
    db.exec("UPDATE exchange SET ack='{}'"); db.close();
    expect(await f.deliver()).toMatchObject({
      status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING", reason: "RECEIVER_RETENTION_UNCONFIRMED",
    });
  });
  it("rejects oversized/unknown evidence and cannot export unexecuted or revoked jobs", async () => {
    const f = await fixture();
    await expect(f.receiver.accept({ padding: "x".repeat(40_000) })).rejects.toThrow("evidence_size_limit");
    await expect(f.receiver.accept({ ...f.envelope, approved: true })).rejects.toThrow();
    const pending = f.core.request("test-operator", Buffer.from("not run").toString("base64"));
    await expect(f.core.verifiedTransferEvidence(pending.job.id)).rejects.toThrow("verified_result_required");
    f.core.revoke(pending.job.id);
    await expect(f.core.verifiedTransferEvidence(pending.job.id)).rejects.toThrow("verified_result_required");
  });
});
