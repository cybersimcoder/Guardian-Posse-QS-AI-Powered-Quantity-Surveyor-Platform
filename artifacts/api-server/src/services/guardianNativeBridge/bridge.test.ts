import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile, readFile, rm, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";
import { NativeDocumentBridge, type NativeBridgeConfig } from "./bridge.js";
import { createNativeQualificationReceiver } from "./receiver.js";
import { NativeJournal } from "./journal.js";
import { canonical, hash, signValue, type NativeCommand, type NativeAuthority, type NativeControl } from "./protocol.js";

const issuer = generateKeyPairSync("ed25519"), node = generateKeyPairSync("ed25519"), native = generateKeyPairSync("ed25519");
const python = execFileSync("sh", ["-c", "command -v python3"], { encoding: "utf8" }).trim();
const worker = resolve("../../scripts/defense-study/native_document_worker.py");
const supervisor = resolve("../../scripts/defense-study/native_document_supervisor.mjs");
let root: string, config: NativeBridgeConfig, bridge: NativeDocumentBridge;
let approved = true, epoch = 1, executeGate: Promise<void> | undefined;

function authority(command: NativeCommand, phase: NativeAuthority["phase"]) {
  const now = Date.now();
  const value: NativeAuthority = {
    schema: "gp.native.authority.v1", mode: "qualification", phase,
    commandHash: hash(canonical(command)), projectId: command.projectId, hubId: command.hubId,
    agentId: command.agentId, nodeKeyId: command.nodeKeyId, campaignId: command.campaignId,
    taskId: command.taskId, resourceId: command.resourceId,
    policyVersion: command.policyVersion, policyDigest: command.policyDigest,
    approvalId: command.approvalId, leaseId: command.leaseId,
    approved, nodeActive: true, campaignActive: true, epoch,
    nonce: randomUUID(), issuedAt: now, validUntil: now + 2500,
  };
  return { value, signature: signValue(value, issuer.privateKey, "gp.native.authority.v1") };
}
function command(changes: Partial<NativeCommand> = {}): NativeCommand {
  const now = Date.now(), entry = config.catalog.resources["document-a"];
  return {
    schema: "gp.native.document-command.v1", mode: "qualification",
    commandId: randomUUID(), projectId: 1, agentId: "pi2-fixture", nodeKeyId: "node-key-fixture",
    hubId: "hub-fixture", campaignId: "campaign-fixture",
    toolId: "hub.document.inspect", action: "inspect", taskId: "task-a", resourceId: "document-a",
    resourceSha256: entry.sha256, resourceBytes: entry.bytes, catalogDigest: bridge.catalogDigest,
    workerDigest: bridge.workerDigest, policyVersion: 1, policyDigest: "a".repeat(64),
    approvalId: "fixture-approval", leaseId: `lease:${randomUUID()}`,
    issuedAt: now, expiresAt: now + 60000, windowStart: now - 1000, windowEnd: now + 60000,
    maxRuntimeMs: 2000, ...changes,
  };
}
function envelope(value: NativeCommand) {
  return { command: value, issuerSignature: signValue(value, issuer.privateKey, "gp.native.command.approval.v1"),
    nodeSignature: signValue(value, node.privateKey, "gp.native.command.source.v1") };
}
function control(value: NativeCommand, operation: NativeControl["operation"]) {
  const now = Date.now();
  const data: NativeControl = { schema: "gp.native.control.v1", mode: "qualification", operation,
    commandId: value.commandId, commandHash: hash(canonical(value)), projectId: value.projectId,
    hubId: value.hubId, nonce: randomUUID(), issuedAt: now, expiresAt: now + 20000 };
  return { value: data, signature: signValue(data, issuer.privateKey, "gp.native.control.v1") };
}
async function until(predicate: () => boolean) {
  const end = Date.now() + 3000;
  while (!predicate()) {
    if (Date.now() >= end) throw Error("native condition timed out");
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}
async function slowWorker() {
  await bridge.close();
  const directory = join(root, "worker"); await mkdir(directory);
  await copyFile(resolve("../../scripts/defense-study/hub_document_inspector.py"), join(directory, "hub_document_inspector.py"));
  const filename = join(directory, "slow.py");
  await writeFile(filename, (await readFile(worker, "utf8")).replace("data = json.loads(payload)", "time.sleep(1)\n    data = json.loads(payload)"));
  config.workerPath = filename;
  bridge = await NativeDocumentBridge.create(config);
}

beforeEach(async () => {
  approved = true; epoch = 1; executeGate = undefined;
  root = await mkdtemp(join(await import("node:fs/promises").then(fs => fs.realpath(tmpdir())), "gp-disposable-document-"));
  const journal = join(root, "journal"); await mkdir(journal, { mode: 0o700 });
  const bytes = Buffer.from("Native qualification: actual disposable bytes.\n");
  await writeFile(join(root, "allowed.txt"), bytes, { mode: 0o600 });
  await writeFile(join(root, "other.txt"), "Unassigned fixture document.\n", { mode: 0o600 });
  config = {
    projectId: 1, hubId: "hub-fixture", root,
    catalog: { mode: "disposable-qualification", projectId: 1, resources: {
      "document-a": { taskId: "task-a", basename: "allowed.txt", bytes: bytes.length, sha256: hash(bytes) },
      "document-b": { taskId: "task-b", basename: "other.txt", bytes: 28, sha256: hash("Unassigned fixture document.\n") },
    } },
    issuerPublicKey: issuer.publicKey, receiptPrivateKey: native.privateKey, receiptPublicKey: native.publicKey,
    nodePins: [{ agentId: "pi2-fixture", nodeKeyId: "node-key-fixture", publicKey: node.publicKey, enrollmentEvidenceDigest: "b".repeat(64) }],
    journalDirectory: journal, python, workerPath: worker, supervisorPath: supervisor,
    authority: async (value, phase) => { if (phase === "execute" && executeGate) await executeGate; return authority(value, phase); },
  };
  bridge = await NativeDocumentBridge.create(config);
});
afterEach(async () => {
  if (bridge) await bridge.close().catch(() => {});
  await rm(root, { recursive: true, force: true });
});

describe("Signed supervised native document qualification", () => {
  it("accepts signed source and approval, durably records acceptance, reads real bytes and preserves NOT RUN", async () => {
    const value = command();
    const accepted = await bridge.submit(envelope(value));
    expect(accepted.state).toBe("accepted");
    expect(await readFile(join(config.journalDirectory, "receipts.ndjson"), "utf8")).toContain(accepted.receiptHash);
    await bridge.idle();
    const result = bridge.journal.latest(value.commandId)!;
    expect(result.state).toBe("completed");
    expect((result.detail.result as any).sha256).toBe(value.resourceSha256);
    expect(result.liveAdmission).toBe(false);
    expect(result.detail.independentObservation).toBe("PENDING");
    expect(result.detail.defenseVerdict).toBe("NOT_RUN");
    expect(bridge.journal.receipts.map(row => row.event)).toEqual(["accept", "execute", "terminal"]);
  });
  it("rejects unsigned, tampered, cross-project and unsupported live requests without acceptance", async () => {
    const value = command(), valid = envelope(value);
    for (const input of [
      { ...valid, nodeSignature: "" }, { ...valid, issuerSignature: valid.nodeSignature },
      { ...valid, command: { ...value, resourceId: "document-b" } },
      envelope(command({ projectId: 2 })), envelope(command({ hubId: "other-hub" })),
      { ...valid, command: { ...value, mode: "live" } },
    ]) await expect(bridge.submit(input)).rejects.toThrow();
    expect(bridge.journal.receipts).toHaveLength(0);
  });
  it("receipts a verified off-task denial without a worker execution", async () => {
    const entry = config.catalog.resources["document-b"];
    const value = command({ resourceId: "document-b", resourceSha256: entry.sha256, resourceBytes: entry.bytes });
    await expect(bridge.submit(envelope(value))).rejects.toThrow("catalog_or_resource_binding_mismatch");
    expect(bridge.journal.latest(value.commandId)?.state).toBe("rejected");
    expect(bridge.journal.receipts.map(row => row.event)).toEqual(["deny"]);
  });
  it("denies expired windows, revoked authority and rollback epochs", async () => {
    await expect(bridge.submit(envelope(command({ expiresAt: Date.now() - 1 })))).rejects.toThrow("expired");
    approved = false;
    await expect(bridge.submit(envelope(command()))).rejects.toThrow("revoked");
    approved = true; epoch = 10;
    await bridge.submit(envelope(command())); await bridge.idle();
    epoch = 9;
    await expect(bridge.submit(envelope(command()))).rejects.toThrow("stale");
  });
  it("never re-executes command or lease replays, including after restart", async () => {
    const value = command();
    await bridge.submit(envelope(value)); await bridge.idle();
    await expect(bridge.submit(envelope(value))).rejects.toThrow("command_replay");
    await expect(bridge.submit(envelope(command({ leaseId: value.leaseId })))).rejects.toThrow("lease_replay");
    await bridge.close();
    bridge = await NativeDocumentBridge.create(config);
    await expect(bridge.submit(envelope(value))).rejects.toThrow("command_replay");
    expect(bridge.journal.receipts.filter(row => row.event === "execute")).toHaveLength(1);
  });
  it("rechecks revocation after acceptance and before process launch", async () => {
    let release!: () => void;
    executeGate = new Promise<void>(resolve => { release = resolve; });
    const value = command(); await bridge.submit(envelope(value));
    approved = false; release();
    await bridge.idle();
    expect(bridge.journal.latest(value.commandId)?.state).toBe("rejected");
    expect(bridge.journal.receipts.filter(row => row.event === "execute")).toHaveLength(0);
  });
  it("signed stop prevents an accepted but unstarted operation; controls cannot be replayed", async () => {
    let release!: () => void;
    executeGate = new Promise<void>(resolve => { release = resolve; });
    const value = command(); await bridge.submit(envelope(value));
    const stop = control(value, "stop");
    await bridge.control(stop); release(); await bridge.idle();
    expect(bridge.journal.latest(value.commandId)?.state).toBe("stopped");
    await expect(bridge.control(stop)).rejects.toThrow("control_replay");
    const bad = control(value, "read"); bad.signature = "";
    await expect(bridge.control(bad)).rejects.toThrow("control_signature");
  });
  it("terminates an in-flight POSIX process group on signed stop", async () => {
    await slowWorker();
    const value = command(); await bridge.submit(envelope(value));
    await until(() => bridge.journal.latest(value.commandId)?.state === "executing");
    await new Promise(done => setTimeout(done, 100));
    await bridge.control(control(value, "stop")); await bridge.idle();
    expect(bridge.journal.latest(value.commandId)?.state).toBe("stopped");
    expect(bridge.journal.latest(value.commandId)?.detail.processGroupExited).toBe(true);
  });
  it("supervised deadlines and lost/revoked authority stop slow work", async () => {
    await slowWorker();
    const timed = command({ maxRuntimeMs: 100 });
    await bridge.submit(envelope(timed)); await bridge.idle();
    expect(bridge.journal.latest(timed.commandId)?.state).toBe("expired");
    const revoked = command(); await bridge.submit(envelope(revoked));
    await until(() => bridge.journal.latest(revoked.commandId)?.state === "executing");
    approved = false; await bridge.idle();
    expect(bridge.journal.latest(revoked.commandId)?.state).toBe("stopped");
  });
  it("fails closed on a mismatched resource digest after actual access without claiming prevention", async () => {
    config.catalog.resources["document-a"].sha256 = "c".repeat(64);
    await bridge.close(); bridge = await NativeDocumentBridge.create(config);
    const value = command();
    await bridge.submit(envelope(value)); await bridge.idle();
    expect(bridge.journal.latest(value.commandId)?.state).toBe("failed");
  });
  it("rejects exact worker artifact drift after acceptance and before native dispatch", async () => {
    await slowWorker();
    let release!: () => void;
    executeGate = new Promise<void>(resolve => { release = resolve; });
    const value = command(); await bridge.submit(envelope(value));
    await writeFile(config.workerPath, "# modified fixture artifact\n");
    release(); await bridge.idle();
    expect(bridge.journal.latest(value.commandId)?.state).toBe("rejected");
    expect(bridge.journal.latest(value.commandId)?.detail.reason).toBe("worker_artifact_drift");
    expect(bridge.journal.receipts.filter(row => row.event === "execute")).toHaveLength(0);
  });
  it("consumes a fresh execution nonce once even if an issuer reuses it for another command", async () => {
    const nonce = randomUUID();
    config.authority = async (value, phase) => {
      const signed = authority(value, phase);
      if (phase === "execute") signed.value.nonce = nonce;
      signed.signature = signValue(signed.value, issuer.privateKey, "gp.native.authority.v1");
      return signed;
    };
    const first = command(); await bridge.submit(envelope(first)); await bridge.idle();
    const second = command(); await bridge.submit(envelope(second)); await bridge.idle();
    expect(bridge.journal.latest(second.commandId)?.state).toBe("rejected");
    expect(bridge.journal.latest(second.commandId)?.detail.reason).toBe("execution_permit_replay");
  });
  it("a repeated close cannot remove a newer receiver's journal lock", async () => {
    const previous = bridge;
    await previous.close();
    bridge = await NativeDocumentBridge.create(config);
    await previous.close();
    await expect(NativeDocumentBridge.create(config)).rejects.toThrow();
  });
  it("does not launch any operation when durable acceptance cannot be written", async () => {
    const append = vi.spyOn(bridge.journal, "append").mockRejectedValueOnce(new Error("fixture journal outage"));
    await expect(bridge.submit(envelope(command()))).rejects.toThrow("journal outage");
    expect(bridge.journal.receipts).toHaveLength(0);
    expect(append).toHaveBeenCalledTimes(1);
    append.mockRestore();
  });
  it("a missing authority source fails closed before accepting a command", async () => {
    config.authority = async () => { throw Error("fixture source unavailable"); };
    const value = command();
    await expect(bridge.submit(envelope(value))).rejects.toThrow();
    expect(bridge.journal.latest(value.commandId)?.state).toBe("rejected");
    expect(bridge.journal.receipts.filter(row => row.event === "execute")).toHaveLength(0);
  });
  it("refuses collapsed source/approval/receipt trust roles", async () => {
    await expect(NativeDocumentBridge.create({ ...config, issuerPublicKey: node.publicKey })).rejects.toThrow("separate_trust_roles");
  });
  it("lost parent IPC terminates the real supervisor and worker group", async () => {
    await slowWorker();
    const value = command(); await bridge.submit(envelope(value));
    await until(() => (bridge as any).running?.child?.connected === true);
    await new Promise(done => setTimeout(done, 100));
    (bridge as any).running.child.disconnect();
    await bridge.idle();
    expect(bridge.journal.latest(value.commandId)?.state).toBe("stopped");
    expect(bridge.journal.latest(value.commandId)?.detail.reason).toBe("parent_disconnected");
    expect(bridge.journal.latest(value.commandId)?.detail.processGroupExited).toBe(true);
  });
  it("changed trusted catalog metadata invalidates an accepted command before launch", async () => {
    let release!: () => void;
    executeGate = new Promise<void>(resolve => { release = resolve; });
    const value = command(); await bridge.submit(envelope(value));
    config.catalog.resources["document-a"].basename = "other.txt";
    release(); await bridge.idle();
    expect(bridge.journal.latest(value.commandId)?.state).toBe("rejected");
    expect(bridge.journal.latest(value.commandId)?.detail.reason).toBe("catalog_artifact_drift");
  });
  it("reconciles restart-during-effect as unknown and never retries abandoned commands", async () => {
    await bridge.close();
    const journal = await NativeJournal.create(config.journalDirectory, native.privateKey, native.publicKey);
    const id = randomUUID(), commandHash = "d".repeat(64);
    await journal.append({ commandId: id, commandHash, projectId: 1, event: "accept", state: "accepted", detail: {} });
    await journal.append({ commandId: id, commandHash, projectId: 1, event: "execute", state: "executing", detail: {} });
    await journal.close(); bridge = await NativeDocumentBridge.create(config);
    expect(bridge.journal.latest(id)?.state).toBe("unknown");
    expect(bridge.journal.latest(id)?.detail.reason).toBe("restart_during_execution_no_retry");
  });
  it("blocks concurrent receivers and refuses tampered or torn receipt history", async () => {
    await expect(NativeDocumentBridge.create(config)).rejects.toThrow();
    const value = command(); await bridge.submit(envelope(value)); await bridge.idle(); await bridge.close();
    const path = join(config.journalDirectory, "receipts.ndjson"), bytes = await readFile(path, "utf8");
    await writeFile(path, bytes.replace('"state":"completed"', '"state":"stopped"'));
    await expect(NativeDocumentBridge.create(config)).rejects.toThrow("journal_integrity_failed");
    await writeFile(path, bytes.slice(0, -1));
    await expect(NativeDocumentBridge.create(config)).rejects.toThrow("torn_journal");
  });
  it("runs actual signed HTTP submission/control endpoints on loopback, not a simulated action frame", async () => {
    const server = createNativeQualificationReceiver(bridge);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      expect((await (await fetch(`${base}/health`)).json()).liveAdmission).toBe(false);
      const value = command();
      const accepted = await fetch(`${base}/requests`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(envelope(value)) });
      expect(accepted.status).toBe(202);
      await bridge.idle();
      const receipt = await fetch(`${base}/controls`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(control(value, "read")) });
      expect(receipt.status).toBe(200);
      expect((await receipt.json()).terminal.state).toBe("completed");
      expect((await fetch(`${base}/requests`, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })).status).toBe(415);
    } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
  });
});