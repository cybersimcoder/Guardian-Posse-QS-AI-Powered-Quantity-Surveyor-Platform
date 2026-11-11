/**
 * Separate native PCM profile. Printed, signed checklist is human authority;
 * local operator attestation binds the retained scan to an exact job. Service
 * signatures enforce that record, not handwriting recognition or user login.
 * Trusted local account/private stores are inside this candidate's boundary.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes, sign, verify } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { runNativeWorker } from "../gp-rtos-bridge-process.mjs";
import { PROFILE, authenticate, canonical, decodeNative, digest, exact, hash,
  jobId, privateDirectory, readPrivate, seal, sha } from "./common.mjs";

export function validateJob(job) {
  exact(job, ["profile", "id", "workspace", "node", "operation", "inputDigest", "inputBytes",
    "observationDigest", "requestDigest", "binaryDigest", "policyDigest", "issuedAt", "expiresAt"]);
  jobId(job.id);
  for (const k of ["inputDigest", "observationDigest", "requestDigest", "binaryDigest", "policyDigest"]) digest(job[k]);
  if (job.profile !== PROFILE || job.operation !== "nucleus.nc2.admitted-roundtrip" ||
      !/^[A-Za-z0-9_.:-]{1,100}$/.test(job.workspace) || !/^[A-Za-z0-9_.:-]{1,100}$/.test(job.node) ||
      !Number.isInteger(job.inputBytes) || job.inputBytes < 1 || job.inputBytes > 4096 ||
      !Number.isSafeInteger(job.issuedAt) || !Number.isSafeInteger(job.expiresAt) ||
      job.issuedAt < 0 || job.expiresAt <= job.issuedAt || job.expiresAt - job.issuedAt > 86400)
    throw Error("job_contract_invalid");
  return job;
}
/** Existing agents supply their signed records; never synthesize a live identity. */
export function requestJob({ observation, boundedRequest, observationKey, requestKey, target }) {
  const obs = authenticate(observation, observationKey);
  const req = authenticate(boundedRequest, requestKey);
  exact(obs, ["schema", "node", "workspace", "observedAt", "inputBase64"]);
  exact(req, ["schema", "node", "workspace", "requestedAt", "observationDigest", "operation", "maxInputBytes"]);
  const now = Math.floor(Date.now() / 1000);
  const input = Buffer.from(obs.inputBase64, "base64");
  if (obs.schema !== "gp.lsoa.native-observation.v1" || req.schema !== "gp.spiderclaw.bounded-nc2-request.v1" ||
      obs.node !== target.node || obs.workspace !== target.workspace || req.node !== obs.node ||
      req.workspace !== obs.workspace || req.observationDigest !== hash(observation) ||
      req.operation !== "nucleus.nc2.admitted-roundtrip" || req.maxInputBytes !== 4096 ||
      !Number.isSafeInteger(obs.observedAt) || !Number.isSafeInteger(req.requestedAt) ||
      obs.observedAt > req.requestedAt || now - obs.observedAt > 300 || req.requestedAt > now ||
      obs.inputBase64 !== input.toString("base64")) throw Error("agent_request_binding_invalid");
  const job = validateJob({ profile: PROFILE, id: randomBytes(16).toString("hex"),
    workspace: target.workspace, node: target.node, operation: req.operation,
    inputDigest: sha(input), inputBytes: input.length, observationDigest: hash(observation),
    requestDigest: hash(boundedRequest), binaryDigest: target.binaryDigest, policyDigest: target.policyDigest,
    issuedAt: now, expiresAt: now + 3600 });
  return { job, input };
}
export function permitFor(job, approvalDigest, key) {
  validateJob(job); digest(approvalDigest);
  const b = Buffer.alloc(136);
  b.write("GPA1"); Buffer.from(job.id, "hex").copy(b, 4);
  Buffer.from(job.inputDigest, "hex").copy(b, 20);
  Buffer.from(approvalDigest, "hex").copy(b, 52);
  Buffer.from(job.policyDigest, "hex").copy(b, 84);
  const now = Math.floor(Date.now() / 1000);
  b.writeBigUInt64BE(BigInt(Math.max(job.issuedAt, now)), 116);
  b.writeBigUInt64BE(BigInt(Math.min(job.expiresAt, now + 300)), 124);
  b.writeUInt32BE(job.inputBytes, 132);
  return Buffer.concat([b, sign(null, b, key)]);
}
export function verifyPermit(permit, job, approvalDigest, key) {
  if (!Buffer.isBuffer(permit) || permit.length !== 200 ||
      !verify(null, permit.subarray(0, 136), key, permit.subarray(136))) throw Error("permit_signature_invalid");
  const b = permit.subarray(0, 136);
  if (b.toString("ascii", 0, 4) !== "GPA1" || b.subarray(4, 20).toString("hex") !== job.id ||
      b.subarray(20, 52).toString("hex") !== job.inputDigest ||
      b.subarray(52, 84).toString("hex") !== approvalDigest ||
      b.subarray(84, 116).toString("hex") !== job.policyDigest ||
      b.readBigUInt64BE(116) < BigInt(job.issuedAt) || b.readBigUInt64BE(124) > BigInt(job.expiresAt) ||
      b.readBigUInt64BE(124) <= b.readBigUInt64BE(116) ||
      b.readBigUInt64BE(124) - b.readBigUInt64BE(116) > 300n ||
      b.readUInt32BE(132) !== job.inputBytes) throw Error("permit_binding_invalid");
}
export function validateNative(result, job, permit) {
  exact(result, ["schema", "permitSha256", "encodedHex", "nativeAdmissionVerified", "inputSha256",
    "encodedSha256", "decodedSha256", "inputBytes", "encodedBytes", "roundtripValid", "readiness", "targetRtosReady"]);
  const decoded = decodeNative(result.encodedHex, job.inputBytes);
  if (result.schema !== "gp.rtos.admitted-nc2.result.v1" || result.permitSha256 !== sha(permit) ||
      result.nativeAdmissionVerified !== true || result.roundtripValid !== true ||
      result.inputBytes !== job.inputBytes || result.inputSha256 !== job.inputDigest ||
      result.decodedSha256 !== job.inputDigest || sha(decoded) !== job.inputDigest ||
      result.encodedBytes !== result.encodedHex.length / 2 ||
      sha(Buffer.from(result.encodedHex, "hex")) !== result.encodedSha256 ||
      result.readiness !== "NOT_READY" || result.targetRtosReady !== false) throw Error("native_result_invalid");
}
export class NativePcm {
  constructor({ root, nativeRoot, binary, binaryDigest, policyDigest, authorityKey, authorityPublicKey,
    sourceKey, sourcePublicKey, reviewerId, workspace, node }) {
    privateDirectory(root); privateDirectory(nativeRoot);
    digest(binaryDigest); digest(policyDigest);
    if (!reviewerId || reviewerId.length > 160 || hash(authorityPublicKey.export({ type: "spki", format: "pem" })) ===
        hash(sourcePublicKey.export({ type: "spki", format: "pem" }))) throw Error("distinct_authorities_required");
    Object.assign(this, { root, nativeRoot, binary, binaryDigest, policyDigest, authorityKey,
      authorityPublicKey, sourceKey, sourcePublicKey, reviewerId, workspace, node });
    if (authorityKey) authenticate(seal({ profile: PROFILE }, authorityKey), authorityPublicKey);
    if (sourceKey) authenticate(seal({ profile: PROFILE }, sourceKey), sourcePublicKey);
    this.file = path.join(root, "pcm.sqlite");
    if (fs.existsSync(this.file)) readPrivate(this.file);
    this.db = new DatabaseSync(this.file); fs.chmodSync(this.file, 0o600);
    this.db.exec(`PRAGMA synchronous=FULL; PRAGMA journal_mode=DELETE; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, job TEXT NOT NULL, approval TEXT,
        state TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, result TEXT, ack TEXT, pid INTEGER, supervisor INTEGER);
      CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, job TEXT NOT NULL, state TEXT NOT NULL);`);
  }
  reconcile(id) {
    const row = this.row(id);
    if (!row || row.state !== "SPENT") throw Error("interrupted_spend_required");
    for (const pid of [row.pid, row.supervisor].filter(Boolean)) {
      try { process.kill(pid, 0); throw Error("live_or_reused_pid_reconciliation_blocked"); }
      catch (e) { if (e.code !== "ESRCH") throw e; }
    }
    this.transaction(() => {
      if (this.row(id).state !== "SPENT") throw Error("execution_state_changed");
      this.db.prepare("UPDATE jobs SET state='UNKNOWN' WHERE id=?").run(id);
      this.record(id, "INTERRUPTED_UNKNOWN_NO_RETRY");
    });
  }
  close() { this.db.close(); }
  row(id) { return this.db.prepare("SELECT * FROM jobs WHERE id=?").get(jobId(id)); }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try { const out = fn(); this.db.exec("COMMIT"); return out; }
    catch (e) { this.db.exec("ROLLBACK"); throw e; }
  }
  record(id, state) {
    this.db.prepare("INSERT INTO events(job,state) VALUES(?,?)").run(id, state);
  }
  request(job) {
    validateJob(job);
    if (job.workspace !== this.workspace || job.node !== this.node ||
        job.binaryDigest !== this.binaryDigest || job.policyDigest !== this.policyDigest) throw Error("runtime_scope_mismatch");
    this.db.prepare("INSERT INTO jobs(id,job,state) VALUES(?,?,'REQUESTED')").run(job.id, canonical(job));
    return hash(job);
  }
  /** Called only after a trusted local operator visually reviews the signed scan.
   * No web endpoint, email claim or model may call this as human approval.
   */
  registerChecklist(id, signedDocument, signatureReview) {
    if (!this.authorityKey) throw Error("authority_signer_required");
    if (signatureReview !== "I inspected the printed checklist signature and exact job scope")
      throw Error("human_signature_review_required");
    const row = this.row(id);
    if (!row || row.state !== "REQUESTED" || row.revoked) throw Error("job_not_approvable");
    const job = validateJob(JSON.parse(row.job)), bytes = readPrivate(signedDocument, 10_000_000);
    if (bytes.length < 8 || !(bytes.subarray(0, 5).toString() === "%PDF-" ||
        bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ||
        bytes.subarray(0, 3).toString("hex") === "ffd8ff")) throw Error("signed_scan_pdf_png_jpeg_required");
    const now = Math.floor(Date.now() / 1000);
    if (job.issuedAt > now || job.expiresAt <= now) throw Error("approval_expired");
    const documentDigest = sha(bytes), folder = path.join(this.root, "signed-checklists");
    if (!fs.existsSync(folder)) fs.mkdirSync(folder, { mode: 0o700 });
    privateDirectory(folder);
    const file = path.join(folder, documentDigest);
    if (!fs.existsSync(file)) {
      const fd = fs.openSync(file, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY |
        fs.constants.O_NOFOLLOW, 0o600);
      try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      const dir = fs.openSync(folder, "r"); try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    }
    if (sha(readPrivate(file, 10_000_000)) !== documentDigest) throw Error("retained_checklist_changed");
    const approval = seal({ profile: PROFILE, jobDigest: hash(job), documentDigest,
      reviewer: this.reviewerId, reviewBasis: "SIGNED_PRINTED_CHECKLIST_LOCAL_REVIEW",
      reviewedAt: now, expiresAt: job.expiresAt }, this.authorityKey);
    this.transaction(() => {
      if (this.row(id).state !== "REQUESTED" || this.row(id).revoked) throw Error("authority_changed");
      this.db.prepare("UPDATE jobs SET approval=?,state='APPROVED' WHERE id=?").run(canonical(approval), id);
      this.record(id, "APPROVED");
    });
    return approval;
  }
  revoke(id) {
    jobId(id);
    // Native gate checks this durable marker independently, including after PCM restart.
    const f = path.join(this.nativeRoot, `${id}.revoked`);
    if (!fs.existsSync(f)) {
      const fd = fs.openSync(f, "wx", 0o600); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      const dir = fs.openSync(this.nativeRoot, "r"); try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
    }
    this.transaction(() => {
      if (!this.row(id)) throw Error("unknown_job");
      this.db.prepare("UPDATE jobs SET revoked=1 WHERE id=?").run(id); this.record(id, "REVOKED");
    });
  }
  async execute(id, input, { signal } = {}) {
    if (!this.authorityKey || !this.sourceKey) throw Error("dispatch_signers_required");
    const row = this.row(id);
    if (!row || row.state !== "APPROVED" || row.revoked || signal?.aborted) throw Error("authority_denied");
    const job = validateJob(JSON.parse(row.job)), approval = JSON.parse(row.approval);
    const body = authenticate(approval, this.authorityPublicKey);
    exact(body, ["profile", "jobDigest", "documentDigest", "reviewer", "reviewBasis", "reviewedAt", "expiresAt"]);
    const document = path.join(this.root, "signed-checklists", digest(body.documentDigest));
    if (body.profile !== PROFILE || body.reviewBasis !== "SIGNED_PRINTED_CHECKLIST_LOCAL_REVIEW" ||
        body.jobDigest !== hash(job) || body.reviewer !== this.reviewerId ||
        !Number.isSafeInteger(body.reviewedAt) || body.reviewedAt < job.issuedAt ||
        body.reviewedAt >= job.expiresAt ||
        body.expiresAt !== job.expiresAt || sha(readPrivate(document, 10_000_000)) !== body.documentDigest ||
        sha(input) !== job.inputDigest || input.length !== job.inputBytes ||
        job.expiresAt * 1000 <= Date.now() || sha(fs.readFileSync(this.binary)) !== job.binaryDigest)
      throw Error("approval_or_runtime_binding_invalid");
    const permit = permitFor(job, hash(approval), this.authorityKey);
    verifyPermit(permit, job, hash(approval), this.authorityPublicKey);
    this.transaction(() => {
      const current = this.row(id);
      if (current.state !== "APPROVED" || current.revoked || current.approval !== row.approval)
        throw Error("authority_denied");
      this.db.prepare("UPDATE jobs SET state='SPENT',supervisor=? WHERE id=?").run(process.pid, id);
      this.record(id, "SPENT");
    });
    try {
      const stdout = await runNativeWorker(this.binary, input, {
        admissionPermit: permit, deadline: Math.min(Date.now() + 5000, job.expiresAt * 1000),
        cancelled: () => signal?.aborted || this.row(id).revoked ||
          sha(fs.readFileSync(this.binary)) !== job.binaryDigest,
        onSpawn: pid => { this.db.prepare("UPDATE jobs SET pid=? WHERE id=?").run(pid, id); },
      });
      const result = JSON.parse(stdout); validateNative(result, job, permit);
      if (signal?.aborted || this.row(id).revoked || Date.now() >= job.expiresAt * 1000)
        throw Error("authority_revoked_or_expired");
      const sealed = seal({ profile: PROFILE, job, approval, permitBase64: permit.toString("base64"),
        result, completedAt: Date.now(), productionReady: false }, this.sourceKey);
      this.transaction(() => {
        if (this.row(id).state !== "SPENT") throw Error("execution_state_changed");
        this.db.prepare("UPDATE jobs SET state='VERIFIED',result=? WHERE id=?").run(canonical(sealed), id);
        this.record(id, "VERIFIED");
      });
      return sealed;
    } catch {
      this.db.prepare("UPDATE jobs SET state='UNKNOWN' WHERE id=? AND state='SPENT'").run(id);
      this.record(id, "UNKNOWN");
      throw Error("outcome_unknown_no_execution_retry");
    }
  }
  /** Verify/retry delivery only. This method has no native executor dependency. */
  async deliver(id, transport, readback, receiverKey) {
    const pins = [receiverKey, this.authorityPublicKey, this.sourcePublicKey]
      .map(k => hash(k.export({ type: "spki", format: "pem" })));
    if (new Set(pins).size !== 3) throw Error("three_distinct_pinned_authorities_required");
    const row = this.row(id);
    if (!row || row.state !== "VERIFIED" || !row.result) throw Error("verified_result_required");
    const envelope = JSON.parse(row.result), now = this.row(id).result;
    authenticate(envelope, this.sourcePublicKey);
    const bounded = operation => new Promise((resolve, reject) => {
      const controller = new AbortController();
      const timer = setTimeout(() => { controller.abort(); reject(Error("receiver_deadline")); }, 5000);
      Promise.resolve().then(() => operation(controller.signal)).then(resolve, reject).finally(() => clearTimeout(timer));
    });
    try {
      const ack = row.ack ? JSON.parse(row.ack) : await bounded(s => transport(envelope, s));
      const body = authenticate(ack, receiverKey);
      exact(body, ["profile", "jobId", "evidenceDigest", "verdict", "productionReady"]);
      if (body.profile !== PROFILE || body.jobId !== id || body.evidenceDigest !== hash(envelope) ||
          body.verdict !== "NATIVE_POSIX_COMPONENT_VERIFIED" || body.productionReady !== false)
        throw Error("ack_binding_invalid");
      const retained = await bounded(s => readback(envelope, s));
      if (!retained || hash(retained.envelope) !== hash(envelope) || hash(retained.ack) !== hash(ack))
        throw Error("retained_readback_missing");
      this.transaction(() => {
        const current = this.row(id);
        if (current.result !== now || (current.ack && current.ack !== canonical(ack))) throw Error("outbox_changed");
        if (current.ack !== canonical(ack))
          this.db.prepare("UPDATE jobs SET ack=? WHERE id=?").run(canonical(ack), id);
      });
      return { status: "NATIVE_POSIX_COMPONENT_ROUNDTRIP_COMPLETE", productionReady: false };
    } catch {
      return { status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING", executionRetryAllowed: false, productionReady: false };
    }
  }
}
