import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { SpiderClawV2, V2Error } from "./spiderclaw-v2.js";

describe("SpiderClaw V2 isolated source workflow", () => {
  let directory: string;
  let now: number;
  let value: string;
  let unreadable: boolean;
  let revoked: string[];
  let revokedCredentials: string[];
  let queued: (() => void)[];
  let service: SpiderClawV2;
  const owner = "owner@example.test";
  const key = randomBytes(32).toString("hex");
  const hash = (s: string) => createHash("sha256").update(s).digest("hex");
  const make = (relayRead?: ConstructorParameters<typeof SpiderClawV2>[0]["relayRead"]) => new SpiderClawV2({ directory, root: directory, key, now: () => now, revoked: () => revoked,
    relayRead,
    revokedCredentials: () => revokedCredentials, readDigest: async () => { if (unreadable) throw new Error("fixture unreadable"); return hash(value); },
    schedule: run => { queued.push(run); },
  });
  beforeEach(() => {
    directory = mkdtempSync(path.join(os.tmpdir(), "spiderclaw-v2-test-"));
    now = Date.parse("2026-01-01T12:00:00Z"); value = "PRIVATE_SYNTHETIC_SOURCE_FIXTURE"; unreadable = false; revoked = []; revokedCredentials = []; queued = []; service = make();
  });
  afterEach(() => rmSync(directory, { recursive: true, force: true }));
  const baseline = async () => service.approve(owner, (await service.preview(owner, ["readonly-command"])).id);
  const start = (id: string, overrides = {}) => service.start(owner, { baselineId: id, operation: "verify-baseline", requestId: randomUUID(), approved: true, ...overrides });
  const drain = async (id: string) => {
    queued.splice(0).forEach(run => run());
    for (let n = 0; n < 50; n++) {
      const job = service.inspect(owner, id);
      if (job.status !== "running") return job;
      await new Promise(resolve => setTimeout(resolve, 2));
    }
    throw new Error("Fixture job failed to settle.");
  };
  it("captures a versioned exact manifest, completes locally and binds the keyed receipt", async () => {
    const b = await baseline();
    expect(b.version).toBe(1); expect(b.artifacts[0].digest).toBe(hash(value));
    const j = start(b.id);
    expect(j.status).toBe("running");
    const done = await drain(j.id);
    expect(done.status).toBe("completed"); expect(done.findings[0].status).toBe("verified");
    const { signature, digest, algorithm: _algorithm, anchor: _anchor, ...fields } = done.receipt;
    expect(signature).toBe(createHmac("sha256", Buffer.from(key, "hex")).update(JSON.stringify(fields)).digest("hex"));
    expect(digest).toBe(hash(JSON.stringify(fields)));
    expect(fields).toMatchObject({ owner, jobId: j.id, baselineId: b.id, policy: "integrity-readonly-v2", approvalId: expect.any(String) });
    expect(done.receiptHistory).toHaveLength(1);
    expect(done.receipt.previousReceiptDigest).toBe(done.receiptHistory[0].digest);
    expect(done.receipt.baselineManifestDigest).toBe(b.manifestDigest);
    expect(JSON.stringify(done)).not.toContain(value);
  });
  it.each(["allowed", "drift", "revoked", "stopped"])("gates the real adapter boundary: %s", async state => {
    let calls = 0;
    service = make(async () => {
      calls++;
      return { operation: "manifest-read", endpoint: "https://gpcybersecurity.com/api/relay/manifest",
        receivedAt: new Date(now).toISOString(), responseDigest: hash("fixture-response"),
        digestBasis: "json-stringify-parsed-response-v1",
        authentication: "legacy-request-hmac-and-https", receiverCustody: "not-established", sourceTransferred: false };
    });
    const b = await baseline();
    const job = start(b.id, { operation: "relay-readonly" });
    if (state === "drift") value = "changed";
    if (state === "revoked") revoked.push(owner);
    if (state === "stopped") service.stop(owner, job.id);
    const result = await drain(job.id);
    expect(calls).toBe(state === "allowed" ? 1 : 0);
    expect(result.status).toBe(state === "allowed" ? "completed" : state === "stopped" ? "stopped" : "denied");
    if (state === "allowed") {
      expect(result.receipt.relayRead).toEqual(result.relayRead);
      expect(result.relayRead?.receiverCustody).toBe("not-established");
      expect(() => start(b.id, { requestId: job.requestId, operation: "relay-readonly" })).toThrow(/replayed/);
    }
  });
  it("never accepts caller paths, duplicate artifacts or unknown artifacts", async () => {
    await expect(service.preview(owner, ["../../etc/passwd"])).rejects.toMatchObject({ status: 400 });
    await expect(service.preview(owner, ["readonly-command", "readonly-command"])).rejects.toMatchObject({ status: 400 });
    await expect(service.preview(owner, [])).rejects.toMatchObject({ status: 400 });
  });
  it("requires review of the exact digest and prevents replaying approval", async () => {
    const p = await service.preview(owner, ["readonly-command"]);
    value += " changed";
    await expect(service.approve(owner, p.id)).rejects.toMatchObject({ status: 409 });
    value = "PRIVATE_SYNTHETIC_SOURCE_FIXTURE";
    await service.approve(owner, p.id);
    await expect(service.approve(owner, p.id)).rejects.toMatchObject({ status: 404 });
  });
  it("rejects expired previews and produces a new monotone baseline version", async () => {
    const p = await service.preview(owner, ["readonly-command"]);
    now += 16 * 60_000;
    await expect(service.approve(owner, p.id)).rejects.toMatchObject({ status: 409 });
    await baseline(); expect((await baseline()).version).toBe(2);
  });
  it("persists denied missing authorization and rejects replayed submissions", async () => {
    const b = await baseline(); const requestId = randomUUID();
    const denied = start(b.id, { approved: false, requestId });
    expect(denied.status).toBe("denied"); expect(queued).toHaveLength(0);
    expect(() => start(b.id, { requestId })).toThrow(/replayed/);
    expect(service.snapshot(owner).jobs).toHaveLength(1);
  });
  it("detects drift and denies integrity admission, without changing files", async () => {
    const b = await baseline(); value += " drift";
    const done = await drain(start(b.id).id);
    expect(done.status).toBe("denied"); expect(done.findings[0]).toMatchObject({ expectedDigest: b.artifacts[0].digest, actualDigest: hash(value), status: "drift" });
  });
  it("surfaces unreadable artifacts as failed, never passing", async () => {
    const b = await baseline(); unreadable = true;
    const done = await drain(start(b.id).id);
    expect(done.status).toBe("failed"); expect(done.findings[0]).toMatchObject({ status: "unavailable", actualDigest: null });
  });
  it("denies stale baselines before any executor is scheduled", async () => {
    const b = await baseline(); now += 25 * 60 * 60_000;
    expect(start(b.id).status).toBe("denied"); expect(queued).toHaveLength(0);
  });
  it("keeps unsupported relay unavailable, without scheduling or touching v1", async () => {
    const done = start((await baseline()).id, { operation: "relay-readonly" });
    expect(done.status).toBe("unavailable"); expect(queued).toHaveLength(0);
  });
  it("stops before the next artifact read when evidence expires during a job", async () => {
    let expireOnRead = false;
    let reads = 0;
    const worker = new SpiderClawV2({
      directory, root: directory, key, now: () => now,
      readDigest: async () => { reads++; if (expireOnRead) now += 25 * 60 * 60_000; return hash(value); },
      schedule: run => { queued.push(run); },
    });
    const preview = await worker.preview(owner, ["readonly-command", "networking-skills"]);
    const b = await worker.approve(owner, preview.id);
    reads = 0; expireOnRead = true;
    const j = worker.start(owner, { baselineId: b.id, operation: "verify-baseline", requestId: randomUUID(), approved: true });
    queued.shift()!();
    for (let n = 0; n < 50 && worker.inspect(owner, j.id).status === "running"; n++) await new Promise(resolve => setTimeout(resolve, 2));
    expect(worker.inspect(owner, j.id)).toMatchObject({ status: "denied", findings: [], reason: expect.stringMatching(/expired before artifact read/) });
    expect(reads).toBe(1);
  });
  it("denies revoked owners before starting and at the execution boundary while retaining visibility", async () => {
    const b = await baseline(); const active = start(b.id);
    revoked.push(owner);
    const done = await drain(active.id); expect(done.status).toBe("denied");
    expect(start(b.id).status).toBe("denied");
    expect(service.snapshot(owner).jobs).toHaveLength(2);
    await expect(service.preview(owner, ["readonly-command"])).rejects.toMatchObject({ status: 403 });
  });
  it("stops queued work idempotently, including when executor authority was revoked", async () => {
    const active = start((await baseline()).id); revoked.push(owner);
    expect(service.stop(owner, active.id).status).toBe("stopped");
    expect((await drain(active.id)).status).toBe("stopped");
    expect(service.stop(owner, active.id).findings).toHaveLength(0);
  });
  it("rechecks independently revoked credential fingerprints at the effect boundary", async () => {
    const b = await baseline(); const credential = hash("synthetic-session");
    const j = service.start(owner, { baselineId: b.id, operation: "verify-baseline", requestId: randomUUID(), approved: true }, credential);
    revokedCredentials.push(credential);
    expect((await drain(j.id)).status).toBe("denied");
    expect(service.inspect(owner, j.id).reason).toMatch(/Credential authority revoked/);
    await expect(service.preview(owner, ["readonly-command"], credential)).rejects.toMatchObject({ status: 403 });
    expect(service.snapshot(owner).jobs).toHaveLength(1);
  });
  it("recovers interrupted running jobs as failed, not completed or silently resumed", async () => {
    const active = start((await baseline()).id);
    const recovered = make();
    expect(recovered.inspect(owner, active.id)).toMatchObject({ status: "failed", reason: expect.stringMatching(/restart/) });
  });
  it("does not admit a late result after stop during an in-flight read", async () => {
    let pause = false;
    let release!: () => void;
    let entered!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    const reading = new Promise<void>(resolve => { entered = resolve; });
    const worker = new SpiderClawV2({ directory, root: directory, key, readDigest: async () => { if (pause) { entered(); await waiting; } return hash(value); }, schedule: run => { queued.push(run); } });
    const b = await worker.approve(owner, (await worker.preview(owner, ["readonly-command"])).id);
    pause = true;
    const j = worker.start(owner, { baselineId: b.id, operation: "verify-baseline", requestId: randomUUID(), approved: true });
    queued.shift()!(); await reading;
    worker.stop(owner, j.id); release();
    await new Promise(resolve => setTimeout(resolve, 5));
    expect(worker.inspect(owner, j.id)).toMatchObject({ status: "stopped", findings: [] });
  });
  it("hashes real fixture files with the production adapter and refuses symlink substitutions", async () => {
    const relative = "artifacts/api-server/src/lib/spiderclaw-readonly-command.ts";
    const file = path.join(directory, relative);
    mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, value);
    const real = new SpiderClawV2({ directory: path.join(directory, "state"), root: directory, key });
    expect((await real.preview(owner, ["readonly-command"])).artifacts[0].digest).toBe(hash(value));
    rmSync(file); const other = path.join(directory, "other.ts"); writeFileSync(other, value); symlinkSync(other, file);
    await expect(real.preview(owner, ["readonly-command"])).rejects.toThrow(/allowed regular file/);
  });
  it("withholds cross-owner jobs, baselines, previews and handoff effects", async () => {
    const b = await baseline(); const j = start(b.id); const other = "other@example.test";
    expect(service.snapshot(other).jobs).toEqual([]); expect(service.snapshot(other).baselines).toEqual([]);
    expect(() => service.inspect(other, j.id)).toThrow("Job not found.");
    expect(() => service.stop(other, j.id)).toThrow("Job not found.");
    expect(() => service.prepareJacob(other, j.id)).toThrow("Job not found.");
    expect(() => service.start(other, { baselineId: b.id, requestId: randomUUID(), operation: "verify-baseline", approved: true })).toThrow("Baseline not found.");
  });
  it("prepares only explicit sanitized Jacob metadata, with no delivery or advisory response claim", async () => {
    const j = await drain(start((await baseline()).id).id);
    const h = service.prepareJacob(owner, j.id);
    expect(h).toMatchObject({ status: "prepared-locally-not-delivered", recipient: "Jacob (LSOA)", authority: "advisory-only", response: null, sourceReceiptDigest: j.receipt.digest });
    expect(JSON.stringify(h)).not.toContain(value);
    expect(JSON.stringify(h)).not.toContain("artifacts/api-server");
    expect(() => service.prepareJacob(owner, j.id)).toThrow(/already approved/);
  });
  it("withholds stale or revoked Jacob handoffs", async () => {
    const j = await drain(start((await baseline()).id).id); now += 16 * 60_000;
    expect(() => service.prepareJacob(owner, j.id)).toThrow(/Fresh/);
    revoked.push(owner); expect(() => service.prepareJacob(owner, j.id)).toThrow(/revoked/);
  });
  it("fails closed on tampered state and an independently wrong/missing key", async () => {
    await baseline();
    const file = path.join(directory, "state.json");
    const stored = JSON.parse(readFileSync(file, "utf8"));
    stored.state.baselines[0].owner = "attacker@example.test";
    writeFileSync(file, JSON.stringify(stored));
    expect(() => service.snapshot(owner)).toThrow(/signature mismatch/);
    expect(() => new SpiderClawV2({ directory, root: directory, key: randomBytes(32).toString("hex") }).snapshot(owner)).toThrow(/signature mismatch/);
    expect(() => new SpiderClawV2({ directory, root: directory, key: "" }).snapshot(owner)).toThrow(V2Error);
  });
});
