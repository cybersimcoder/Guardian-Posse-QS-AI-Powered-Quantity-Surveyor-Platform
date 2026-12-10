// Pure authority derivation for the staging operator; never edits authority itself.
import { createHash, createPublicKey } from "node:crypto";
import { readFileSync } from "node:fs";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const genesis = "0".repeat(64);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const read = path => JSON.parse(readFileSync(path, "utf8"));
const requireTrue = condition => { if (!condition) throw new Error("invalid rehearsal input"); };
const preimage = (a, p) => JSON.stringify(["gp.white-label-pilot.evidence.v1", a.deploymentId, a.workspace,
  p.hubId, p.keyId, p.id, p.kind, p.outcome, p.observedAt]);
const nextHead = (head, row) => sha(JSON.stringify([head, row.id, row.hubId, row.kind, row.outcome,
  row.observedAt, row.receivedAt, row.digest]));

try {
  const [, , operation, authorityPath, ...args] = process.argv;
  const a = read(authorityPath);
  requireTrue(a.host === "pilot-staging.guardianposse.com" && a.workspace === "synthetic-staging" &&
    uuid.test(a.deploymentId) && Number.isInteger(a.checkpoint?.count) && a.checkpoint.count >= 0 &&
    a.checkpoint.count <= 2 && /^[a-f0-9]{64}$/.test(a.checkpoint.head));
  if (operation === "enroll") {
    const [phase, registrationPath, approvalPath] = args;
    requireTrue(["initial", "replacement"].includes(phase) && a.suspended && a.support === null &&
      (phase === "initial" ? a.hub === null : a.hub !== null));
    const r = read(registrationPath);
    const key = r.keys[phase], other = r.keys[phase === "initial" ? "replacement" : "initial"];
    requireTrue(/^synthetic-[0-9a-f-]{36}$/.test(r.hubId) &&
      uuid.test(key.keyId) && uuid.test(other.keyId) && key.keyId !== other.keyId &&
      key.publicKey !== other.publicKey && key.fingerprint === sha(key.publicKey) &&
      /^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]+-----END PUBLIC KEY-----\n$/.test(key.publicKey) &&
      createPublicKey(key.publicKey).asymmetricKeyType === "ed25519");
    if (phase === "replacement") requireTrue(a.hub.id === r.hubId && a.hub.keyId === other.keyId &&
      a.hub.publicKey === other.publicKey);
    const p = read(approvalPath);
    requireTrue(p.deploymentId === a.deploymentId && p.workspace === a.workspace &&
      p.hubId === r.hubId && p.keyId === key.keyId && uuid.test(p.id) &&
      p.kind === "installation-observation" && p.outcome === "reported" &&
      /^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(p.observedAt) &&
      Date.now() - Date.parse(p.observedAt) <= 240_000 && Date.parse(p.observedAt) - Date.now() <= 25_000 &&
      p.digest === sha(preimage(a, p)));
    a.hub = { id: r.hubId, keyId: key.keyId, publicKey: key.publicKey,
      expiresAt: new Date(Date.now() + 12 * 60_000).toISOString(), approvedDigests: [p.digest] };
  } else if (operation === "checkpoint") {
    const [approvalPath, rowsPath] = args;
    const p = read(approvalPath), rows = read(rowsPath);
    requireTrue(a.suspended && rows.length === a.checkpoint.count + 1 && a.hub.approvedDigests.includes(p.digest));
    const prefix = rows.slice(0, a.checkpoint.count).reduce(nextHead, genesis);
    const row = rows.at(-1);
    requireTrue(prefix === a.checkpoint.head && p.digest === sha(preimage(a, p)) &&
      ["id", "hubId", "kind", "outcome", "observedAt", "digest"].every(field => row[field] === p[field]) &&
      Number.isFinite(Date.parse(row.receivedAt)));
    a.checkpoint = { count: rows.length, head: nextHead(prefix, row) };
  } else if (operation === "check-restore") {
    const rows = read(args[0]);
    requireTrue(a.suspended && rows.length === a.checkpoint.count && a.checkpoint.count > 0 &&
      rows.reduce(nextHead, genesis) === a.checkpoint.head);
  } else {
    requireTrue(false);
  }
  process.stdout.write(JSON.stringify(a) + "\n");
} catch {
  console.error("STOP: rehearsal authority input, approval, or checkpoint did not verify");
  process.exitCode = 1;
}
