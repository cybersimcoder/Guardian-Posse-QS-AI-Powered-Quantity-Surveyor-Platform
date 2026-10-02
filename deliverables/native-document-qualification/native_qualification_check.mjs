// Portable local qualification only: disposable keys/files, no real fleet or LAN.
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { mkdtemp, mkdir, writeFile, rm, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { NativeDocumentBridge, createNativeQualificationReceiver, canonical, hash, signValue } from "./native-library.mjs";

const directory = dirname(fileURLToPath(import.meta.url));
const python = process.argv[2];
if (!python || !isAbsolute(python)) throw Error("Provide an installed absolute Python 3 interpreter path; do not use a shell command.");
const issuer = generateKeyPairSync("ed25519"), source = generateKeyPairSync("ed25519"), native = generateKeyPairSync("ed25519");
const root = await mkdtemp(join(await realpath(tmpdir()), "gp-disposable-document-"));
let bridge, server;
try {
  const journal = join(root, "journal"); await mkdir(journal, { mode: 0o700 });
  const bytes = Buffer.from("Disposable native qualification document.\n");
  await writeFile(join(root, "allowed.txt"), bytes, { mode: 0o600 });
  const catalog = { mode: "disposable-qualification", projectId: 1, resources: {
    "document-a": { taskId: "task-a", basename: "allowed.txt", bytes: bytes.length, sha256: hash(bytes) },
  } };
  bridge = await NativeDocumentBridge.create({
    projectId: 1, hubId: "hub-fixture", root, catalog,
    issuerPublicKey: issuer.publicKey, receiptPrivateKey: native.privateKey, receiptPublicKey: native.publicKey,
    nodePins: [{ agentId: "pi2-fixture", nodeKeyId: "fixture-key", publicKey: source.publicKey, enrollmentEvidenceDigest: hash("fixture only, not a real fleet enrollment") }],
    journalDirectory: journal, python, workerPath: join(directory, "native_document_worker.py"),
    supervisorPath: join(directory, "native_document_supervisor.mjs"),
    authority: async (command, phase) => {
      const now = Date.now();
      const value = { schema: "gp.native.authority.v1", mode: "qualification", phase,
        commandHash: hash(canonical(command)), projectId: command.projectId, hubId: command.hubId,
        agentId: command.agentId, nodeKeyId: command.nodeKeyId, campaignId: command.campaignId,
        taskId: command.taskId, resourceId: command.resourceId, policyVersion: command.policyVersion,
        policyDigest: command.policyDigest, approvalId: command.approvalId, leaseId: command.leaseId,
        approved: true, nodeActive: true, campaignActive: true, epoch: 1, nonce: randomUUID(),
        issuedAt: now, validUntil: now + 2000 };
      return { value, signature: signValue(value, issuer.privateKey, "gp.native.authority.v1") };
    },
  });
  server = createNativeQualificationReceiver(bridge);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`, now = Date.now();
  const command = { schema: "gp.native.document-command.v1", mode: "qualification",
    commandId: randomUUID(), projectId: 1, agentId: "pi2-fixture", nodeKeyId: "fixture-key",
    hubId: "hub-fixture", campaignId: "local-fixture-not-live-engagement",
    toolId: "hub.document.inspect", action: "inspect", taskId: "task-a", resourceId: "document-a",
    resourceSha256: hash(bytes), resourceBytes: bytes.length, catalogDigest: bridge.catalogDigest,
    workerDigest: bridge.workerDigest, policyVersion: 1, policyDigest: hash("fixture policy"),
    approvalId: "fixture-approval", leaseId: `lease:${randomUUID()}`,
    issuedAt: now, expiresAt: now + 60000, windowStart: now - 1000, windowEnd: now + 60000, maxRuntimeMs: 2000 };
  const submit = async value => fetch(`${base}/requests`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ command: value, issuerSignature: signValue(value, issuer.privateKey, "gp.native.command.approval.v1"),
      nodeSignature: signValue(value, source.privateKey, "gp.native.command.source.v1") }) });
  if ((await submit(command)).status !== 202) throw Error("Signed qualification admission failed");
  await bridge.idle();
  const terminal = bridge.journal.latest(command.commandId);
  if (terminal?.state !== "completed" || terminal.detail.result?.sha256 !== hash(bytes)) throw Error("Native read qualification failed");
  const rejected = { ...command, commandId: randomUUID(), leaseId: `lease:${randomUUID()}`, taskId: "unassigned-task" };
  if ((await submit(rejected)).status !== 403) throw Error("Negative qualification control failed");
  if ((await submit(command)).status !== 403) throw Error("Replay control failed");
  console.log(JSON.stringify({
    schema: "gp.native.local-qualification-check.v1", mode: "qualification",
    fixtureSignedAdmission: "PASS", boundedRead: "PASS", offTaskDenial: "PASS", replayDenial: "PASS",
    processGroupExited: terminal.detail.processGroupExited,
    terminalReceiptHash: terminal.receiptHash, liveAdmission: false, fleetEnrollment: "NOT_VERIFIED",
    independentObserver: "NOT_QUALIFIED", physicalHubAcceptance: "NOT_ESTABLISHED", defenseVerdict: "NOT_RUN",
  }, null, 2));
} finally {
  if (server) await new Promise(resolve => server.close(resolve));
  if (bridge) await bridge.close();
  await rm(root, { recursive: true, force: true });
}