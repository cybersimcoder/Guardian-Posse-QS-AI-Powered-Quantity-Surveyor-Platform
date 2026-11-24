import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pool } from "@workspace/db";
import { ObjectStorageService } from "../../lib/objectStorage.js";
import { logger } from "../../lib/logger.js";
import { isOfflineIdentityMode } from "../../lib/offlineIdentityMode.js";
import { canonicalJson, configurationDigest, productAuthorized, readDeploymentWorkspace } from "../customerDeployment.js";
import { executeData, restoreNc2File } from "./data.js";
import { executeVideo, mediaCapability } from "./media.js";
import { NC2F_DECODER } from "./portable-decoder.js";
import { hash, MAX_INPUT, MAX_OUTPUT, modes, POLICY, Rejected, RETENTION_HOURS, type Execution, type Mode } from "./policy.js";

export type Scope = { workspace: string; owner: string; member: number | null; config: string | null; custody: "cloud" | "native" };
type State = "staging" | "queued" | "running" | "succeeded" | "rejected" | "failed" | "cancelled" | "interrupted" | "deleted";
type Result = Omit<Execution, "output"> & { policyId: string; inputBytes: number; outputBytes: number; netSavingsBytes: number;
  netSavingsPercent: number; inputSha256: string; outputSha256: string; elapsedMs: number };
type Receipt = { digest: string; binding: Scope & { jobId: string; createdAt: string; mode: Mode; crf: number | null };
  policy: typeof POLICY; result: Result; trust: "server-retained SHA-256 checksum, not a signature" };
type Row = { id: string; workspace: string; owner: string; member: number | null; config: string | null; custody: Scope["custody"];
  request_id: string; name: string; mode: Mode; crf: number | null; state: State; phase: string; created: Date; expires: Date;
  input_hash: string; input_bytes: number; cancel: boolean; purge: boolean; purged: boolean; error: string | null; receipt: Receipt | null };
export class JobError extends Error { constructor(readonly status: number, message: string) { super(message); } }
let schema: Promise<unknown> | undefined;
export function readyJobs() {
  return schema ??= (async () => {
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT pg_advisory_xact_lock(hashtext('wl-compression-schema'))");
      await db.query(`CREATE TABLE IF NOT EXISTS wl_compression_jobs (
    id uuid PRIMARY KEY, workspace text NOT NULL, owner text NOT NULL, member integer, config text, custody text NOT NULL,
    request_id uuid NOT NULL, name text NOT NULL, mode text NOT NULL, crf integer,
    state text NOT NULL, phase text NOT NULL, created timestamptz NOT NULL DEFAULT now(), expires timestamptz NOT NULL,
    input_hash text NOT NULL, input_bytes integer NOT NULL, cancel boolean NOT NULL DEFAULT false,
    purge boolean NOT NULL DEFAULT false, purged boolean NOT NULL DEFAULT false, error text, receipt jsonb,
    UNIQUE(custody,workspace,owner,request_id)
  ); CREATE INDEX IF NOT EXISTS wl_compression_jobs_queue ON wl_compression_jobs (custody,state,created);
     CREATE INDEX IF NOT EXISTS wl_compression_jobs_expiry ON wl_compression_jobs (custody,expires) WHERE NOT purged;`);
      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK").catch(() => {});
      throw error;
    } finally { db.release(); }
  })()
    .catch(error => { schema = undefined; throw error; });
}
const storage = new ObjectStorageService();
const root = () => resolve(process.env.GOVERNED_NUCLEUS_STATE_DIR ?? process.env.SPIDERCLAW_STATE_DIR ?? join(homedir(), ".guardian-posse", "nucleus"), "compression-jobs");
const objectPath = (id: string, kind: "input" | "output") => `/objects/nucleus-compression/${id}/${kind}`;
const localPath = (id: string, kind: "input" | "output") => join(root(), id, kind);
const scratch = (id: string) => join(tmpdir(), `gp-compression-${id}`);
async function save(row: Row, kind: "input" | "output", bytes: Buffer) {
  if (row.custody === "cloud") return storage.storeCompressionObject(objectPath(row.id, kind), bytes);
  await mkdir(join(root(), row.id), { recursive: true, mode: 0o700 });
  await writeFile(localPath(row.id, kind), bytes, { mode: 0o600, flag: "wx" });
}
async function load(row: Row, kind: "input" | "output", size: number, digest: string) {
  if (size < 1 || size > (kind === "input" ? MAX_INPUT : MAX_OUTPUT)) throw new Error("Artifact size invalid.");
  const bytes = row.custody === "native" ? await readFile(localPath(row.id, kind)) : await (async () => {
    const file = await storage.getObjectEntityFile(objectPath(row.id, kind));
    const [metadata] = await file.getMetadata();
    if (Number(metadata.size) !== size || !metadata.generation) throw new Error("Object size or generation invalid.");
    const pinned = await storage.getObjectEntityFile(objectPath(row.id, kind), String(metadata.generation));
    return (await pinned.download())[0];
  })();
  if (bytes.length !== size || hash(bytes) !== digest) throw new Error("Artifact failed its manifest check.");
  return bytes;
}
async function cleanup(row: Row) {
  await rm(scratch(row.id), { recursive: true, force: true });
  if (row.custody === "native") await rm(join(root(), row.id), { recursive: true, force: true });
  else for (const kind of ["input", "output"] as const) await storage.deleteObjectEntity(objectPath(row.id, kind));
  await pool.query(`UPDATE wl_compression_jobs SET purged=true,phase=CASE WHEN state='deleted' THEN 'files-deleted' ELSE phase END WHERE id=$1`, [row.id]);
}
export async function capabilities(custody: Scope["custody"]) {
  const cap = await mediaCapability();
  const base = custody === "cloud" && !storage.getPrivateObjectDir() ? "Configure private App Storage on the API host." : null;
  const reason = base ?? (!cap.version ? "Use a Linux target with FFmpeg/ffprobe, unshare and prlimit. The installed Mac video worker is not qualified." : null);
  return { target: custody === "cloud" ? "cloud API host and private App Storage" : "this installation's local Nucleus custody",
    maxBytes: MAX_INPUT, retentionHours: RETENTION_HOURS, modes: {
      "data-lossless": { available: !base, reason: base },
      "video-lossless": { available: !reason && cap.ffv1, reason: reason ?? (cap.ffv1 ? null : "Install an FFmpeg build with the FFV1 encoder.") },
      "video-lossy": { available: !reason && cap.x264, reason: reason ?? (cap.x264 ? null : "Install FFmpeg with libx264, PSNR and SSIM.") },
    } satisfies Record<Mode, { available: boolean; reason: string | null }> };
}
const scoped = (scope: Scope) => [scope.custody, scope.workspace, scope.owner];
const scopeWhere = "custody=$1 AND workspace=$2 AND owner=$3";
export function view(row: Row) {
  const { receipt } = row;
  const verified = receipt && validReceipt(receipt);
  // The portable receipt includes bindings; the list does not expose the owner's stable ID.
  return { id: row.id, name: row.name, mode: row.mode, crf: row.crf,
    state: row.state === "staging" ? "queued" as const : row.state, phase: row.phase,
    createdAt: row.created.toISOString(), expiresAt: row.expires.toISOString(),
    error: receipt && !verified ? "Stored receipt failed its checksum check. Downloads are blocked." : row.error,
    receipt: verified ? { digest: receipt.digest, result: receipt.result } : null };
}
function validReceipt({ digest, ...body }: Receipt) { return hash(canonicalJson(body)) === digest; }
export async function list(scope: Scope) {
  const { rows } = await pool.query<Row>(`SELECT * FROM wl_compression_jobs WHERE ${scopeWhere} ORDER BY created DESC LIMIT 100`, scoped(scope));
  return rows.map(view);
}
export async function find(scope: Scope, id: string) {
  const { rows: [row] } = await pool.query<Row>(`SELECT * FROM wl_compression_jobs WHERE ${scopeWhere} AND id=$4`, [...scoped(scope), id]);
  if (!row) throw new JobError(404, "Compression job not found.");
  return row;
}
export async function submit(scope: Scope, requestId: string, mode: Mode, crf: number | null, name: string, input: Buffer) {
  const inputHash = hash(input);
  const db = await pool.connect();
  let row: Row;
  let reserved = false;
  try {
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock(hashtext('wl-compression-admission'))");
    const { rows: [existing] } = await db.query<Row>(`SELECT * FROM wl_compression_jobs WHERE ${scopeWhere} AND request_id=$4`, [...scoped(scope), requestId]);
    if (existing) {
      if (existing.input_hash !== inputHash || existing.mode !== mode || existing.crf !== crf || existing.name !== name)
        throw new JobError(409, "This request ID already belongs to different input or settings.");
      await db.query("COMMIT"); return existing;
    }
    const caps = (await capabilities(scope.custody)).modes[mode];
    if (!caps.available) throw new JobError(409, caps.reason ?? "Execution target unavailable.");
    const { rows: [quota] } = await db.query(`SELECT count(*) FILTER (WHERE state IN ('staging','queued','running'))::int AS pending,
      count(*) FILTER (WHERE workspace=$2 AND owner=$3 AND state IN ('staging','queued','running'))::int AS owner_pending,
      count(*) FILTER (WHERE workspace=$2 AND NOT purged)::int AS workspace_live,
      count(*) FILTER (WHERE NOT purged)::int AS live FROM wl_compression_jobs WHERE custody=$1`, scoped(scope));
    if (quota.pending >= 12 || quota.owner_pending >= 2 || quota.workspace_live >= 24 || quota.live >= 128)
      throw new JobError(429, "Compression quota reached. Wait for current jobs or delete retained copies.");
    const result = await db.query<Row>(`INSERT INTO wl_compression_jobs
      (id,workspace,owner,member,config,custody,request_id,name,mode,crf,state,phase,expires,input_hash,input_bytes)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'staging','storing-input',now()+interval '24 hours',$11,$12) RETURNING *`,
      [randomUUID(), scope.workspace, scope.owner, scope.member, scope.config, scope.custody, requestId, name, mode, crf, inputHash, input.length]);
    row = result.rows[0]!;
    await db.query("COMMIT"); reserved = true;
    await db.query("BEGIN");
    const stage = await db.query("SELECT id FROM wl_compression_jobs WHERE id=$1 AND state='staging' FOR UPDATE", [row.id]);
    if (!stage.rowCount) throw new JobError(409, "Upload was interrupted. Start a new attempt.");
    await save(row, "input", input);
    const updated = await db.query<Row>(`UPDATE wl_compression_jobs SET state='queued',phase='awaiting-worker' WHERE id=$1 RETURNING *`, [row.id]);
    await db.query("COMMIT");
    return updated.rows[0]!;
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    if (reserved) await db.query(`UPDATE wl_compression_jobs SET state='failed',phase='terminal',purge=true,error='Input could not be stored. Start a new attempt.' WHERE id=$1 AND state='staging'`, [row!.id]).catch(() => {});
    throw error;
  } finally { db.release(); }
}
export async function cancel(scope: Scope, id: string) {
  const { rows: [row] } = await pool.query<Row>(`UPDATE wl_compression_jobs SET cancel=true,
    state=CASE WHEN state IN ('staging','queued') THEN 'cancelled' ELSE state END,
    purge=purge OR state IN ('staging','queued'), phase=CASE WHEN state IN ('staging','queued') THEN 'terminal' ELSE 'cancellation-requested' END
    WHERE ${scopeWhere} AND id=$4 AND state IN ('staging','queued','running') RETURNING *`, [...scoped(scope), id]);
  if (row) return row;
  const current = await find(scope, id);
  if (current.state === "cancelled") return current;
  throw new JobError(409, "The job already reached a terminal state.");
}
export async function drop(scope: Scope, id: string) {
  const { rows: [row] } = await pool.query<Row>(`UPDATE wl_compression_jobs SET state='deleted', purge=true,
    phase=CASE WHEN purged THEN 'files-deleted' ELSE 'deletion-pending' END
    WHERE ${scopeWhere} AND id=$4 AND state NOT IN ('staging','queued','running') RETURNING *`, [...scoped(scope), id]);
  if (row) return row;
  await find(scope, id);
  throw new JobError(409, "Cancel the active job before deleting it.");
}
export async function download(scope: Scope, id: string, kind: "output" | "restored" | "receipt" | "decoder") {
  const row = await find(scope, id);
  const receipt = row.receipt;
  if (!receipt) throw new JobError(404, "No verified result receipt exists for this job.");
  if (!validReceipt(receipt)) throw new Error("Receipt checksum mismatch.");
  if (kind === "receipt") return { bytes: Buffer.from(JSON.stringify(receipt, null, 2)), filename: `${row.name}.receipt.json` };
  if (kind === "decoder") {
    if (row.mode !== "data-lossless" || receipt.result.details.decoderSha256 !== hash(NC2F_DECODER)) {
      throw new JobError(404, "The matching portable decoder is unavailable for this job.");
    }
    return { bytes: NC2F_DECODER, filename: "nc2f-v1-decode.cjs" };
  }
  if (row.state !== "succeeded" || row.expires.getTime() <= Date.now()) throw new JobError(410, "File retention expired or deletion was requested.");
  if (kind === "restored" && row.mode !== "data-lossless") throw new JobError(404, "Original-byte restoration is not available for video.");
  const result = receipt.result;
  const output = await load(row, "output", result.outputBytes, result.outputSha256);
  // Do not release bytes when deletion wins while the storage read is in flight.
  const current = await find(scope, id);
  if (current.state !== "succeeded" || current.expires.getTime() <= Date.now()) throw new JobError(410, "File is no longer available.");
  if (kind === "restored") return { bytes: restoreNc2File(output), filename: `restored-${row.name}` };
  return { bytes: output, filename: `${row.name}.${row.mode === "data-lossless" ? "nc2" : "mkv"}` };
}
async function authorized(row: Row) {
  if (row.custody === "native") {
    const { rows } = await pool.query(`SELECT 1 FROM platform_users WHERE id::text=$1 AND active=true AND role IN ('operator','admin','superAdmin')`, [row.owner]);
    return rows.length > 0;
  }
  const workspace = await readDeploymentWorkspace(row.workspace);
  if (!workspace || !productAuthorized(workspace, "nucleus") || configurationDigest(workspace) !== row.config) return false;
  const { rows } = await pool.query(`SELECT 1 FROM white_label_workspace_members WHERE partner_slug=$1 AND id=$2
    AND clerk_user_id=$3 AND status='active' AND role IN ('member','superuser')`, [row.workspace, row.member, row.owner]);
  return rows.length > 0;
}
async function execute(row: Row, signal: AbortSignal) {
  const start = performance.now();
  const controller = new AbortController();
  const workSignal = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(180_000)]);
  const phase = async (name: string) => {
    workSignal.throwIfAborted();
    const { rowCount } = await pool.query(`UPDATE wl_compression_jobs SET phase=$2 WHERE id=$1 AND state='running' AND NOT cancel`, [row.id, name]);
    if (!rowCount) { controller.abort(); workSignal.throwIfAborted(); }
  };
  const timer = setInterval(() => { void pool.query(`SELECT cancel FROM wl_compression_jobs WHERE id=$1`, [row.id])
    .then(r => { if (r.rows[0]?.cancel !== false) controller.abort(); }).catch(() => controller.abort()); }, 750);
  let cwd: string | undefined;
  try {
    if (!await authorized(row)) throw new Rejected("The approved workspace configuration or operator authority changed.");
    const input = await load(row, "input", row.input_bytes, row.input_hash);
    if (row.mode !== "data-lossless") {
      cwd = scratch(row.id);
      await mkdir(cwd, { mode: 0o700 });
      await writeFile(join(cwd, "input"), input, { mode: 0o600 });
    }
    const { output, ...measured } = row.mode === "data-lossless" ? await executeData(input, phase)
      : await executeVideo(row.mode, input, row.crf, cwd!, workSignal, phase);
    await phase("committing-result");
    if (!await authorized(row)) throw new Rejected("Operator authority changed before the result could be committed.");
    await save(row, "output", output);
    const netSavingsBytes = input.length - output.length - measured.decoderOverheadBytes;
    const result: Result = { ...measured, policyId: POLICY.id, inputBytes: input.length, outputBytes: output.length,
      inputSha256: row.input_hash, outputSha256: hash(output), netSavingsBytes, netSavingsPercent: 100 * netSavingsBytes / input.length,
      elapsedMs: performance.now() - start };
    const body = { result, policy: POLICY, trust: "server-retained SHA-256 checksum, not a signature" as const,
      binding: { workspace: row.workspace, owner: row.owner, member: row.member, config: row.config, custody: row.custody,
        jobId: row.id, createdAt: row.created.toISOString(), mode: row.mode, crf: row.crf } };
    const receipt: Receipt = { ...body, digest: hash(canonicalJson(body)) };
    workSignal.throwIfAborted();
    const { rowCount } = await pool.query(`UPDATE wl_compression_jobs SET state='succeeded',phase='verified-result',receipt=$2::jsonb
      WHERE id=$1 AND state='running' AND NOT cancel`, [row.id, JSON.stringify(receipt)]);
    if (!rowCount) throw new Error("Result commit interrupted.");
  } catch (error) {
    const rejected = error instanceof Rejected;
    await pool.query(`UPDATE wl_compression_jobs SET state=CASE WHEN cancel THEN 'cancelled' ELSE $2 END,
      phase='terminal',purge=true,error=CASE WHEN cancel THEN NULL ELSE $3 END WHERE id=$1 AND state='running'`,
    [row.id, signal.aborted ? "interrupted" : rejected ? "rejected" : "failed", rejected ? error.message :
      workSignal.aborted ? "Execution interrupted or timed out. Start a new attempt." : "The codec could not process this file within policy limits. Check the media profile and retry."]);
  } finally {
    clearInterval(timer);
    if (cwd) await rm(cwd, { recursive: true, force: true });
  }
}
import { backgroundInterval, backgroundNow } from "../../lib/applicationLifecycle.js";
let ticking = false;
let workerStarted = false;
export function startCompressionWorker() {
  if (workerStarted) return;
  workerStarted = true;
  async function tick() {
    if (ticking) return;
    ticking = true;
    const custody = isOfflineIdentityMode() ? "native" : "cloud";
    try {
      await readyJobs();
      const db = await pool.connect();
      const lock = `wl-compression-worker:${custody}`;
      const abort = new AbortController();
      const lost = () => abort.abort();
      db.on("error", lost);
      let locked = false;
      try {
        locked = (await db.query("SELECT pg_try_advisory_lock(hashtext($1)) AS locked", [lock])).rows[0]?.locked === true;
        if (!locked) return;
        await db.query(`UPDATE wl_compression_jobs SET state=CASE WHEN cancel THEN 'cancelled' ELSE 'interrupted' END,
          phase='terminal', purge=true,error=CASE WHEN cancel THEN NULL ELSE 'Worker stopped before a terminal result. Start a new attempt.' END
          WHERE custody=$1 AND (state='running' OR id IN (SELECT id FROM wl_compression_jobs WHERE custody=$1 AND state='staging'
            AND created < now()-interval '2 minutes' FOR UPDATE SKIP LOCKED))`, [custody]);
        await db.query(`UPDATE wl_compression_jobs SET state='deleted',phase='retention-expired',purge=true WHERE custody=$1
          AND state IN ('queued','succeeded') AND expires<=now()`, [custody]);
        const { rows: expired } = await db.query<Row>(`SELECT * FROM wl_compression_jobs WHERE custody=$1 AND purge AND NOT purged ORDER BY expires LIMIT 8`, [custody]);
        for (const row of expired) {
          try { await cleanup(row); } catch { logger.warn({ jobId: row.id }, "Compression file purge remains pending"); }
        }
        const { rows: [job] } = await db.query<Row>(`UPDATE wl_compression_jobs SET state='running',phase='validating-input'
          WHERE id=(SELECT id FROM wl_compression_jobs WHERE custody=$1 AND state='queued' AND expires>now() ORDER BY created LIMIT 1 FOR UPDATE SKIP LOCKED)
          AND state='queued' RETURNING *`, [custody]);
        if (job) await execute(job, abort.signal);
      } finally {
        db.off("error", lost);
        if (locked && !abort.signal.aborted) await db.query("SELECT pg_advisory_unlock(hashtext($1))", [lock]).catch(() => abort.abort());
        db.release(abort.signal.aborted);
      }
    } catch { logger.warn("Compression worker could not advance its durable queue"); }
    finally { ticking = false; }
  }
  const interval = backgroundInterval(tick, 2500);
  interval.unref();
  backgroundNow(tick);
}
export { modes };
