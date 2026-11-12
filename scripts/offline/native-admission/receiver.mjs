/** Separate retained-verdict process, not an HTTP status or sender flag. */
import fs from "node:fs";
import path from "node:path";
import { createPrivateKey, createPublicKey } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { PROFILE, authenticate, canonical, exact, hash, privateDirectory, readPrivate, seal, sha } from "./common.mjs";
import { validateJob, validateNative, verifyPermit } from "./pcm.mjs";

export class NativeVeriGateReceiver {
  constructor({ root, authorityRoot, nativeRoot, authorityPublicKey, sourcePublicKey, receiverKey,
    receiverPublicKey, workspace, node, binaryDigest, policyDigest, readOnly = false }) {
    for (const d of [root, authorityRoot, nativeRoot]) privateDirectory(d);
    const pins = [authorityPublicKey, sourcePublicKey, receiverPublicKey]
      .map(k => hash(k.export({ type: "spki", format: "pem" })));
    if (new Set(pins).size !== 3) throw Error("three_distinct_pinned_authorities_required");
    if (receiverKey) authenticate(seal({ profile: PROFILE }, receiverKey), receiverPublicKey);
    Object.assign(this, { root, authorityRoot, nativeRoot, authorityPublicKey, sourcePublicKey,
      receiverKey, receiverPublicKey, workspace, node, binaryDigest, policyDigest });
    const file = path.join(root, "receiver.sqlite");
    if (fs.existsSync(file)) readPrivate(file);
    this.db = new DatabaseSync(file, { readOnly });
    if (!readOnly) {
      fs.chmodSync(file, 0o600);
      this.db.exec(`PRAGMA synchronous=FULL; PRAGMA journal_mode=DELETE; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS deliveries(id TEXT PRIMARY KEY, envelope TEXT NOT NULL, ack TEXT NOT NULL);`);
    }
  }
  close() { this.db.close(); }
  check(envelope) {
    const body = authenticate(envelope, this.sourcePublicKey);
    exact(body, ["profile", "job", "approval", "permitBase64", "result", "completedAt", "productionReady"]);
    const job = validateJob(body.job), approval = authenticate(body.approval, this.authorityPublicKey);
    exact(approval, ["profile", "jobDigest", "documentDigest", "reviewer", "reviewBasis", "reviewedAt", "expiresAt"]);
    if (body.profile !== PROFILE || body.productionReady !== false || job.workspace !== this.workspace ||
        job.node !== this.node || job.binaryDigest !== this.binaryDigest || job.policyDigest !== this.policyDigest ||
        approval.profile !== PROFILE || approval.jobDigest !== hash(job) ||
        approval.expiresAt !== job.expiresAt || approval.reviewBasis !== "SIGNED_PRINTED_CHECKLIST_LOCAL_REVIEW" ||
        !Number.isSafeInteger(approval.reviewedAt) || approval.reviewedAt < job.issuedAt ||
        approval.reviewedAt >= job.expiresAt || !Number.isSafeInteger(body.completedAt) ||
        body.completedAt < approval.reviewedAt * 1000 || body.completedAt >= job.expiresAt * 1000 ||
        body.completedAt > Date.now() || typeof body.permitBase64 !== "string")
      throw Error("receiver_scope_or_authority_invalid");
    const permit = Buffer.from(body.permitBase64, "base64");
    if (permit.toString("base64") !== body.permitBase64) throw Error("permit_encoding_invalid");
    verifyPermit(permit, job, hash(body.approval), this.authorityPublicKey);
    if (BigInt(body.completedAt) >= permit.readBigUInt64BE(124) * 1000n ||
        BigInt(body.completedAt) < permit.readBigUInt64BE(116) * 1000n)
      throw Error("native_grant_completion_time_invalid");
    validateNative(body.result, job, permit);
    const doc = path.join(this.authorityRoot, "signed-checklists", approval.documentDigest);
    if (!/^[a-f0-9]{64}$/.test(approval.documentDigest) ||
        sha(readPrivate(doc, 10_000_000)) !== approval.documentDigest)
      throw Error("retained_signed_checklist_missing");
    // A separately opened canonical historical reader, never caller-supplied expected values.
    const file = path.join(this.authorityRoot, "pcm.sqlite");
    readPrivate(file);
    const authority = new DatabaseSync(file, { readOnly: true });
    try {
      const expected = authority.prepare("SELECT job,approval,result,state FROM jobs WHERE id=?").get(job.id);
      if (!expected || expected.state !== "VERIFIED" ||
          expected.job !== canonical(job) || expected.approval !== canonical(body.approval) ||
          expected.result !== canonical(envelope)) throw Error("canonical_retained_result_unavailable");
    } finally { authority.close(); }
    const spent = readPrivate(path.join(this.nativeRoot, `${job.id}.spent`), 64).toString();
    if (spent !== sha(permit)) throw Error("native_spend_binding_invalid");
    return job.id;
  }
  accept(envelope) {
    const id = this.check(envelope);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const prior = this.db.prepare("SELECT envelope,ack FROM deliveries WHERE id=?").get(id);
      let ack;
      if (prior) {
        if (prior.envelope !== canonical(envelope)) throw Error("conflicting_delivery");
        ack = JSON.parse(prior.ack); authenticate(ack, this.receiverPublicKey);
      } else {
        ack = seal({ profile: PROFILE, jobId: id, evidenceDigest: hash(envelope),
          verdict: "NATIVE_POSIX_COMPONENT_VERIFIED", productionReady: false }, this.receiverKey);
        this.db.prepare("INSERT INTO deliveries VALUES(?,?,?)").run(id, canonical(envelope), canonical(ack));
      }
      this.db.exec("COMMIT");
      return ack;
    } catch (e) { this.db.exec("ROLLBACK"); throw e; }
  }
  readback(envelope) {
    const id = this.check(envelope);
    const row = this.db.prepare("SELECT envelope,ack FROM deliveries WHERE id=?").get(id);
    if (!row) return null;
    if (row.envelope !== canonical(envelope)) throw Error("retained_envelope_mismatch");
    const ack = JSON.parse(row.ack), b = authenticate(ack, this.receiverPublicKey);
    if (b.evidenceDigest !== hash(envelope) || b.jobId !== id || b.profile !== PROFILE ||
        b.verdict !== "NATIVE_POSIX_COMPONENT_VERIFIED" || b.productionReady !== false)
      throw Error("retained_ack_invalid");
    return { envelope: JSON.parse(row.envelope), ack };
  }
}

/** One bounded pipe request per process. Source never receives the receiver key.
 * This is process/store separation on one trusted OS account, not remote custody.
 */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let receiver;
  try {
    if (process.argv.length !== 4 || process.argv[2] !== "--config") throw Error("config_required");
    const c = JSON.parse(readPrivate(path.resolve(process.argv[3]), 16384).toString());
    exact(c, ["root", "authorityRoot", "nativeRoot", "authorityPublicPem", "sourcePublicPem",
      "receiverPublicPem", "receiverPrivateKeyFile", "workspace", "node", "binaryDigest", "policyDigest"]);
    receiver = new NativeVeriGateReceiver({ ...c,
      authorityPublicKey: createPublicKey(c.authorityPublicPem), sourcePublicKey: createPublicKey(c.sourcePublicPem),
      receiverPublicKey: createPublicKey(c.receiverPublicPem),
      receiverKey: createPrivateKey(readPrivate(c.receiverPrivateKeyFile, 16384)) });
    const timer = setTimeout(() => process.exit(2), 5000);
    let input = Buffer.alloc(0);
    process.stdin.on("data", b => {
      input = Buffer.concat([input, b]);
      if (input.length > 32768) process.exit(2);
    });
    process.stdin.on("end", () => {
      try {
        const request = JSON.parse(input.toString());
        exact(request, ["operation", "envelope"]);
        const result = request.operation === "accept" ? receiver.accept(request.envelope) :
          request.operation === "readback" ? receiver.readback(request.envelope) : (() => { throw Error("operation_denied"); })();
        process.stdout.write(JSON.stringify(result));
      } catch { process.stderr.write("receiver_evidence_denied\n"); process.exitCode = 1; }
      finally { clearTimeout(timer); receiver.close(); }
    });
  } catch { receiver?.close(); process.stderr.write("receiver_configuration_denied\n"); process.exitCode = 1; }
}
