/**
 * Opt-in local Apple Silicon MLX LoRA worker. A queued row is not evidence that
 * training occurred. All production adapters below are fail-closed defaults;
 * dependency injection exists only to make the complete coordinator testable.
 */
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, lstat, realpath, rm, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import type { Readable } from "node:stream";
import { pool } from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { materializeVerifiedCorpus, verifiedApprovedCorpusBytes } from "../lib/cbsCorpusVerifier.js";
import { sha256 } from "../lib/cbsCorpusCustody.js";
import { canonical, domainHash, emitGovernedTrainingEvent } from "./governedTrainingBridge.js";
import { recordTrainingCertificationInTransaction, TCR_LOCK_KEY, type TrainingCertificationInput } from "./trainingConfigReceipt.js";
import { verifyTargetReceiptSignature } from "./governedTrainingTargetReceipt.js";
import { GOVERNED_RUN_ROOT, SANDBOX_PROFILE_TEMPLATE, measureTrustedExecutable, readContainedAdapter } from "./governedTrainingRuntimeGuards.js";

const MAX_LOG_BYTES = 32_000, MAX_ADAPTER_BYTES = 512 * 1024 * 1024, TIMEOUT_MS = 60 * 60_000;
const CAPABILITY_PROBE_TIMEOUT_MS = 15_000;
const FIXED_MLX = "/usr/local/bin/mlx-lora-train", SANDBOX_EXEC = "/usr/bin/sandbox-exec";
const SANDBOX_POLICY = SANDBOX_PROFILE_TEMPLATE;
const SANDBOX_POLICY_HASH = createHash("sha256").update(SANDBOX_POLICY).digest("hex");
type Failure = "approval" | "integrity" | "target" | "timeout" | "cancelled" | "output" | "execution";
type QueryResult = { rows: any[] };
type Query = (text: string, values?: any[]) => Promise<QueryResult>;
type Timer = ReturnType<typeof setTimeout>;
export type WorkerChild = {
  pid?: number;
  stdout: Readable | null;
  stderr: Readable | null;
  once(event: "error", listener: (error: Error) => void): unknown;
  once(event: "exit", listener: (code: number | null) => void): unknown;
  kill(signal?: NodeJS.Signals): boolean;
};
export type WorkerDependencies = {
  db: { query: Query; transaction<T>(work: (query: Query) => Promise<T>): Promise<T> };
  process: {
    pid: number;
    spawn(file: string, args: string[], options: Record<string, unknown>): WorkerChild;
    killGroup(child: WorkerChild, signal: NodeJS.Signals): void;
  };
  clock: {
    now(): number;
    setTimeout(fn: () => void, ms: number): Timer;
    clearTimeout(timer: Timer): void;
    setInterval(fn: () => void, ms: number): Timer;
    clearInterval(timer: Timer): void;
  };
  fs: {
    mkdir(path: string, options: Parameters<typeof mkdir>[1]): ReturnType<typeof mkdir>;
    lstat: typeof lstat;
    mkdtemp: typeof mkdtemp;
    realpath: typeof realpath;
    readFile: typeof readFile;
    writeFile: typeof writeFile;
    rm: typeof rm;
  };
  custody: {
    measureExecutable(path: string, expectedHash: string): Promise<string>;
    readAdapter(runDir: string, outputDir: string, adapter: string, maxBytes: number): Promise<Buffer>;
  };
  objectStore: {
    save(jobId: string, bytes: Buffer): Promise<{ objectPath: string; objectGeneration: string }>;
    read(path: string, generation: string): Promise<Buffer>;
  };
  corpus: {
    verifiedBytes(row: any): Promise<Buffer>;
    materialize(row: any, directory: string): Promise<string>;
  };
  tcr: {
    issueInTransaction(query: Query, input: TrainingCertificationInput): ReturnType<typeof recordTrainingCertificationInTransaction>;
  };
  events: { emit(input: Parameters<typeof emitGovernedTrainingEvent>[0]): ReturnType<typeof emitGovernedTrainingEvent> };
  uuid(): string;
};
export type WorkerPlatform = { env?: NodeJS.ProcessEnv; platform?: NodeJS.Platform; arch?: string; capabilityProbe?: () => Promise<boolean> };

async function readStoredObject(path: string, generation: string): Promise<Buffer> {
  const stored = await new ObjectStorageService().getObjectEntityFile(path, generation);
  const chunks: Buffer[] = [];
  await new Promise<void>((ok, bad) => {
    const stream = stored.createReadStream();
    stream.on("data", (value: Buffer | Uint8Array | string) => chunks.push(Buffer.from(value)));
    stream.on("end", ok);
    stream.on("error", bad);
  });
  return Buffer.concat(chunks);
}

/** The only adapters used when callers do not explicitly inject dependencies. */
export const productionWorkerDependencies: WorkerDependencies = {
  db: {
    query: (text, values) => pool.query(text, values),
    transaction: async work => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work((text, values) => client.query(text, values));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally { client.release(); }
    },
  },
  process: {
    pid: process.pid,
    spawn: (file, args, options) => spawn(file, args, options) as WorkerChild,
    killGroup: (child, signal) => {
      try { if (child.pid) process.kill(-child.pid, signal); else child.kill(signal); }
      catch { child.kill(signal); }
    },
  },
  clock: {
    now: Date.now,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout,
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval,
  },
  fs: { mkdir, lstat, mkdtemp, realpath, readFile, writeFile, rm },
  custody: { measureExecutable: measureTrustedExecutable, readAdapter: readContainedAdapter },
  objectStore: {
    save: (jobId, bytes) => new ObjectStorageService().storeTrainingAdapterObject(jobId, bytes),
    read: readStoredObject,
  },
  corpus: { verifiedBytes: verifiedApprovedCorpusBytes, materialize: materializeVerifiedCorpus },
  tcr: { issueInTransaction: (query, input) => recordTrainingCertificationInTransaction({ query }, input) },
  events: { emit: emitGovernedTrainingEvent },
  uuid: randomUUID,
};

/** Pure gate so lifecycle tests can inject host facts without mutating Node globals. */
export async function workerEligible(input: WorkerPlatform = {}): Promise<boolean> {
  const env = input.env ?? process.env;
  if (env.GOVERNED_TRAINING_WORKER !== "1" || !(env.GOVERNED_TRAINING_TARGET_ID ?? "").trim()) return false;
  if ((input.platform ?? process.platform) !== "darwin" || (input.arch ?? process.arch) !== "arm64") return false;
  return (input.capabilityProbe ?? mlxProbe)();
}

function hash(value: Buffer | string) { return createHash("sha256").update(value).digest("hex"); }
function terminateThenKill(child: WorkerChild, deps: WorkerDependencies) {
  deps.process.killGroup(child, "SIGTERM");
  const timer = deps.clock.setTimeout(() => deps.process.killGroup(child, "SIGKILL"), 5000);
  (timer as any).unref?.();
  return timer;
}
async function fail(jobId: string, leaseToken: string, failure: Failure, deps: WorkerDependencies) {
  await deps.db.query(`UPDATE governed_training_jobs SET state=CASE WHEN cancel_requested THEN 'cancelled' ELSE 'failed' END,
    failure_class=CASE WHEN cancel_requested THEN 'cancelled' ELSE $3 END, finished_at=now(),lease_token=NULL,lease_owner=NULL,lease_expires_at=NULL
    WHERE job_id=$1 AND state='running' AND lease_token=$2`, [jobId, leaseToken, failure]);
}
async function claimed(targetId: string, deps: WorkerDependencies) {
  return deps.db.transaction(async query => {
    await query(`UPDATE governed_training_jobs SET state='queued',started_at=NULL,lease_token=NULL,lease_owner=NULL,lease_expires_at=NULL
      WHERE target_id=$1 AND state='running' AND lease_expires_at < now()`, [targetId]);
    const row = await query(`SELECT * FROM governed_training_jobs WHERE target_id=$1 AND state='queued'
      AND cancel_requested=FALSE ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1`, [targetId]);
    if (!row.rows[0]) return null;
    const leaseToken = deps.uuid(), workerId = `${targetId}:${deps.process.pid}`;
    const updated = await query(`UPDATE governed_training_jobs SET state='running',started_at=now(),lease_token=$2,lease_owner=$3,lease_expires_at=now()+interval '30 seconds'
      WHERE job_id=$1 AND state='queued' RETURNING job_id`, [row.rows[0].job_id, leaseToken, workerId]);
    if (!updated.rows[0]) return null;
    return { ...row.rows[0], lease_token: leaseToken, lease_owner: workerId };
  });
}
async function renewLease(job: any, deps: WorkerDependencies): Promise<void> {
  const result = await deps.db.query(`UPDATE governed_training_jobs SET lease_expires_at=now()+interval '30 seconds'
    WHERE job_id=$1 AND state='running' AND lease_token=$2 AND lease_owner=$3 AND lease_expires_at>now() RETURNING job_id`,
  [job.job_id, job.lease_token, job.lease_owner]);
  if (!result.rows[0]) throw Object.assign(new Error("lease_lost"), { failure: "execution" });
}
function corpusJsonl(bytes: Buffer, contentType: string): Buffer {
  const raw = bytes.toString("utf8");
  if (!Buffer.from(raw).equals(bytes)) throw new Error("corpus_not_utf8");
  let records: unknown[];
  if (contentType === "application/x-ndjson" || contentType === "application/jsonl") records = raw.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  else if (contentType === "application/json") { const value = JSON.parse(raw); records = Array.isArray(value) ? value : [value]; }
  else records = raw.split(/\r?\n/).filter(Boolean).map(text => ({ text }));
  if (!records.length) throw new Error("empty_corpus");
  return Buffer.from(records.map(value => JSON.stringify(value)).join("\n") + "\n");
}
async function mlxProbe(): Promise<boolean> {
  return new Promise(resolveProbe => {
    const child = productionWorkerDependencies.process.spawn(SANDBOX_EXEC, ["-D", `RUN_DIR=${GOVERNED_RUN_ROOT}`, "-p", SANDBOX_POLICY, FIXED_MLX, "--capability-probe", "--mlx-lora-v1"], { shell: false, stdio: "ignore", env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: GOVERNED_RUN_ROOT, TMPDIR: GOVERNED_RUN_ROOT } });
    const timer = setTimeout(() => { child.kill("SIGKILL"); resolveProbe(false); }, 10_000);
    child.once("error", () => { clearTimeout(timer); resolveProbe(false); });
    child.once("exit", code => { clearTimeout(timer); resolveProbe(code === 0); });
  });
}
async function measuredCapabilityProbe(target: any, job: any, deps: WorkerDependencies): Promise<void> {
  await deps.custody.measureExecutable(SANDBOX_EXEC, target.sandboxSha256);
  await deps.custody.measureExecutable(FIXED_MLX, target.mlxSha256);
  let timedOut = false, cancelled = false, leaseLost = false;
  const child = deps.process.spawn(SANDBOX_EXEC, ["-D", `RUN_DIR=${GOVERNED_RUN_ROOT}`, "-p", SANDBOX_POLICY, FIXED_MLX, "--capability-probe", "--mlx-lora-v1"], {
    shell: false, detached: true, stdio: "ignore",
    env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: GOVERNED_RUN_ROOT, TMPDIR: GOVERNED_RUN_ROOT },
  });
  let killTimer: Timer | undefined;
  const terminate = () => { killTimer ??= terminateThenKill(child, deps); };
  let pollInFlight = Promise.resolve();
  const poll = deps.clock.setInterval(() => {
    pollInFlight = deps.db.query(`UPDATE governed_training_jobs SET lease_expires_at=now()+interval '30 seconds'
      WHERE job_id=$1 AND state='running' AND lease_token=$2 AND lease_owner=$3 AND lease_expires_at>now()
      RETURNING cancel_requested`, [job.job_id, job.lease_token, job.lease_owner]).then(result => {
      if (!result.rows[0]) { leaseLost = true; terminate(); }
      else if (result.rows[0].cancel_requested) { cancelled = true; terminate(); }
    }).catch(() => { leaseLost = true; terminate(); });
  }, 1000);
  const timeout = deps.clock.setTimeout(() => { timedOut = true; terminate(); }, CAPABILITY_PROBE_TIMEOUT_MS);
  let exit: number | null;
  try {
    exit = await new Promise<number | null>((done, reject) => { child.once("error", reject); child.once("exit", done); });
  } catch {
    throw Object.assign(new Error("measured capability probe failed"), { failure: "target" });
  } finally {
    deps.clock.clearInterval(poll);
    deps.clock.clearTimeout(timeout);
    if (killTimer) deps.clock.clearTimeout(killTimer);
    await pollInFlight;
  }
  if (leaseLost) throw Object.assign(new Error("lease_lost"), { failure: "execution" });
  if (cancelled) throw Object.assign(new Error("cancelled"), { failure: "cancelled" });
  if (timedOut) throw Object.assign(new Error("capability probe timeout"), { failure: "timeout" });
  if (exit !== 0) throw Object.assign(new Error("measured capability probe failed"), { failure: "target" });
}

/** Processes at most one job. It is safe to call concurrently from many hosts. */
export async function runOneGovernedTrainingCycle(
  targetId = process.env.GOVERNED_TRAINING_TARGET_ID,
  platform: WorkerPlatform = {},
  deps: WorkerDependencies = productionWorkerDependencies,
): Promise<"disabled" | "idle" | "processed"> {
  const env = platform.env ?? process.env;
  const effectiveTargetId = (targetId ?? env.GOVERNED_TRAINING_TARGET_ID ?? "").trim();
  if (!effectiveTargetId || !await workerEligible({ ...platform, env })) return "disabled";
  const job = await claimed(effectiveTargetId, deps);
  if (!job) return "idle";
  let dir: string | undefined;
  try {
    const target = await deps.db.query(`SELECT r.*,k.public_key_pem FROM governed_training_target_capability_receipts r
      JOIN governed_training_target_keys k ON k.target_id=r.target_id AND k.revoked_at IS NULL
      JOIN sovereign_model_targets t ON t.target_id=r.target_id AND t.status='ACTIVE'
      WHERE r.target_id=$1 AND r.revoked=FALSE AND r.expires_at>now() ORDER BY r.receipt_version DESC LIMIT 1`, [effectiveTargetId]);
    const tr = target.rows[0];
    if (!tr) throw Object.assign(new Error("target"), { failure: "target" });
    const verifiedTarget = verifyTargetReceiptSignature(tr.payload, tr.canonical_bytes, tr.signature, tr.public_key_pem);
    await measuredCapabilityProbe(verifiedTarget, job, deps);
    const check = await deps.db.query(`SELECT c.*,m.manifest_json,r.receipt_sha256,gt.status AS candidate_status FROM cbs_corpus_profiles c
      JOIN governed_training_dataset_manifests m ON m.candidate_id=$2
      JOIN governed_training_candidates gt ON gt.candidate_id=m.candidate_id
      JOIN governed_training_approval_receipts r ON r.candidate_id=m.candidate_id AND r.manifest_id=m.manifest_id
      WHERE c.corpus_id=$1::uuid`, [job.corpus_id, job.candidate_id]);
    const corpus = check.rows[0], manifest = corpus?.manifest_json;
    const snap = typeof job.request_snapshot === "string" ? JSON.parse(job.request_snapshot) : job.request_snapshot;
    if (snap?.targetReceiptHash !== tr.receipt_hash || snap?.mlxReceiptHash !== verifiedTarget.mlxSha256 || snap?.sandboxPolicyHash !== SANDBOX_POLICY_HASH)
      throw Object.assign(new Error("target receipt changed"), { failure: "target" });
    if (!corpus || corpus.candidate_status !== "approved-for-training" || !corpus.receipt_sha256 || manifest?.custody !== "cbs-approved-corpus" ||
      manifest.corpus?.manifestSha256 !== job.corpus_manifest_hash || manifest.corpus?.sourceSha256 !== job.corpus_source_hash)
      throw Object.assign(new Error("approval"), { failure: "approval" });
    const cancelled = await deps.db.query(`SELECT cancel_requested FROM governed_training_jobs WHERE job_id=$1`, [job.job_id]);
    if (cancelled.rows[0]?.cancel_requested) throw Object.assign(new Error("cancelled"), { failure: "cancelled" });
    const source = await deps.corpus.verifiedBytes(corpus);
    if (sha256(source) !== job.corpus_source_hash) throw Object.assign(new Error("integrity"), { failure: "integrity" });
    await deps.fs.mkdir(GOVERNED_RUN_ROOT, { recursive: true, mode: 0o700 });
    const rootStat = await deps.fs.lstat(GOVERNED_RUN_ROOT);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || (rootStat.mode & 0o077) !== 0) throw Object.assign(new Error("run root"), { failure: "integrity" });
    dir = await deps.fs.mkdtemp(resolve(GOVERNED_RUN_ROOT, "job-"));
    dir = await deps.fs.realpath(dir);
    await deps.corpus.materialize(corpus, dir);
    const train = corpusJsonl(source, corpus.content_type), trainPath = resolve(dir, "train.jsonl"), validPath = resolve(dir, "valid.jsonl");
    await deps.fs.writeFile(trainPath, train, { mode: 0o600 });
    await deps.fs.writeFile(validPath, train, { mode: 0o600 });
    if (hash(await deps.fs.readFile(trainPath)) !== hash(train) || hash(await deps.fs.readFile(validPath)) !== hash(train))
      throw Object.assign(new Error("stage"), { failure: "integrity" });
    const output = resolve(dir, "output");
    await deps.fs.mkdir(output, { mode: 0o700 });
    const args = ["--train", trainPath, "--valid", validPath, "--output", output, "--base-model-sha256", job.base_model_hash, "--hyperparameters-sha256", job.hyperparameters_hash, "--offline"];
    let logs = "", overflow = false, timedOut = false, cancel = false, leaseLost = false;
    const derivedDatasetHash = domainHash("governed-training/derived-dataset/v1", canonical({ transformation: { id: job.transformation_id, version: job.transformation_version }, trainHash: hash(train), validationHash: hash(train), corpusManifestHash: job.corpus_manifest_hash }));
    const staged = await deps.db.query(`UPDATE governed_training_jobs SET staged_train_hash=$2,staged_validation_hash=$3,derived_dataset_hash=$4
      WHERE job_id=$1 AND state='running' AND lease_token=$5 RETURNING job_id`, [job.job_id, hash(train), hash(train), derivedDatasetHash, job.lease_token]);
    if (!staged.rows[0]) throw Object.assign(new Error("lease_lost"), { failure: "execution" });
    await deps.custody.measureExecutable(SANDBOX_EXEC, verifiedTarget.sandboxSha256);
    await deps.custody.measureExecutable(FIXED_MLX, verifiedTarget.mlxSha256);
    const child = deps.process.spawn(SANDBOX_EXEC, ["-D", `RUN_DIR=${dir}`, "-p", SANDBOX_POLICY, FIXED_MLX, ...args], { shell: false, detached: true, cwd: dir, env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: dir, TMPDIR: dir }, stdio: ["ignore", "pipe", "pipe"] });
    let killTimer: Timer | undefined;
    const terminate = () => { killTimer ??= terminateThenKill(child, deps); };
    for (const stream of [child.stdout, child.stderr]) stream?.on("data", value => {
      const bytes = Buffer.from(value);
      if (Buffer.byteLength(logs) + bytes.length > MAX_LOG_BYTES) { overflow = true; terminate(); }
      else logs += bytes.toString("utf8");
    });
    let pollInFlight = Promise.resolve();
    const poll = deps.clock.setInterval(() => {
      pollInFlight = deps.db.query(`UPDATE governed_training_jobs SET lease_expires_at=now()+interval '30 seconds'
        WHERE job_id=$1 AND state='running' AND lease_token=$2 RETURNING cancel_requested`, [job.job_id, job.lease_token]).then(result => {
        if (!result.rows[0]) { leaseLost = true; terminate(); }
        else if (result.rows[0].cancel_requested) { cancel = true; terminate(); }
      }).catch(() => { leaseLost = true; terminate(); });
    }, 1000);
    const timeout = deps.clock.setTimeout(() => { timedOut = true; terminate(); }, TIMEOUT_MS);
    const exit = await new Promise<number | null>((done, reject) => { child.once("error", reject); child.once("exit", done); });
    deps.clock.clearInterval(poll);
    deps.clock.clearTimeout(timeout);
    if (killTimer) deps.clock.clearTimeout(killTimer);
    await pollInFlight;
    if (leaseLost) throw Object.assign(new Error("lease_lost"), { failure: "execution" });
    if (cancel) throw Object.assign(new Error("cancelled"), { failure: "cancelled" });
    if (timedOut) throw Object.assign(new Error("timeout"), { failure: "timeout" });
    if (overflow) throw Object.assign(new Error("output"), { failure: "output" });
    if (exit !== 0) throw Object.assign(new Error("execution"), { failure: "execution" });
    const adapter = resolve(output, "adapter.safetensors");
    if (basename(adapter) !== "adapter.safetensors") throw Object.assign(new Error("adapter"), { failure: "output" });
    const bytes = await deps.custody.readAdapter(dir, output, adapter, MAX_ADAPTER_BYTES), adapterHash = hash(bytes);
    await renewLease(job, deps);
    const saved = await deps.objectStore.save(job.job_id, bytes);
    const stored = await deps.objectStore.read(saved.objectPath, saved.objectGeneration);
    if (hash(stored) !== adapterHash) throw Object.assign(new Error("adapter_store"), { failure: "integrity" });
    const succeeded = await deps.db.query(`UPDATE governed_training_jobs SET state='succeeded',certification_state='pending',adapter_object_path=$2,adapter_generation=$3,adapter_hash=$4,finished_at=now()
      WHERE job_id=$1 AND state='running' AND lease_token=$5 AND lease_owner=$6 AND lease_expires_at>now() RETURNING job_id`,
    [job.job_id, saved.objectPath, saved.objectGeneration, adapterHash, job.lease_token, job.lease_owner]);
    if (!succeeded.rows[0]) throw Object.assign(new Error("lease_lost"), { failure: "execution" });
    const certificationInput: TrainingCertificationInput = {
      modelId: `${snap.targetId}:${job.base_model_hash}`,
      datasetHash: derivedDatasetHash,
      hyperparamsHash: job.hyperparameters_hash,
      frameworkId: "mlx-lora",
      computeBudget: `governed-job:${job.job_id}:adapter:${adapterHash}`,
      certifiedBy: "governed-training-worker",
    };
    let finalized = false;
    try {
      await deps.db.transaction(async query => {
        const locked = await query(`SELECT state,certification_state,lease_token,lease_owner,lease_expires_at,
            derived_dataset_hash,adapter_hash,tcr_serial
          FROM governed_training_jobs WHERE job_id=$1 FOR UPDATE`, [job.job_id]);
        const current = locked.rows[0];
        if (!current || current.state !== "succeeded" || current.certification_state !== "pending" ||
          current.lease_token !== job.lease_token || current.lease_owner !== job.lease_owner ||
          new Date(current.lease_expires_at).getTime() <= deps.clock.now() ||
          current.derived_dataset_hash !== derivedDatasetHash || current.adapter_hash !== adapterHash)
          throw Object.assign(new Error("certification precondition lost"), { certificationFailure: "lease_or_hash" });
        const receipt = await deps.tcr.issueInTransaction(query, certificationInput);
        if (!receipt?.keyed || !receipt.tcrTag)
          throw Object.assign(new Error("TCR key unavailable"), { certificationFailure: "unkeyed" });
        const issued = await query(`UPDATE governed_training_jobs
          SET tcr_serial=$2,certification_state='issued',lease_token=NULL,lease_owner=NULL,lease_expires_at=NULL
          WHERE job_id=$1 AND state='succeeded' AND certification_state='pending'
            AND lease_token=$3 AND lease_owner=$4 AND lease_expires_at>now()
            AND derived_dataset_hash=$5 AND adapter_hash=$6 RETURNING job_id`,
        [job.job_id, receipt.tcrSerial, job.lease_token, job.lease_owner, derivedDatasetHash, adapterHash]);
        if (!issued.rows[0]) throw Object.assign(new Error("certification finalization lost"), { certificationFailure: "lease_or_hash" });
      });
      finalized = true;
    } catch (error: any) {
      if (error?.certificationFailure === "unkeyed") {
        await deps.db.transaction(async query => {
          await query("SELECT pg_advisory_xact_lock($1)", [TCR_LOCK_KEY.toString()]);
          await query(`UPDATE governed_training_jobs SET certification_state='failed',lease_token=NULL,lease_owner=NULL,lease_expires_at=NULL
            WHERE job_id=$1 AND state='succeeded' AND certification_state='pending' AND lease_token=$2 AND lease_owner=$3
              AND NOT EXISTS (SELECT 1 FROM training_config_receipts WHERE model_id=$4 AND dataset_hash=$5
                AND hyperparams_hash=$6 AND framework_id=$7 AND compute_budget=$8 AND certified_by=$9)`,
          [job.job_id, job.lease_token, job.lease_owner, certificationInput.modelId, certificationInput.datasetHash,
            certificationInput.hyperparamsHash, certificationInput.frameworkId, certificationInput.computeBudget, certificationInput.certifiedBy]);
        });
      }
    }
    if (finalized) {
      // The event is an idempotent, post-commit projection. Failure must never
      // rewrite the already truthful durable receipt/job state.
      const event = { eventClass: "training.certification.issued", tenantId: "governed-training-worker", actorId: "governed-training-worker", idempotencyKey: domainHash("governed-training/tcr/v1", job.job_id), toolId: "mlx-lora-runner", toolVersion: "v1", runHash: job.request_hash, inputHash: job.corpus_manifest_hash, outputHash: adapterHash, contextHash: job.hyperparameters_hash, outcome: "verified" } as const;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await deps.events.emit(event);
          break;
        } catch {
          // Same idempotency key: bounded retries cannot duplicate the event.
        }
      }
    }
  } catch (error: any) {
    await fail(job.job_id, job.lease_token, error?.failure ?? "execution", deps);
  } finally {
    if (dir) await deps.fs.rm(dir, { recursive: true, force: true });
  }
  return "processed";
}

import { backgroundInterval, backgroundNow } from "../lib/applicationLifecycle.js";
let workerStarted = false;
export function startGovernedTrainingWorker(): void {
  if (!process.env.GOVERNED_TRAINING_WORKER) return;
  if (workerStarted) return;
  workerStarted = true;
  const interval = backgroundInterval(() => runOneGovernedTrainingCycle(), 10_000);
  interval.unref();
  backgroundNow(() => runOneGovernedTrainingCycle());
}