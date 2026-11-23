import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from "node:crypto";
import { mkdtempSync, rmSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { SpiderClawV2 } from "./spiderclaw-v2.js";
import { jacobPreimage, jacobRequest } from "./spiderclaw-jacob.js";
import { JacobFindingsReceiver } from "../../../../desktop/lsoa-agent/src-main/spiderclaw-jacob.js";
import { createSpiderClawJacobRouter } from "../routes/spiderclaw-v2.js";

describe("owner-approved Jacob correspondence", () => {
  let root: string, service: SpiderClawV2, jobId: string, handoffId: string;
  let revoked: string[];
  let revokedCredentials: string[];
  const owner = "owner@example.test";
  beforeEach(async () => {
    root = mkdtempSync(path.join(os.tmpdir(), "jacob-v2-"));
    revoked = [];
    revokedCredentials = [];
    service = new SpiderClawV2({ directory: path.join(root, "state"), root, key: randomBytes(32).toString("hex"), revoked: () => revoked,
      revokedCredentials: () => revokedCredentials,
      readDigest: async () => createHash("sha256").update("PRIVATE_SOURCE").digest("hex") });
    const b = await service.approve(owner, (await service.preview(owner, ["readonly-command"])).id);
    const job = service.start(owner, { baselineId: b.id, operation: "verify-baseline", requestId: randomUUID(), approved: true });
    jobId = job.id;
    for (let i = 0; i < 100 && service.inspect(owner, jobId).status === "running"; i++) await new Promise(r => setTimeout(r, 3));
    expect(service.inspect(owner, jobId).status).toBe("completed");
    handoffId = service.prepareJacob(owner, jobId).approvalId as string;
  });
  afterEach(() => { vi.restoreAllMocks(); rmSync(root, { recursive: true, force: true }); });
  const keys = () => generateKeyPairSync("ed25519");
  const request = (k: ReturnType<typeof keys>, extra = {}) => {
    const body = { handoffId, operation: "receive" as const, timestamp: Date.now(), nonce: randomUUID(), ...extra };
    return { ...body, signature: sign(null, Buffer.from(jacobPreimage(body)), k.privateKey).toString("base64") };
  };
  it("delivers to the real desktop receiver over isolated HTTP and returns an advisory acknowledgement", async () => {
    const receiver = new JacobFindingsReceiver();
    service.bindJacob(owner, jobId, receiver.identity().publicKey, null);
    const app = express(); app.use(express.json());
    app.use("/api", createSpiderClawJacobRouter(() => service));
    const server = app.listen(0);
    await new Promise<void>(r => server.once("listening", r));
    const port = (server.address() as { port: number }).port;
    try {
      const result = await receiver.receive(`http://127.0.0.1:${port}/api`, handoffId, path.join(root, "inbox"), true);
      expect(result).toMatchObject({ disposition: "no-drift-observed", status: "recipient-acknowledged", authority: "advisory-only" });
      expect(service.inspect(owner, jobId).handoff?.status).toBe("recipient-acknowledged");
      const stored = readFileSync(path.join(root, "inbox", readdirSync(path.join(root, "inbox"))[0]), "utf8");
      expect(stored).not.toContain("PRIVATE_SOURCE"); expect(stored).not.toContain(owner);
      expect(stored).not.toContain("artifacts/api-server");
    } finally { await new Promise<void>(r => server.close(() => r())); }
  });
  it("denies unpinned or wrong recipients, owner substitution, replay and expired signed requests", () => {
    const k = keys(), wrong = keys();
    expect(() => service.exchangeJacob(request(k))).toThrow();
    expect(() => service.bindJacob("other@example.test", jobId, k.publicKey.export({ type: "spki", format: "pem" }).toString(), null)).toThrow();
    service.bindJacob(owner, jobId, k.publicKey.export({ type: "spki", format: "pem" }).toString(), null);
    expect(() => service.exchangeJacob(request(wrong))).toThrow();
    expect(() => service.exchangeJacob(request(k, { timestamp: Date.now() - 120_000 }))).toThrow();
    const one = request(k); service.exchangeJacob(one);
    expect(() => service.exchangeJacob(one)).toThrow(/replayed/);
    expect(service.inspect(owner, jobId).handoff?.status).toBe("prepared-locally-not-delivered");
  });
  it("revokes a recipient without removing owner visibility or allowing replacement", () => {
    const k = keys(), pem = k.publicKey.export({ type: "spki", format: "pem" }).toString();
    service.bindJacob(owner, jobId, pem, null);
    service.revokeJacob(owner, jobId);
    expect(() => service.exchangeJacob(request(k))).toThrow(/revoked/);
    expect(() => service.bindJacob(owner, jobId, pem, null)).toThrow(/already pinned/);
    expect(service.inspect(owner, jobId).status).toBe("completed");
  });
  it("withholds delivery after owner revocation and rejects arbitrary advisory payloads", () => {
    const k = keys(); service.bindJacob(owner, jobId, k.publicKey.export({ type: "spki", format: "pem" }).toString(), null);
    expect(jacobRequest.safeParse({ ...request(k), sourceText: "SECRET" }).success).toBe(false);
    revoked.push(owner);
    expect(() => service.exchangeJacob(request(k))).toThrow(/revoked/);
  });
  it("mounts only the exact recipient router before browser authentication", () => {
    const source = readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    expect(source.indexOf('app.use("/api", spiderclawJacobRouter)')).toBeLessThan(source.indexOf("return (clerkMiddleware("));
    expect(source).toContain('app.use("/api-server/api", spiderclawJacobRouter)');
  });
  it("requires the exact offered digest and retains immutable preparation through acknowledgement", () => {
    const preparation = service.inspect(owner, jobId).handoff;
    const k = keys(); service.bindJacob(owner, jobId, k.publicKey.export({ type: "spki", format: "pem" }).toString(), null);
    const offered = service.exchangeJacob(request(k));
    expect(() => service.exchangeJacob(request(k, { operation: "acknowledge", disposition: "no-drift-observed", payloadDigest: "a".repeat(64) }))).toThrow(/Exact offered/);
    const ack = request(k, { operation: "acknowledge", disposition: "no-drift-observed", payloadDigest: offered.payloadDigest });
    service.exchangeJacob(ack);
    expect(service.inspect(owner, jobId).handoff?.preparation).toEqual(preparation);
    expect(() => service.exchangeJacob(ack)).toThrow();
    expect(() => service.exchangeJacob(request(k))).toThrow(/closed/);
  });
  it("denies fresh signatures over stale findings", () => {
    const k = keys(); service.bindJacob(owner, jobId, k.publicKey.export({ type: "spki", format: "pem" }).toString(), null);
    const later = Date.now() + 16 * 60_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    expect(() => service.exchangeJacob(request(k))).toThrow(/stale/);
  });
  it("rechecks the separate recipient-approval credential", () => {
    const k = keys(), credential = "c".repeat(64);
    service.bindJacob(owner, jobId, k.publicKey.export({ type: "spki", format: "pem" }).toString(), credential);
    revokedCredentials.push(credential);
    expect(() => service.exchangeJacob(request(k))).toThrow(/Credential authority revoked/);
  });
});
