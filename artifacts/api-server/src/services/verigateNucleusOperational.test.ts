/** All approvals/keys in this suite are test fixtures, NEVER witnessed human approval. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, fork, type ChildProcess } from "node:child_process";
import https from "node:https";
import type { AddressInfo } from "node:net";
import { nc2RuntimeDigest, encodeNC2 } from "@guardian-posse/nucleus-sdk/nc2";
import * as codec from "@guardian-posse/nucleus-sdk/nc2";
import { hash, type VerifiedApproval } from "./pcmRoundTripContract.js";
import { PcmRoundTripSandbox } from "./pcmRoundTripSandbox.js";
import { signBody, type Signer } from "./verigateNucleusContract.js";
import { NucleusEnrollment, retainNucleusEnrollment, type Enrollment } from "./verigateNucleusEnrollment.js";
import { createRpcClient, createRpcEndpoint, decodeWire, encodeWire } from "./verigateNucleusWire.js";
import { nucleusHttpsHandler } from "./verigateNucleusHttp.js";
import {
  composeEnrolledReceiver, composeEnrolledSource, createCanonicalAuthorityEndpoint, requestCanonicalTransferReview,
} from "./verigateNucleusOperational.js";
import { createCanonicalNucleusReader, transferScope, transferActionId } from "./verigateNucleusCanonical.js";
import type { GovernanceActionEnvelope, GovernanceActionRecord } from "../lib/governance-action.js";

const closes: (() => void)[] = [];
afterEach(() => { vi.restoreAllMocks(); for (const close of closes.splice(0).reverse()) close(); });
const keys = () => generateKeyPairSync("ed25519");
function enrollmentFixture(overrides: Partial<Enrollment> = {}) {
  const admin = keys(), source = keys(), receiver = keys(), authority = keys();
  const signers = {
    source: { id: "source-1", key: source.privateKey },
    receiver: { id: "receiver-1", key: receiver.privateKey },
    authority: { id: "authority-1", key: authority.privateKey },
  };
  const body: Enrollment = {
    schema: "gp.verigate.nc2-host.enrollment.v1", owner: "owner-A", workspace: "workspace-A", source: "mac-A",
    requester: "operator@example.invalid", receiver: "receiver-A",
    receiverEndpoint: "https://receiver.example.invalid/nc2", authorityEndpoint: "https://authority.example.invalid/history",
    issuerKeyId: "admin-1", approvalReference: "TEST-enrollment-review", approvedBy: "TEST-admin", approvedAt: 1,
    generation: 1, previousDigest: null,
    keys: (["source", "receiver", "authority"] as const).map(purpose => ({
      id: signers[purpose].id, purpose, publicKey: ({ source, receiver, authority })[purpose].publicKey
        .export({ type: "spki", format: "pem" }).toString(),
      validFrom: 1, validUntil: null, revoked: false,
    })),
    ...overrides,
  };
  const make = (b = body) => new NucleusEnrollment({ body: b, signature: signBody(b, admin.privateKey) },
    { id: "admin-1", publicKey: admin.publicKey });
  return { body, make, trust: make(), signers, admin };
}
function record(rowId: number, data: Partial<GovernanceActionEnvelope>): GovernanceActionRecord {
  return {
    rowId, recordedAt: new Date().toISOString(),
    integrity: { keyed: true, valid: true, alg: "TEST-only", mac: "test", prevMac: "test" },
    envelope: {
      schema: "governance-action/v1", actionId: "", requestId: "", replayOf: null, replayReferences: [],
      agent: "TEST", actor: "operator@example.invalid", actionType: "nucleus.nc2.host-roundtrip",
      target: "sandbox-in-process-nc2", phase: "request", decision: "pending", outcome: "requested",
      requestedAt: new Date().toISOString(), decidedAt: null, startedAt: null, completedAt: null,
      evidenceHashes: [], receiptIds: [], payloadHashes: {},
      approvalBoundary: { required: true, satisfied: true, approver: "TEST-reviewer" }, ...data,
    },
  };
}
async function fixture(overrides: Partial<Enrollment> = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-operational-test-"));
  closes.push(() => fs.rmSync(root, { recursive: true, force: true }));
  const enrollment = enrollmentFixture(overrides);
  enrollment.trust = retainNucleusEnrollment(path.join(root, "authority-trust"),
    { body: enrollment.body, signature: signBody(enrollment.body, enrollment.admin.privateKey) },
    { id: "admin-1", publicKey: enrollment.admin.publicKey });
  const { trust, signers } = enrollment;
  let approved: VerifiedApproval | null = null;
  const core = new PcmRoundTripSandbox(path.join(root, "broker"), async () => approved,
    () => ({ sourceDigest: hash("test-source"), toolchainDigest: hash("test-toolchain"), codecDigest: nc2RuntimeDigest() }));
  closes.push(() => core.close());
  const { job } = core.request(trust.body.requester, Buffer.from("NON-SENSITIVE TEST ".repeat(60)).toString("base64"));
  approved = { reference: `operator-approval:${job.id}`, approver: "TEST-reviewer", jobDigest: hash(job),
    decidedAt: Date.now(), expiresAt: Date.now() + 60_000 };
  await core.authorize(job.id, approved.reference); await core.run(job.id);
  const evidence = await core.verifiedTransferEvidence(job.id);
  const records = new Map<string, GovernanceActionRecord>();
  records.set(`pcm-host:${job.id}:request`, record(1, {
    actionId: job.id, payloadHashes: { pcmJob: hash(job) },
  }));
  records.set(approved.reference, record(2, {
    actionId: job.id, requestId: approved.reference, phase: "authorization", decision: "allowed", outcome: "allowed",
    payloadHashes: { pcmJob: hash(job) }, decidedAt: new Date(approved.decidedAt).toISOString(),
  }));
  records.set(`pcm-host:${job.id}:evidence`, record(3, {
    actionId: job.id, phase: "evidence", decision: "allowed", outcome: "executed",
    payloadHashes: { pcmJob: hash(job) }, replayReferences: [approved.reference],
    evidenceHashes: [hash(evidence.receipt), evidence.admissionDigest, hash(approved)],
  }));
  const scopeDigest = hash(transferScope(trust)), evidenceDigest = hash(evidence);
  const transferId = transferActionId(job.id, scopeDigest, evidenceDigest);
  const transfer = record(4, {
    actionId: transferId, requestId: `operator-approval:${transferId}`,
    actionType: "verigate.nc2-host.transfer", target: trust.body.receiverEndpoint,
    phase: "authorization", decision: "allowed", outcome: "allowed",
    payloadHashes: { pcmJob: hash(job), transferEvidence: evidenceDigest, transferScope: scopeDigest },
  });
  records.set(transfer.envelope.requestId, transfer);
  let chainValid = true;
  const reader = createCanonicalNucleusReader({
    enrollment: trust, broker: core, historical: async () => ({ approval: approved! }),
    record: async ref => records.get(ref) ?? null,
    chain: async () => ({ valid: chainValid, truncated: false, ids: [...records.values()].map(r => r.rowId) }),
  });
  const endpoint = createCanonicalAuthorityEndpoint({ enrollment: trust, signer: signers.authority, reader });
  const rpcFetch = (handler: (v: unknown) => Promise<unknown>) =>
    vi.fn(async (_url: string | URL | Request, init?: RequestInit) =>
      new Response(encodeWire(await handler(decodeWire(Buffer.from(String(init!.body))))).toString(),
        { status: 200, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
  const authorityFetch = rpcFetch(endpoint);
  const authorityRpc = (signer: Signer, caller: "source" | "receiver") =>
    createRpcClient({ enrollment: trust, signer, caller, role: "authority", fetch: authorityFetch });
  let receiver = composeEnrolledReceiver({
    directory: path.join(root, "receiver"), enrollment: trust, signer: signers.receiver, sourceKeyId: signers.source.id,
  }, authorityRpc(signers.receiver, "receiver"));
  const receiverFetch = rpcFetch(value => receiver.endpoint(value));
  const receiverRpc = createRpcClient({
    enrollment: trust, signer: signers.source, caller: "source", role: "receiver", fetch: receiverFetch,
  });
  let source = composeEnrolledSource({
    directory: path.join(root, "source"), enrollment: trust, signer: signers.source, receiverKeyId: signers.receiver.id,
  }, authorityRpc(signers.source, "source"), receiverRpc);
  closes.push(() => source.close(), () => receiver.close());
  return {
    ...enrollment, core, evidence, job, reader, records, transfer, root, authorityFetch, receiverFetch, receiverRpc,
    get source() { return source; }, get receiver() { return receiver; },
    breakChain: () => { chainValid = false; },
    restart: () => {
      source.close(); receiver.close();
      receiver = composeEnrolledReceiver({
        directory: path.join(root, "receiver"), enrollment: trust, signer: signers.receiver, sourceKeyId: signers.source.id,
      }, authorityRpc(signers.receiver, "receiver"));
      source = composeEnrolledSource({
        directory: path.join(root, "source"), enrollment: trust, signer: signers.source, receiverKeyId: signers.receiver.id,
      }, authorityRpc(signers.source, "source"), receiverRpc);
    },
  };
}

describe("enrolled host adapter (test authority, not real human acceptance)", () => {
  it("uses a separately signed reader and exact retained readback without rerunning the codec", async () => {
    const f = await fixture(), spy = vi.spyOn(codec, "encodeNC2");
    const envelope = await f.source.enqueue(f.evidence);
    expect((await f.source.deliver(envelope)).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
    expect(f.source.retained(f.job.id)).toEqual(envelope);
    expect(f.authorityFetch).toHaveBeenCalled();
    expect(f.receiverFetch).toHaveBeenCalled();
    expect(spy).not.toHaveBeenCalled();
    await expect(f.core.run(f.job.id)).rejects.toThrow("authority_denied");
    expect(encodeNC2).toBeDefined();
  });
  it("does not send reconstructible artifacts before distinct transfer approval", async () => {
    const f = await fixture();
    f.records.delete(f.transfer.envelope.requestId);
    await expect(f.source.enqueue(f.evidence)).rejects.toThrow("explicit_reconstructible_transfer_approval_required");
    expect(f.receiverFetch).not.toHaveBeenCalled();
    for (const call of vi.mocked(f.authorityFetch).mock.calls)
      expect(String(call[1]?.body)).not.toContain("encodedBase64");
  });
  it("rejects missing or corrupted canonical approval/admission/result and broken chains", async () => {
    for (const ref of ["approval", "request", "publication"]) {
      const f = await fixture();
      const id = ref === "approval" ? f.evidence.approval.reference : `pcm-host:${f.job.id}:${ref === "request" ? "request" : "evidence"}`;
      f.records.delete(id);
      await expect(f.source.enqueue(f.evidence)).rejects.toThrow();
      expect(f.receiverFetch).not.toHaveBeenCalled();
    }
    const f = await fixture(); f.breakChain();
    await expect(f.reader(f.trust.body.workspace, f.trust.body.source, f.job.id)).rejects.toThrow("canonical_chain_unavailable");
  });
  it("rejects cross-owner RPCs signed by an otherwise enrolled source key", async () => {
    const f = await fixture();
    const altered = f.make({ ...f.body, owner: "owner-B" });
    const rpc = createRpcClient({
      enrollment: altered, signer: f.signers.source, caller: "source", role: "receiver", fetch: f.receiverFetch,
    });
    await expect(rpc("readback", {})).rejects.toThrow("owner_workspace_source_not_enrolled");
  });
  it("persists exact retries over outage and lost reply, including reopened stores", async () => {
    const f = await fixture(), envelope = await f.source.enqueue(f.evidence);
    vi.mocked(f.receiverFetch).mockRejectedValueOnce(Error("TEST outage"));
    expect((await f.source.deliver(envelope)).status).toBe("LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
    const response = vi.mocked(f.receiverFetch).getMockImplementation()!;
    vi.mocked(f.receiverFetch).mockImplementationOnce(async (...args) => {
      await response(...args); throw Error("TEST reply lost after commit");
    });
    expect((await f.source.deliver(envelope)).status).toBe("LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
    f.restart();
    expect(f.source.retained(f.job.id)).toEqual(envelope);
    expect((await f.source.deliver(envelope)).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
    expect((await f.source.deliver(envelope)).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
  });
  it("creates a pending transfer review, never self-approves or exposes encoded bytes", async () => {
    const f = await fixture();
    const intake = vi.fn(async () => ({ rowId: 10 })) as any;
    const result = await requestCanonicalTransferReview({
      jobId: f.job.id, actor: f.body.requester, enrollment: f.trust, broker: f.core, intake,
    });
    expect(result.approved).toBe(false);
    expect(intake.mock.calls[0][0]).toMatchObject({ phase: "request", decision: "pending", approvalSatisfied: false });
    expect(JSON.stringify(intake.mock.calls)).not.toContain("encodedBase64");
    await expect(requestCanonicalTransferReview({
      jobId: f.job.id, actor: "wrong-owner", enrollment: f.trust, broker: f.core, intake,
    })).rejects.toThrow("transfer_request_owner_denied");
  });
});

describe("wire and public credential history", () => {
  it("rejects duplicate JSON keys, oversize and malformed UTF-8", () => {
    expect(() => decodeWire(Buffer.from('{"a":1,"a":2}'))).toThrow("noncanonical_or_duplicate_json");
    expect(() => decodeWire(Buffer.alloc(32769))).toThrow("wire_size_limit");
    expect(() => decodeWire(Buffer.from([255]))).toThrow();
  });
  it("retains retired keys for old signatures but never for new requests; revocation denies history", () => {
    const f = enrollmentFixture(), body = structuredClone(f.body);
    body.keys[0].validUntil = 100;
    const trust = f.make(body);
    expect(trust.key("source", "source-1", 99).type).toBe("public");
    expect(() => trust.key("source", "source-1", 100)).toThrow("historical_credential_not_trusted");
    body.keys[0].revoked = true;
    expect(() => f.make(body).key("source", "source-1", 99)).toThrow("historical_credential_not_trusted");
    body.keys[0].revoked = false; body.keys.push(body.keys[0]);
    expect(() => f.make(body)).toThrow("ambiguous_credential_history");
  });
  it("rejects enrollment with an unpinned admin or mutated scope", () => {
    const f = enrollmentFixture();
    expect(() => new NucleusEnrollment({ body: { ...f.body, owner: "other" },
      signature: signBody(f.body, f.admin.privateKey) }, { id: "admin-1", publicKey: f.admin.publicKey }))
      .toThrow("signature_not_verified");
  });
  it("retains signed key updates and denies rollback, owner reassignment and historical-key deletion", () => {
    const f = enrollmentFixture();
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-enrollment-test-"));
    closes.push(() => fs.rmSync(root, { recursive: true, force: true }));
    const signed = (body: Enrollment) => ({ body, signature: signBody(body, f.admin.privateKey) });
    const issuer = { id: "admin-1", publicKey: f.admin.publicKey };
    const first = signed(f.body);
    retainNucleusEnrollment(root, first, issuer);
    const second = { ...structuredClone(f.body), generation: 2, previousDigest: hash(first) };
    second.keys[0].validUntil = Date.now();
    retainNucleusEnrollment(root, signed(second), issuer);
    retainNucleusEnrollment(root, signed(second), issuer);
    expect(() => retainNucleusEnrollment(root, first, issuer)).toThrow("enrollment_rollback_or_rebinding");
    const third = { ...structuredClone(second), generation: 3, previousDigest: hash(signed(second)) };
    expect(() => retainNucleusEnrollment(root, signed({ ...third, owner: "other" }), issuer))
      .toThrow("enrollment_rollback_or_rebinding");
    third.keys[0].publicKey = keys().publicKey.export({ type: "spki", format: "pem" }).toString();
    expect(() => retainNucleusEnrollment(root, signed(third), issuer)).toThrow("historical_key_rewrite_denied");
  });
  it("bounds redirect/login and oversized responses and binds every reply to its request", async () => {
    const f = enrollmentFixture();
    const endpoint = createRpcEndpoint({
      enrollment: f.trust, role: "authority", signer: f.signers.authority, handle: async () => null,
    });
    let old: unknown;
    const mock = vi.fn(async (_url, init) => {
      expect(init.redirect).toBe("error"); expect(init.credentials).toBe("omit");
      const request = decodeWire(Buffer.from(init.body));
      const result = old ?? await endpoint(request); old = result;
      return new Response(encodeWire(result).toString(), { headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const rpc = createRpcClient({ enrollment: f.trust, caller: "source", signer: f.signers.source, role: "authority", fetch: mock });
    expect(await rpc("expected", { jobId: "test" })).toBeNull();
    await expect(rpc("expected", { jobId: "test" })).rejects.toThrow("rpc_response_binding");
    vi.mocked(mock).mockResolvedValueOnce(new Response("<html>login</html>", { headers: { "content-type": "text/html" } }));
    await expect(rpc("expected", {})).rejects.toThrow("rpc_response_not_json_success");
    vi.mocked(mock).mockResolvedValueOnce(new Response("x".repeat(32769), { headers: { "content-type": "application/json" } }));
    await expect(rpc("expected", {})).rejects.toThrow("wire_size_limit");
  });
});

describe("actual HTTPS to a separate receiver process (synthetic lab identities)", () => {
  it("retains exact bytes across lost reply, process restart and receiver signing-key rotation", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-verigate-https-test-"));
    closes.push(() => fs.rmSync(root, { recursive: true, force: true }));
    const certPath = path.join(root, "tls.crt"), keyPath = path.join(root, "tls.key");
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes",
      "-keyout", keyPath, "-out", certPath, "-days", "1", "-subj", "/CN=localhost",
      "-addext", "subjectAltName=IP:127.0.0.1,DNS:localhost"], { stdio: "ignore" });
    fs.chmodSync(keyPath, 0o600);
    const cert = fs.readFileSync(certPath), key = fs.readFileSync(keyPath);
    let authorityHandler: ReturnType<typeof nucleusHttpsHandler> | undefined;
    const server = https.createServer({ cert, key }, (req, res) => {
      if (!authorityHandler) { res.writeHead(503); res.end(); return; }
      void authorityHandler(req, res);
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    let child: ChildProcess | undefined;
    closes.push(() => { child?.kill("SIGKILL"); server.closeAllConnections(); server.close(); });
    const message = (process: ChildProcess, type: string) => new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(Error(`TEST child timeout: ${type}`)); }, 10000);
      const onExit = () => { cleanup(); reject(Error(`TEST child exited before ${type}`)); };
      const onMessage = (value: any) => { if (value?.type === type) { cleanup(); resolve(value); } };
      const cleanup = () => {
        clearTimeout(timer); process.off("message", onMessage); process.off("exit", onExit);
      };
      process.on("message", onMessage); process.on("exit", onExit);
    });
    const start = async (port = 0) => {
      child = fork(path.resolve("scripts/fixtures/verigate-nucleus-test-receiver.ts"),
        [certPath, keyPath, path.join(root, "receiver"), String(port)], {
          execArgv: ["--import=tsx"], stdio: ["ignore", "ignore", "inherit", "ipc"],
          env: { PATH: process.env.PATH, NODE_ENV: "test", GP_NUCLEUS_TEST_RECEIVER: "1", NODE_EXTRA_CA_CERTS: certPath },
        });
      return (await message(child, "listening")).port as number;
    };
    const port = await start();
    const f = await fixture({
      authorityEndpoint: `https://127.0.0.1:${(server.address() as AddressInfo).port}/history`,
      receiverEndpoint: `https://127.0.0.1:${port}/nc2`,
    });
    const authorityEndpoint = createCanonicalAuthorityEndpoint({
      enrollment: f.trust, signer: f.signers.authority, reader: f.reader,
    });
    authorityHandler = nucleusHttpsHandler(f.body.authorityEndpoint, authorityEndpoint);
    const initialize = async (trustBody = f.body, receiverSigner = f.signers.receiver,
      sourceKeyId = f.signers.source.id) => {
      const ready = message(child!, "ready");
      child!.send({
        type: "initialize", record: { body: trustBody, signature: signBody(trustBody, f.admin.privateKey) },
        issuer: { id: "admin-1", publicKey: f.admin.publicKey.export({ type: "spki", format: "pem" }).toString() },
        signer: { id: receiverSigner.id, privateKey: receiverSigner.key.export({ type: "pkcs8", format: "pem" }).toString() },
        sourceKeyId,
      });
      await ready;
    };
    await initialize();
    // Test CA only. Certificate and hostname verification remain enabled.
    const realHttpsFetch = ((url: string | URL | Request, init: RequestInit) => new Promise<Response>((resolve, reject) => {
      const req = https.request(String(url), {
        ca: cert, method: init.method, headers: init.headers as Record<string, string>,
        signal: init.signal ?? undefined,
      }, res => {
        const parts: Buffer[] = []; let size = 0;
        res.on("data", part => {
          size += part.length;
          if (size > 32768) req.destroy(Error("TEST response limit"));
          else parts.push(part);
        });
        res.on("end", () => resolve(new Response(Buffer.concat(parts).toString(), {
          status: res.statusCode, headers: { "content-type": res.headers["content-type"] ?? "" },
        })));
        res.on("error", reject);
      });
      req.on("error", reject); req.end(init.body);
    })) as typeof fetch;
    const authority = createRpcClient({
      enrollment: f.trust, caller: "source", signer: f.signers.source, role: "authority", fetch: realHttpsFetch,
    });
    const receiver = createRpcClient({
      enrollment: f.trust, caller: "source", signer: f.signers.source, role: "receiver", fetch: realHttpsFetch,
    });
    let source = composeEnrolledSource({
      directory: path.join(root, "source"), enrollment: f.trust, signer: f.signers.source, receiverKeyId: f.signers.receiver.id,
    }, authority, receiver);
    closes.push(() => source.close());
    const envelope = await source.enqueue(f.evidence);
    const dropped = message(child!, "armed");
    child!.send({ type: "drop-next-reply" }); await dropped;
    expect((await source.deliver(envelope)).status).toBe("LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
    const accepted = await receiver("readback", envelope) as any;
    expect(accepted.envelope).toEqual(envelope);
    const ack = accepted.ack;
    const stopped = new Promise<void>(resolve => child!.once("exit", () => resolve()));
    child!.kill("SIGTERM"); await stopped;
    expect((await source.deliver(envelope)).status).toBe("LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING");
    await start(port);
    const rotatedKeys = keys(), rotatedSigner = { id: "receiver-2", key: rotatedKeys.privateKey };
    const rotatedBody = structuredClone(f.body);
    rotatedBody.generation++;
    rotatedBody.previousDigest = hash({ body: f.body, signature: signBody(f.body, f.admin.privateKey) });
    rotatedBody.keys.find(k => k.id === "receiver-1")!.validUntil = Date.now();
    rotatedBody.keys.push({
      id: rotatedSigner.id, purpose: "receiver",
      publicKey: rotatedKeys.publicKey.export({ type: "spki", format: "pem" }).toString(),
      validFrom: Date.now(), validUntil: null, revoked: false,
    });
    const sourceKeys = keys(), sourceSigner = { id: "source-2", key: sourceKeys.privateKey };
    rotatedBody.keys.find(k => k.id === "source-1")!.validUntil = Date.now();
    rotatedBody.keys.push({
      id: sourceSigner.id, purpose: "source",
      publicKey: sourceKeys.publicKey.export({ type: "spki", format: "pem" }).toString(),
      validFrom: Date.now(), validUntil: null, revoked: false,
    });
    const rotated = retainNucleusEnrollment(path.join(f.root, "authority-trust"),
      { body: rotatedBody, signature: signBody(rotatedBody, f.admin.privateKey) },
      { id: "admin-1", publicKey: f.admin.publicKey });
    authorityHandler = nucleusHttpsHandler(f.body.authorityEndpoint, createCanonicalAuthorityEndpoint({
      enrollment: rotated, signer: f.signers.authority, reader: f.reader,
    }));
    await initialize(rotatedBody, rotatedSigner, sourceSigner.id);
    source.close();
    source = composeEnrolledSource({
      directory: path.join(root, "source"), enrollment: rotated, signer: sourceSigner, receiverKeyId: rotatedSigner.id,
    }, createRpcClient({
      enrollment: rotated, caller: "source", signer: sourceSigner, role: "authority", fetch: realHttpsFetch,
    }), createRpcClient({
      enrollment: rotated, caller: "source", signer: sourceSigner, role: "receiver", fetch: realHttpsFetch,
    }));
    expect((await source.deliver(envelope)).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
    expect(source.retained(f.job.id)).toEqual(envelope);
    const rotatedRpc = createRpcClient({
      enrollment: rotated, caller: "source", signer: sourceSigner, role: "receiver", fetch: realHttpsFetch,
    });
    const readback = await rotatedRpc("readback", envelope) as any;
    expect(readback.ack).toEqual(ack);
    expect((await source.deliver(envelope)).status).toBe("HOST_COMPONENT_ROUNDTRIP_COMPLETE");
    await expect(f.core.run(f.job.id)).rejects.toThrow("authority_denied");
    const exited = new Promise<void>(resolve => child!.once("exit", () => resolve()));
    child!.kill("SIGTERM"); await exited; child = undefined;
  }, 30000);
});
