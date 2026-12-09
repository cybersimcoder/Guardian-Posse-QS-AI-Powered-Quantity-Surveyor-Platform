import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import child from "node:child_process";
import net from "node:net";
import * as codec from "@guardian-posse/nucleus-sdk/nc2";
import {
  bytesHash, hash, jobSchema, type RuntimeIdentity, type VerifiedApproval,
} from "./pcmRoundTripContract.js";
import { PcmRoundTripSandbox } from "./pcmRoundTripSandbox.js";
import { verifyRoundTrip } from "./pcmRoundTripVerifier.js";

const roots: string[] = [], stores: PcmRoundTripSandbox[] = [];
const denied = () => { throw Error("TEST_PROCESS_OR_NETWORK_DENIED"); };
beforeEach(() => {
  for (const key of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const)
    vi.spyOn(child, key).mockImplementation(denied);
  vi.spyOn(net.Socket.prototype, "connect").mockImplementation(denied);
  vi.stubGlobal("fetch", denied);
});
afterEach(() => {
  vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
  for (const store of stores.splice(0)) store.close();
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});
function fixture(input = Buffer.from("GuardianPosse PCM telemetry ".repeat(40))) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pcm-roundtrip-"));
  roots.push(directory);
  let identity: RuntimeIdentity = {
    sourceDigest: hash("source-fixture"), codecDigest: hash("codec-fixture"), toolchainDigest: hash("node-fixture"),
  };
  const approvals = new Map<string, VerifiedApproval>();
  let readerHook: (() => Promise<void>) | undefined;
  const reader = vi.fn(async (_id: string, ref: string, _digest: string) => {
    await readerHook?.();
    return approvals.get(ref) ?? null;
  });
  const open = () => {
    const store = new PcmRoundTripSandbox(directory, reader, () => identity);
    stores.push(store); return store;
  };
  const core = open(), { job, digest } = core.request("verified-admin@example.invalid", input.toString("base64"));
  const approval: VerifiedApproval = { reference: `fixture-review:${job.id}`, approver: "reviewer@example.invalid",
    jobDigest: digest, decidedAt: Date.now(), expiresAt: Date.now() + 60_000 };
  const approve = async () => { approvals.set(approval.reference, approval); await core.authorize(job.id, approval.reference); };
  return { core, job, digest, approval, approvals, reader, approve, input, directory, open,
    changeIdentity: (key: keyof RuntimeIdentity) => { identity = { ...identity, [key]: hash("changed") }; },
    onRead: (fn: () => Promise<void>) => { readerHook = fn; } };
}
describe("PCM host round trip, no provider/process/network execution", () => {
  it("completes exact approval → durable admission → actual NC2 → independent re-decode", async () => {
    const f = fixture(); await f.approve();
    const result = await f.core.run(f.job.id), view = f.core.inspect(f.job.id)!;
    expect(result.verification.status).toBe("HOST_COMPONENT_VERIFIED");
    expect(result.receipt).toMatchObject({
      jobDigest: f.digest, approvalDigest: hash(f.approval), restoredDigest: bytesHash(f.input),
      nativeRtosDispatch: false, kernelChecked: false, generatedCodebookCrta: false, productionReady: false,
    });
    expect(view.timeline.map(event => event.state)).toEqual(["REQUESTED", "APPROVED", "SPENT", "VERIFIED"]);
    expect(view.state).toBe("VERIFIED"); expect(view.localIntegrity).toBe(true);
    expect(result.blockers).toContain("DIRECT_NATIVE_EXECUTOR_DENIAL_NOT_TESTED");
    expect(view.independentReceiptAuthentication).toBe(false);
  });
  it("checks raw passthrough without claiming compression savings", async () => {
    const f = fixture(Buffer.from([1, 254, 2, 3, 4])); await f.approve();
    const { receipt } = await f.core.run(f.job.id);
    expect(receipt.strategy).toBe("raw-passthrough"); expect(receipt.encodedBytes).toBe(f.input.length);
  });
  it("critical direct call without authority never enters the codec (not native boundary proof)", async () => {
    const f = fixture(), encode = vi.spyOn(codec, "encodeNC2");
    await expect(f.core.run(f.job.id)).rejects.toThrow("authority_denied");
    expect(encode).not.toHaveBeenCalled(); expect(f.core.inspect(f.job.id)?.state).toBe("REQUESTED");
    expect((f.core as any).complete).toBeUndefined();
  });
  it("rejects missing and caller-invented approval references", async () => {
    const f = fixture();
    await expect(f.core.authorize(f.job.id, "approved-by-client")).rejects.toThrow();
    expect(f.reader).toHaveBeenCalledWith(f.job.id, "approved-by-client", f.digest);
    expect(f.core.inspect(f.job.id)?.state).toBe("REQUESTED");
  });
  it.each(["jobDigest", "reference", "approver", "expiresAt", "decidedAt"] as const)(
    "rejects invalid approval %s", async field => {
      const f = fixture();
      const invalid = { ...f.approval, [field]: {
        jobDigest: hash("other-job"), reference: "other-reference", approver: "",
        expiresAt: Date.now() - 1, decidedAt: Date.now() + 50_000,
      }[field] };
      f.approvals.set(f.approval.reference, invalid);
      await expect(f.core.authorize(f.job.id, f.approval.reference)).rejects.toThrow();
      expect(f.core.inspect(f.job.id)?.state).toBe("REQUESTED");
    },
  );
  it.each(["sourceDigest", "toolchainDigest", "codecDigest"] as const)(
    "invalidates approval if %s changes", async key => {
      const f = fixture(); await f.approve(); f.changeIdentity(key);
      const encode = vi.spyOn(codec, "encodeNC2");
      await expect(f.core.run(f.job.id)).rejects.toThrow();
      expect(encode).not.toHaveBeenCalled();
    },
  );
  it("rejects expiry on dispatch and loss of canonical approval", async () => {
    const f = fixture(); await f.approve();
    vi.useFakeTimers(); vi.setSystemTime(f.approval.expiresAt + 1);
    await expect(f.core.run(f.job.id)).rejects.toThrow();
    vi.useRealTimers(); f.approvals.clear();
    await expect(f.core.run(f.job.id)).rejects.toThrow();
    expect(f.core.inspect(f.job.id)?.state).toBe("APPROVED");
  });
  it("revocation wins during asynchronous approval refresh", async () => {
    const f = fixture(); await f.approve();
    f.onRead(async () => { expect(f.core.revoke(f.job.id)).toBe("REVOKED"); });
    const encode = vi.spyOn(codec, "encodeNC2");
    await expect(f.core.run(f.job.id)).rejects.toThrow("authority_denied");
    expect(encode).not.toHaveBeenCalled();
  });
  it("serializes competing same-job calls from two broker instances without children", async () => {
    const f = fixture(); await f.approve(); const other = f.open();
    const encode = vi.spyOn(codec, "encodeNC2");
    const results = await Promise.allSettled([f.core.run(f.job.id), other.run(f.job.id)]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    expect(encode).toHaveBeenCalledTimes(1);
    expect(f.core.revoke(f.job.id)).toBe("TOO_LATE");
    await expect(other.run(f.job.id)).rejects.toThrow("authority_denied");
  });
  it("persists spend after reopening and rejects reused authority on a new job", async () => {
    const f = fixture(); await f.approve(); await f.core.run(f.job.id);
    f.core.close(); stores.splice(stores.indexOf(f.core), 1);
    const reopened = f.open();
    await expect(reopened.run(f.job.id)).rejects.toThrow("authority_denied");
    const second = reopened.request(f.job.actor, f.input.toString("base64"));
    await expect(reopened.authorize(second.job.id, f.approval.reference)).rejects.toThrow();
  });
  it("records uncertain component failure as terminal non-retryable UNKNOWN", async () => {
    const f = fixture(); await f.approve();
    vi.spyOn(codec, "encodeNC2").mockImplementationOnce(() => { throw Error("injected_component_failure"); });
    await expect(f.core.run(f.job.id)).rejects.toThrow("outcome_unknown_no_retry");
    expect(f.core.inspect(f.job.id)?.state).toBe("UNKNOWN");
    await expect(f.core.run(f.job.id)).rejects.toThrow("authority_denied");
    expect(f.core.revoke(f.job.id)).toBe("TOO_LATE");
  });
  it("treats a retained post-consumption crash fixture as UNKNOWN, never resumable", async () => {
    const f = fixture(); await f.approve(); await f.core.run(f.job.id);
    f.core.close(); stores.splice(stores.indexOf(f.core), 1);
    // Explicitly constructed retained-state fixture, NOT an observed process crash.
    // Rehashing is possible because local hashes are not independent authentication.
    const db = new DatabaseSync(path.join(f.directory, "pcm-roundtrip.sqlite"));
    db.prepare("UPDATE jobs SET state='SPENT',receipt=NULL WHERE id=?").run(f.job.id);
    const row = db.prepare("SELECT * FROM jobs WHERE id=?").get(f.job.id);
    const last = db.prepare("SELECT seq,previous FROM events ORDER BY seq DESC LIMIT 1").get() as { seq: number; previous: string };
    const payload = JSON.stringify(row);
    db.prepare("UPDATE events SET payload=?,digest=? WHERE seq=?")
      .run(payload, hash({ previous: last.previous, payload }), last.seq);
    db.close();
    const reopened = f.open();
    expect(reopened.inspect(f.job.id)).toMatchObject({ state: "UNKNOWN", localIntegrity: true, receipt: null });
    await expect(reopened.run(f.job.id)).rejects.toThrow("authority_denied");
    expect(reopened.revoke(f.job.id)).toBe("TOO_LATE");
  });
  it("fails closed on stored input or evidence corruption", async () => {
    const f = fixture(); await f.approve();
    const db = new DatabaseSync(path.join(f.directory, "pcm-roundtrip.sqlite"));
    db.prepare("UPDATE jobs SET input=? WHERE id=?").run(Buffer.from("substituted").toString("base64"), f.job.id);
    db.close();
    expect(f.core.inspect(f.job.id)?.localIntegrity).toBe(false);
    await expect(f.core.run(f.job.id)).rejects.toThrow("local_evidence_integrity_failure");
  });
  it("rejects altered policy/operation/parameters and added executor fields", () => {
    const f = fixture();
    for (const delta of [
      { policyVersion: "weaker-policy" }, { operation: "spawn" },
      { parameters: { profile: "generated-codebook" } }, { command: "do-not-run" },
      { limits: { inputBytes: 8192, dispatches: 2 } },
    ]) expect(jobSchema.safeParse({ ...f.job, ...delta }).success).toBe(false);
    expect(() => f.core.request(f.job.actor, "")).toThrow();
    expect(() => f.core.request(f.job.actor, Buffer.alloc(4097).toString("base64"))).toThrow();
  });
  it("independent verifier rejects receipt, admission and artifact substitutions", async () => {
    const f = fixture(); await f.approve(); const { receipt } = await f.core.run(f.job.id);
    const check = (value: unknown) => verifyRoundTrip(f.job, f.approval, receipt.admissionDigest, value);
    for (const delta of [
      { jobId: "00000000-0000-4000-8000-000000000000" },
      { jobDigest: hash("substituted") }, { approvalDigest: hash("wrong-approval") },
      { admissionDigest: hash("wrong-admission") }, { encodedDigest: hash("wrong-artifact") },
      { encodedBase64: "AA==" }, { restoredDigest: hash("wrong-output") },
      { nativeRtosDispatch: true }, { generatedCodebookCrta: true }, { extra: "not-allowed" },
    ]) expect(() => check({ ...receipt, ...delta })).toThrow();
    expect(() => check({})).toThrow();
  });
  it("guard tripwires deny processes and network without attempting an effect", () => {
    expect(() => child.spawn("never-executed")).toThrow("TEST_PROCESS_OR_NETWORK_DENIED");
    expect(() => new net.Socket().connect(1, "127.0.0.1")).toThrow("TEST_PROCESS_OR_NETWORK_DENIED");
    expect(() => fetch("https://not-contacted.invalid")).toThrow("TEST_PROCESS_OR_NETWORK_DENIED");
  });
});
