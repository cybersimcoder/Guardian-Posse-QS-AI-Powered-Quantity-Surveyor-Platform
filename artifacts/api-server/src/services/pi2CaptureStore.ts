import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pool } from "@workspace/db";
import { objectStorageClient, ObjectStorageService } from "../lib/objectStorage.js";

const objectStorage = new ObjectStorageService();
const MAX_CAPTURE_BYTES = 100 * 1024 * 1024;
const PCAP_DIR = process.env.PCAP_DIR ?? "/var/gp/pcap";
const TABLE = "pi2_capture_artifacts";

export type Pi2CaptureStorageMode = "app-storage" | "hub-local-filesystem";

export interface Pi2Capture {
  id: string;
  ownerId: string;
  nodeId: string;
  campaignId: string;
  filename: string;
  sha256: string;
  sizeBytes: number;
  receiptHash: string;
  storageMode: Pi2CaptureStorageMode;
  createdAt: string;
}

interface Pi2CaptureRow {
  id: string;
  owner_id: string;
  node_id: string;
  campaign_id: string;
  filename: string;
  object_path: string | null;
  object_generation: string | null;
  local_path: string | null;
  sha256: string;
  size_bytes: number | string;
  receipt_hash: string;
  storage_mode: Pi2CaptureStorageMode;
  created_at: Date | string;
}

export interface SavePi2CaptureInput {
  ownerId: string;
  nodeId: string;
  campaignId: string;
  filename: string;
  bytes: Buffer;
  sha256: string;
  receiptHash: string;
}

let tableReady: Promise<void> | undefined;

export async function ensurePi2CaptureStoreTable(): Promise<void> {
  if (!tableReady) {
    tableReady = pool.query(`
      CREATE TABLE IF NOT EXISTS ${TABLE} (
        id UUID PRIMARY KEY,
        owner_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        campaign_id TEXT NOT NULL,
        filename TEXT NOT NULL,
        object_path TEXT,
        object_generation TEXT,
        local_path TEXT,
        sha256 CHAR(64) NOT NULL,
        size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
        receipt_hash CHAR(64) NOT NULL,
        storage_mode TEXT NOT NULL CHECK (storage_mode IN ('app-storage', 'hub-local-filesystem')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT pi2_capture_cloud_or_local CHECK (
          (storage_mode = 'app-storage' AND object_path IS NOT NULL
            AND object_generation IS NOT NULL AND local_path IS NULL)
          OR
          (storage_mode = 'hub-local-filesystem' AND object_path IS NULL
            AND object_generation IS NULL AND local_path IS NOT NULL)
        ),
        CONSTRAINT pi2_capture_receipt_unique
          UNIQUE (owner_id, node_id, campaign_id, receipt_hash)
      );
      CREATE INDEX IF NOT EXISTS idx_pi2_capture_owner_created
        ON ${TABLE} (owner_id, created_at DESC);
    `).then(() => undefined).catch((error) => {
      tableReady = undefined;
      throw error;
    });
  }
  await tableReady;
}

function validateInput(input: SavePi2CaptureInput): void {
  if (!input.ownerId || input.ownerId.length > 256 || /[\u0000-\u001f]/.test(input.ownerId)) {
    throw new Error("Invalid Pi2 capture owner");
  }
  for (const [label, value] of [["node ID", input.nodeId], ["campaign ID", input.campaignId]] as const) {
    if (!value || value.length > 128 || /[\u0000-\u001f]/.test(value)) {
      throw new Error(`Invalid Pi2 capture ${label}`);
    }
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,179}\.(?:pcap|pcapng)$/i.test(input.filename) ||
      input.filename.includes("..")) {
    throw new Error("Invalid PCAP filename");
  }
  if (!Buffer.isBuffer(input.bytes) || input.bytes.length === 0 || input.bytes.length > MAX_CAPTURE_BYTES) {
    throw new Error("Pi2 capture must be a non-empty file no larger than 100 MiB");
  }
  const sha256 = crypto.createHash("sha256").update(input.bytes).digest("hex");
  if (!/^[a-f0-9]{64}$/i.test(input.sha256) || sha256 !== input.sha256.toLowerCase()) {
    throw new Error("Declared PCAP SHA-256 does not match uploaded bytes");
  }
  if (!/^[a-f0-9]{64}$/i.test(input.receiptHash)) {
    throw new Error("Invalid signed receipt hash");
  }
}

function storageMode(): Pi2CaptureStorageMode {
  const configured = process.env.PCAP_STORAGE_MODE;
  const hosted = process.env.REPLIT_DEPLOYMENT === "1" ||
    (process.env.NODE_ENV === "production" && process.env.REPLIT_DEPLOYMENT !== "0");
  if (configured === "hub-local-filesystem") {
    if (hosted) throw new Error("Hub-local PCAP mode is not permitted in hosted production.");
    return "hub-local-filesystem";
  }
  if (configured === "app-storage" || (hosted && Boolean(process.env.PRIVATE_OBJECT_DIR))) {
    objectStorage.getPrivateObjectDir();
    return "app-storage";
  }
  if (hosted) throw new Error("PCAP_STORAGE_MODE=app-storage is required in hosted production.");
  if (process.env.PRIVATE_OBJECT_DIR) return "app-storage";
  throw new Error("Set PCAP_STORAGE_MODE=app-storage or explicitly select hub-local-filesystem for an offline Hub.");
}

function filePathFor(input: SavePi2CaptureInput, id: string): string {
  const ownerSegment = crypto.createHash("sha256").update(input.ownerId).digest("hex");
  const campaignSegment = crypto.createHash("sha256").update(input.campaignId).digest("hex");
  return `/objects/pi2-captures/${ownerSegment}/${campaignSegment}/${id}`;
}

function captureIdFor(input: SavePi2CaptureInput): string {
  const digest = crypto.createHash("sha256")
    .update(input.ownerId).update("\0")
    .update(input.nodeId).update("\0")
    .update(input.campaignId).update("\0")
    .update(input.receiptHash)
    .digest();
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function cloudFile(objectPath: string, generation?: string) {
  if (!objectPath.startsWith("/objects/pi2-captures/")) throw new Error("Invalid private Pi2 capture object path");
  const privateDir = objectStorage.getPrivateObjectDir().replace(/\/+$/, "");
  const expectedPrefix = "/objects/";
  if (!objectPath.startsWith(expectedPrefix)) throw new Error("Invalid private Pi2 capture object path");
  const objectName = `${privateDir.slice(1)}/${objectPath.slice(expectedPrefix.length)}`;
  const separator = objectName.indexOf("/");
  if (separator <= 0 || separator === objectName.length - 1) throw new Error("Invalid private App Storage path");
  const bucketName = objectName.slice(0, separator);
  const key = objectName.slice(separator + 1);
  return objectStorageClient.bucket(bucketName).file(
    key,
    generation === undefined ? undefined : { generation: Number(generation) },
  );
}

async function persistCloud(input: SavePi2CaptureInput, objectPath: string): Promise<string> {
  const file = cloudFile(objectPath);
  try {
    await file.save(input.bytes, {
      resumable: false,
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        contentType: "application/vnd.tcpdump.pcap",
        cacheControl: "private, no-store",
        metadata: {
          "gp-capture-sha256": input.sha256,
          "gp-capture-owner": crypto.createHash("sha256").update(input.ownerId).digest("hex"),
        },
      },
    });
  } catch (error) {
    const code = Number((error as { code?: unknown }).code);
    if (code !== 409 && code !== 412) throw error;
  }

  const [metadata] = await file.getMetadata();
  const generation = String(metadata.generation ?? "");
  const size = Number(metadata.size);
  if (!/^\d+$/.test(generation) || !Number.isSafeInteger(size) || size !== input.bytes.length) {
    throw new Error("App Storage object generation or size could not be verified");
  }
  const [storedBytes] = await cloudFile(objectPath, generation).download();
  const storedHash = crypto.createHash("sha256").update(storedBytes).digest("hex");
  if (storedHash !== input.sha256 || storedBytes.length !== input.bytes.length) {
    throw new Error("App Storage bytes did not match the declared PCAP digest");
  }
  return generation;
}

function persistLocal(input: SavePi2CaptureInput, id: string): string {
  if (process.env.PCAP_STORAGE_MODE !== "hub-local-filesystem") {
    throw new Error("Offline Pi2 capture storage requires explicit PCAP_STORAGE_MODE=hub-local-filesystem.");
  }
  if (fs.existsSync(PCAP_DIR)) {
    const stat = fs.lstatSync(PCAP_DIR);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("PCAP directory must be a real local directory.");
  } else {
    fs.mkdirSync(PCAP_DIR, { recursive: true, mode: 0o700 });
  }
  const localPath = path.join(PCAP_DIR, `${id}-${input.filename}`);
  let fd: number;
  try {
    fd = fs.openSync(localPath, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY | fs.constants.O_NOFOLLOW, 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const stat = fs.lstatSync(localPath);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Existing Pi2 capture path is unsafe");
    const existing = fs.readFileSync(localPath);
    if (existing.length !== input.bytes.length ||
        crypto.createHash("sha256").update(existing).digest("hex") !== input.sha256) {
      throw new Error("Existing local Pi2 capture has different bytes");
    }
    return localPath;
  }
  try {
    fs.writeFileSync(fd, input.bytes);
    fs.fsyncSync(fd);
  } catch (error) {
    fs.closeSync(fd);
    fs.unlinkSync(localPath);
    throw error;
  }
  fs.closeSync(fd);
  const dirFd = fs.openSync(PCAP_DIR, fs.constants.O_RDONLY);
  try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
  return localPath;
}

function rowToCapture(row: Pi2CaptureRow): Pi2Capture {
  return {
    id: row.id,
    ownerId: row.owner_id,
    nodeId: row.node_id,
    campaignId: row.campaign_id,
    filename: row.filename,
    sha256: row.sha256.trim(),
    sizeBytes: Number(row.size_bytes),
    receiptHash: row.receipt_hash.trim(),
    storageMode: row.storage_mode,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

const SELECT_COLUMNS = `id, owner_id, node_id, campaign_id, filename, object_path,
  object_generation, local_path, sha256, size_bytes, receipt_hash, storage_mode, created_at`;

export async function savePi2Capture(input: SavePi2CaptureInput): Promise<Pi2Capture> {
  validateInput(input);
  await ensurePi2CaptureStoreTable();
  const mode = storageMode();
  const prior = await pool.query<Pi2CaptureRow>(
    `SELECT ${SELECT_COLUMNS} FROM ${TABLE}
     WHERE owner_id = $1 AND node_id = $2 AND campaign_id = $3 AND receipt_hash = $4`,
    [input.ownerId, input.nodeId, input.campaignId, input.receiptHash],
  );
  if (prior.rows[0]) {
    const capture = rowToCapture(prior.rows[0]);
    if (capture.storageMode !== mode || capture.sha256 !== input.sha256 || capture.sizeBytes !== input.bytes.length) {
      throw new Error("Signed receipt was already used for a different PCAP");
    }
    await getPi2Capture(input.ownerId, capture.id);
    return capture;
  }
  const id = captureIdFor(input);
  const objectPath = mode === "app-storage" ? filePathFor(input, id) : null;
  const localPath = mode === "hub-local-filesystem" ? persistLocal(input, id) : null;
  const objectGeneration = objectPath ? await persistCloud(input, objectPath) : null;

  const inserted = await pool.query<Pi2CaptureRow>(
    `INSERT INTO ${TABLE} (${SELECT_COLUMNS})
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
     ON CONFLICT (owner_id, node_id, campaign_id, receipt_hash) DO NOTHING
     RETURNING ${SELECT_COLUMNS}`,
    [id, input.ownerId, input.nodeId, input.campaignId, input.filename, objectPath,
      objectGeneration, localPath, input.sha256, input.bytes.length, input.receiptHash,
      mode],
  );
  if (inserted.rows[0]) return rowToCapture(inserted.rows[0]);

  const existing = await pool.query<Pi2CaptureRow>(
    `SELECT ${SELECT_COLUMNS} FROM ${TABLE}
     WHERE owner_id = $1 AND node_id = $2 AND campaign_id = $3 AND receipt_hash = $4`,
    [input.ownerId, input.nodeId, input.campaignId, input.receiptHash],
  );
  const row = existing.rows[0];
  if (!row || row.sha256.trim() !== input.sha256 || Number(row.size_bytes) !== input.bytes.length) {
    if (localPath) {
      try { fs.unlinkSync(localPath); } catch { /* best-effort orphan cleanup */ }
    }
    throw new Error("Signed receipt was already used for a different PCAP");
  }
  const capture = rowToCapture(row);
  await getPi2Capture(input.ownerId, capture.id);
  if (localPath && row.local_path !== localPath) {
    try { fs.unlinkSync(localPath); } catch { /* best-effort orphan cleanup */ }
  }
  return capture;
}

export async function listPi2Captures(ownerId: string): Promise<Pi2Capture[]> {
  if (!ownerId) throw new Error("Pi2 capture owner is required");
  await ensurePi2CaptureStoreTable();
  const result = await pool.query<Pi2CaptureRow>(
    `SELECT ${SELECT_COLUMNS} FROM ${TABLE} WHERE owner_id = $1 ORDER BY created_at DESC`,
    [ownerId],
  );
  return result.rows.map(rowToCapture);
}

export async function getPi2Capture(ownerId: string, id: string): Promise<{ capture: Pi2Capture; bytes: Buffer } | null> {
  if (!ownerId || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  await ensurePi2CaptureStoreTable();
  const result = await pool.query<Pi2CaptureRow>(
    `SELECT ${SELECT_COLUMNS} FROM ${TABLE} WHERE owner_id = $1 AND id = $2 LIMIT 1`,
    [ownerId, id],
  );
  const row = result.rows[0];
  if (!row) return null;
  const capture = rowToCapture(row);
  let bytes: Buffer;
  if (capture.storageMode === "app-storage") {
    if (!row.object_path || !row.object_generation) throw new Error("Stored Pi2 capture is missing its immutable object reference");
    const [stored] = await cloudFile(row.object_path, row.object_generation).download();
    bytes = Buffer.from(stored);
  } else {
    if (!row.local_path || !path.isAbsolute(row.local_path) || !row.local_path.startsWith(`${path.resolve(PCAP_DIR)}${path.sep}`)) {
      throw new Error("Stored Pi2 capture has an invalid local path");
    }
    const stat = fs.lstatSync(row.local_path);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Stored Pi2 capture is not a regular file");
    bytes = fs.readFileSync(row.local_path);
  }
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  if (bytes.length !== capture.sizeBytes || digest !== capture.sha256) {
    throw new Error("Stored Pi2 capture failed size or SHA-256 verification");
  }
  return { capture, bytes };
}