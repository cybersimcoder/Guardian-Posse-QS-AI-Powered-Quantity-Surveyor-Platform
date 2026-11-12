/**
 * Default-off sandbox composition. Durable local revocation/consumption;
 * no shell, worker, proof, native RTOS, device or service launch path.
 * Trusted API process and private SQLite store are inside the trust boundary.
 */
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { encodeNC2 } from "@guardian-posse/nucleus-sdk/nc2";
import {
  approvalSchema, bytesHash, hash, identitySchema, inputSchema, jobSchema,
  type ApprovalReader, type RoundTripJob, type RuntimeIdentity, type VerifiedApproval,
} from "./pcmRoundTripContract.js";
import { verifyRoundTrip } from "./pcmRoundTripVerifier.js";

type State = "REQUESTED" | "APPROVED" | "REVOKED" | "SPENT" | "VERIFIED" | "UNKNOWN";
type Row = { id: string; job: string; input: string; state: State; approval: string | null; receipt: string | null };
type Event = { seq: number; job: string; payload: string; previous: string; digest: string };
export const ROUNDTRIP_BLOCKERS = [
  "NATIVE_RTOS_ADMISSION_NOT_CONNECTED", "DIRECT_NATIVE_EXECUTOR_DENIAL_NOT_TESTED",
  "QUALIFIED_RESOURCE_SUPERVISOR_UNAVAILABLE", "ISABELLE_NOT_EVALUATED",
  "GENERATED_CODEBOOK_CRTA_NOT_EVALUATED", "INDEPENDENT_RECEIPT_AUTHENTICATION_UNAVAILABLE",
] as const;

export class PcmRoundTripSandbox {
  #db: DatabaseSync;
  #readApproval: ApprovalReader;
  #readHistoricalApproval: ApprovalReader;
  #identity: () => RuntimeIdentity;
  constructor(directory: string, readApproval: ApprovalReader, identity: () => RuntimeIdentity,
    readHistoricalApproval: ApprovalReader = readApproval) {
    if (!path.isAbsolute(directory)) throw Error("absolute_private_directory_required");
    fs.mkdirSync(directory, { mode: 0o700, recursive: true });
    const stat = fs.lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o077)) throw Error("private_directory_required");
    const filename = path.join(fs.realpathSync(directory), "pcm-roundtrip.sqlite");
    if (fs.existsSync(filename) && fs.lstatSync(filename).isSymbolicLink()) throw Error("database_symlink");
    const { DatabaseSync: SQLite } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
    this.#db = new SQLite(filename);
    fs.chmodSync(filename, 0o600);
    this.#db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY, job TEXT NOT NULL, input TEXT NOT NULL, state TEXT NOT NULL,
        approval TEXT, receipt TEXT
      );
      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY, job TEXT NOT NULL, payload TEXT NOT NULL,
        previous TEXT NOT NULL, digest TEXT NOT NULL
      );`);
    this.#readApproval = readApproval; this.#readHistoricalApproval = readHistoricalApproval;
    this.#identity = identity;
  }
  close() { this.#db.close(); }
  #row(id: string) { return this.#db.prepare("SELECT * FROM jobs WHERE id=?").get(id) as Row | undefined; }
  #events() { return this.#db.prepare("SELECT * FROM events ORDER BY seq").all() as Event[]; }
  #intact() {
    let previous = "";
    const latest = new Map<string, string>();
    for (const event of this.#events()) {
      if (event.previous !== previous || event.digest !== hash({ previous, payload: event.payload })) return false;
      previous = event.digest;
      latest.set(event.job, event.payload);
    }
    const rows = this.#db.prepare("SELECT * FROM jobs").all() as Row[];
    return latest.size === rows.length && rows.every(row => latest.get(row.id) === JSON.stringify(row));
  }
  #transaction<T>(fn: () => T): T {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      if (!this.#intact()) throw Error("local_evidence_integrity_failure");
      const value = fn(); this.#db.exec("COMMIT"); return value;
    } catch (error) { this.#db.exec("ROLLBACK"); throw error; }
  }
  #record(id: string) {
    const previous = this.#events().at(-1)?.digest ?? "";
    const payload = JSON.stringify(this.#row(id));
    this.#db.prepare("INSERT INTO events(job,payload,previous,digest) VALUES(?,?,?,?)")
      .run(id, payload, previous, hash({ previous, payload }));
  }
  request(actor: string, base64: string, now = Date.now()) {
    const input = Buffer.from(inputSchema.parse(base64), "base64");
    const job = jobSchema.parse({
      schema: "gp.pcm.host-roundtrip.job.v1", id: randomUUID(), actor,
      target: "sandbox-in-process-nc2", operation: "nucleus.nc2.host-roundtrip",
      parameters: { profile: "nc2-lz77-v2-binary" },
      inputDigest: bytesHash(input), inputBytes: input.length,
      identity: identitySchema.parse(this.#identity()),
      policyVersion: "gp.pcm.host-roundtrip.policy.v1", requestedAt: now, expiresAt: now + 300_000,
      limits: { inputBytes: 4096, dispatches: 1 },
    });
    this.#transaction(() => {
      this.#db.prepare("INSERT INTO jobs VALUES(?,?,?,?,?,?)")
        .run(job.id, JSON.stringify(job), base64, "REQUESTED", null, null);
      this.#record(job.id);
    });
    return { job, digest: hash(job) };
  }
  #matches(job: RoundTripJob, value: unknown, now: number): VerifiedApproval {
    const approval = approvalSchema.parse(value);
    if (approval.jobDigest !== hash(job) || approval.decidedAt < job.requestedAt ||
        approval.decidedAt > now || approval.expiresAt <= now ||
        approval.expiresAt > job.expiresAt || approval.expiresAt <= approval.decidedAt ||
        job.expiresAt <= now || hash(job.identity) !== hash(identitySchema.parse(this.#identity())))
      throw Error("approval_or_runtime_binding_mismatch");
    return approval;
  }
  async authorize(id: string, reference: string) {
    const prior = this.#row(id);
    if (!prior) throw Error("not_found");
    const job = jobSchema.parse(JSON.parse(prior.job));
    const resolved = await this.#readApproval(id, reference, hash(job));
    return this.#transaction(() => {
      const current = this.#row(id);
      if (!current || current.job !== prior.job || current.state !== "REQUESTED") throw Error("approval_not_usable");
      const approval = this.#matches(job, resolved, Date.now());
      if (approval.reference !== reference) throw Error("approval_reference_mismatch");
      this.#db.prepare("UPDATE jobs SET state='APPROVED',approval=? WHERE id=?")
        .run(JSON.stringify(approval), id);
      this.#record(id);
      return this.inspect(id);
    });
  }
  revoke(id: string) {
    return this.#transaction(() => {
      const row = this.#row(id);
      if (!row) return "NOT_FOUND";
      if (!["REQUESTED", "APPROVED"].includes(row.state)) return "TOO_LATE";
      this.#db.prepare("UPDATE jobs SET state='REVOKED' WHERE id=?").run(id);
      this.#record(id); return "REVOKED";
    });
  }
  async run(id: string) {
    const prior = this.#row(id);
    if (!prior || prior.state !== "APPROVED" || !prior.approval) throw Error("authority_denied");
    const job = jobSchema.parse(JSON.parse(prior.job));
    const approval = approvalSchema.parse(JSON.parse(prior.approval));
    // Refresh canonical authority before local atomic consumption. Failure is closed.
    const refreshed = await this.#readApproval(id, approval.reference, hash(job));
    const admission = this.#transaction(() => {
      const current = this.#row(id);
      if (!current || current.state !== "APPROVED" || current.job !== prior.job ||
          current.approval !== prior.approval) throw Error("authority_denied");
      this.#matches(job, refreshed, Date.now());
      if (hash(refreshed) !== hash(approval)) throw Error("approval_changed");
      const input = Buffer.from(inputSchema.parse(current.input), "base64");
      if (bytesHash(input) !== job.inputDigest || input.length !== job.inputBytes) throw Error("input_changed");
      this.#db.prepare("UPDATE jobs SET state='SPENT' WHERE id=?").run(id);
      this.#record(id);
      return { digest: this.#events().at(-1)!.digest, input };
    });
    // Irreversible spend is committed BEFORE the only fixed, private component entry.
    // A failed/uncertain result is never retried under the same authority.
    try {
      return this.#complete(job, approval, admission);
    } catch {
      this.#transaction(() => {
        this.#db.prepare("UPDATE jobs SET state='UNKNOWN' WHERE id=?").run(id); this.#record(id);
      });
      throw Error("outcome_unknown_no_retry");
    }
  }
  #complete(job: RoundTripJob, approval: VerifiedApproval, admission: { digest: string; input: Buffer }) {
    const encoded = encodeNC2(admission.input);
    const value = {
      schema: "gp.pcm.host-roundtrip.receipt.v1",
      jobId: job.id, jobDigest: hash(job), approvalDigest: hash(approval),
      admissionDigest: admission.digest, encodedBase64: encoded.bytes.toString("base64"),
      encodedDigest: bytesHash(encoded.bytes), encodedBytes: encoded.bytes.length,
      restoredDigest: job.inputDigest, strategy: encoded.strategy,
      classification: "HOST_COMPONENT_LOCAL_INTEGRITY_ONLY",
      nativeRtosDispatch: false, kernelChecked: false, generatedCodebookCrta: false, productionReady: false,
    };
    const verification = verifyRoundTrip(job, approval, admission.digest, value);
    this.#transaction(() => {
      if (this.#row(job.id)?.state !== "SPENT") throw Error("spent_state_required");
      this.#db.prepare("UPDATE jobs SET state='VERIFIED',receipt=? WHERE id=?")
        .run(JSON.stringify(value), job.id);
      this.#record(job.id);
    });
    return { receipt: value, verification, blockers: ROUNDTRIP_BLOCKERS };
  }
  inspect(id: string) {
    const row = this.#row(id); if (!row) return null;
    const intact = this.#intact();
    const events = this.#events().filter(event => event.job === id);
    return {
      job: JSON.parse(row.job) as RoundTripJob, digest: hash(JSON.parse(row.job)),
      state: intact ? (row.state === "SPENT" ? "UNKNOWN" : row.state) : "UNKNOWN",
      receipt: intact && row.receipt ? JSON.parse(row.receipt) : null,
      timeline: events.map(event => ({
        sequence: event.seq, state: (JSON.parse(event.payload) as Row).state, evidenceReference: event.digest,
      })),
      localIntegrity: intact, independentReceiptAuthentication: false,
      nativeRtosDispatch: false, productionReady: false, blockers: ROUNDTRIP_BLOCKERS,
    };
  }
  /** Digest-only publication material; never exposes selected/encoded input. */
  async verifiedEvidence(id: string) {
    const evidence = this.#transaction(() => {
      const row = this.#row(id);
      if (!row || row.state !== "VERIFIED" || !row.approval || !row.receipt)
        throw Error("verified_result_required");
      const job = jobSchema.parse(JSON.parse(row.job));
      const approval = approvalSchema.parse(JSON.parse(row.approval));
      const admission = this.#events().find(event =>
        event.job === id && (JSON.parse(event.payload) as Row).state === "SPENT");
      if (!admission) throw Error("admission_evidence_required");
      const verification = verifyRoundTrip(job, approval, admission.digest, JSON.parse(row.receipt));
      return {
        job, jobDigest: hash(job), receiptDigest: verification.receiptDigest,
        admissionDigest: admission.digest, approvalDigest: hash(approval),
        approvalReference: approval.reference, approver: approval.approver,
        classification: "HOST_COMPONENT_LOCAL_INTEGRITY_ONLY" as const,
        productionReady: false,
      };
    });
    // Historical approval/chain authentication, not a fresh execution grant.
    // Expiry may have elapsed after a successful run; publication never dispatches.
    const approval = await this.#readHistoricalApproval(id, evidence.approvalReference, evidence.jobDigest);
    if (!approval || hash(approval) !== evidence.approvalDigest)
      throw Error("canonical_approval_evidence_unavailable");
    return evidence;
  }
  /** Explicit bounded artifact handoff. Contains reconstructible input: private/local only.
   * Historical authority is rechecked; this never grants authority or calls run().
   */
  async verifiedTransferEvidence(id: string) {
    const evidence = await this.verifiedEvidence(id);
    return this.#transaction(() => {
      const row = this.#row(id);
      if (!row || row.state !== "VERIFIED" || !row.approval || !row.receipt)
        throw Error("verified_result_required");
      const approval = approvalSchema.parse(JSON.parse(row.approval));
      const receipt = JSON.parse(row.receipt);
      if (hash(approval) !== evidence.approvalDigest || hash(receipt) !== evidence.receiptDigest)
        throw Error("transfer_evidence_changed");
      return { job: evidence.job, approval, admissionDigest: evidence.admissionDigest, receipt };
    });
  }
}
