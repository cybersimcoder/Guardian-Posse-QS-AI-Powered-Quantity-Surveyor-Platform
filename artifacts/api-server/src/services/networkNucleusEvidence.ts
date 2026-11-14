import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { execFile } from "node:child_process";
import { constants, existsSync } from "node:fs";
import { chmod, lstat, mkdir, open, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pool } from "@workspace/db";
import { nc2Encode, nc2DecodeStrict } from "../lib/embeddedCodec.js";
import { canonical } from "../lib/guardian-governor.js";
import { networkCustodyHistory } from "./networkNucleusCustody.js";

const EVENT = "network_nucleus_observation";
const LIMIT = 65536;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hash = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
type Report = Record<string, unknown>;
export type NetworkNucleusRecord = {
  id: string; observedAt: string; source: string; codecProfile: string;
  inputBytes: number; codecBytes: number; retainedBytes: number; savedBytes: number;
  savingsPercent: number; inputSha256: string; compressedSha256: string; artifactSha256: string;
  exactBytesVerified: boolean; custody: string; sourceSignature: string;
  pcmAcceptance: string; measurementScope: string;
  previousRecordId?: string; previousArtifactSha256?: string;
};
type Manifest = { ownerScope: string; record: NetworkNucleusRecord; mac: string; custodyKeyId?: string };
type Dependencies = {
  root?: string;
  secret?: () => string | undefined;
  collect?: () => Promise<Report>;
  persist?: (owner: string, manifest: Manifest) => Promise<Manifest>;
  history?: (owner: string) => Promise<Manifest[]>;
  find?: (owner: string, id: string) => Promise<Manifest | null>;
};

export function findNetworkCollector(): string | null {
  const roots = [process.env.GP_HUB_ROOT, process.cwd(), resolve(process.cwd(), "../..")].filter(Boolean) as string[];
  for (const root of roots) {
    const file = resolve(root, "scripts/offline/collect-hub-pi1-operations.mjs");
    if (existsSync(file)) return file;
  }
  return null;
}

/** Fixed child process, no shell, sudo, client arguments, watch, scans or remote peers. */
export async function collectNativeNetworkObservation(): Promise<Report> {
  const collector = findNetworkCollector();
  if (!collector) throw new Error("collector_not_installed");
  const port = Number(process.env.PORT ?? "8080");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("invalid_hub_port");
  return new Promise((accept, reject) => {
    execFile(process.execPath, [collector, "--role", "hub", "--hub-port", String(port)], {
      timeout: 65000, maxBuffer: LIMIT, encoding: "utf8",
    }, (error, stdout) => {
      // Exit 20 means observation only; all other failures remain failures.
      if (error && error.code !== 20) { reject(new Error("native_collection_failed")); return; }
      try { accept(JSON.parse(stdout) as Report); }
      catch { reject(new Error("invalid_native_observation")); }
    });
  });
}

async function persistManifest(owner: string, manifest: Manifest): Promise<Manifest> {
  const saved = await pool.query(
    `INSERT INTO qs_audit_logs(event_type,user_email,method,path,status_code,metadata,created_at)
     VALUES($1,$2,'POST','/platform/network-nucleus',200,$3::jsonb,NOW())
     RETURNING metadata`,
    [EVENT, owner, JSON.stringify(manifest)],
  );
  if (!saved.rows[0]?.metadata) throw new Error("manifest_readback_failed");
  return saved.rows[0].metadata as Manifest;
}
async function readHistory(owner: string): Promise<Manifest[]> {
  const rows = await pool.query(
    `SELECT metadata FROM qs_audit_logs WHERE event_type=$1 AND user_email=$2
     ORDER BY created_at DESC,id DESC LIMIT 20`, [EVENT, owner],
  );
  return rows.rows.map(row => row.metadata as Manifest);
}
async function readManifest(owner: string, id: string): Promise<Manifest | null> {
  const rows = await pool.query(
    `SELECT metadata FROM qs_audit_logs WHERE event_type=$1 AND user_email=$2
     AND metadata->'record'->>'id'=$3 ORDER BY id DESC LIMIT 1`, [EVENT, owner, id],
  );
  return rows.rows[0]?.metadata as Manifest ?? null;
}

/** Offline native-Hub custody. No file bytes/base64 in PostgreSQL or cloud upload. */
export function createNetworkNucleusEvidence(deps: Dependencies = {}) {
  const root = deps.root ?? join(homedir(), ".guardian-posse", "network-nucleus");
  const secret = deps.secret ?? (() => process.env.SESSION_SECRET);
  const collect = deps.collect ?? collectNativeNetworkObservation;
  const persist = deps.persist ?? persistManifest;
  const history = deps.history ?? readHistory;
  const find = deps.find ?? (deps.history
    ? async (owner: string, id: string) => (await history(owner)).find(item => item?.record?.id === id) ?? null
    : readManifest);
  const custody = networkCustodyHistory(root);
  const key = (owner: string) => {
    const current = secret();
    if (!current) throw new Error("evidence_key_unavailable");
    return Buffer.from(hkdfSync("sha256", current, owner, "gp.network-nucleus.custody.v1", 32));
  };
  const path = (owner: string, id: string) => {
    if (!uuid.test(id)) throw new Error("invalid_evidence_id");
    return join(root, hash(owner), `${id}.nc2.enc`);
  };
  const sign = (owner: string, record: NetworkNucleusRecord, custodyKey: Buffer, custodyKeyId?: string) =>
    createHmac("sha256", custodyKey).update(canonical({
      ownerScope: owner, record, ...(custodyKeyId !== undefined ? { custodyKeyId } : {}),
    })).digest("hex");
  const seal = (owner: string, id: string, payload: Buffer, custodyKey: Buffer) => {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", custodyKey, iv);
    cipher.setAAD(Buffer.from(canonical({ owner, id })));
    const encrypted = Buffer.concat([cipher.update(payload), cipher.final()]);
    return Buffer.concat([Buffer.from("GPN1"), iv, cipher.getAuthTag(), encrypted]);
  };
  const unseal = (owner: string, id: string, artifact: Buffer, custodyKey: Buffer) => {
    if (artifact.length < 32 || artifact.subarray(0, 4).toString() !== "GPN1")
      throw new Error("invalid_artifact");
    const decipher = createDecipheriv("aes-256-gcm", custodyKey, artifact.subarray(4, 16));
    decipher.setAAD(Buffer.from(canonical({ owner, id })));
    decipher.setAuthTag(artifact.subarray(16, 32));
    return Buffer.concat([decipher.update(artifact.subarray(32)), decipher.final()]);
  };
  const verify = async (owner: string, manifest: Manifest) => {
    if (!manifest || manifest.ownerScope !== owner || !manifest.record || typeof manifest.mac !== "string" ||
      !/^[a-f0-9]{64}$/.test(manifest.mac)) throw new Error("evidence_scope_or_integrity_failed");
    let candidates: Buffer[];
    if (manifest.custodyKeyId !== undefined) {
      candidates = [await custody.read(owner, manifest.custodyKeyId)];
    } else {
      // Legacy manifests stay byte-for-byte unchanged. Match a retained key,
      // or the original still-active session key; do not try arbitrary keys.
      candidates = await custody.candidates(owner);
      if (secret()) candidates.push(key(owner));
    }
    const custodyKey = candidates.find(candidate => timingSafeEqual(
      Buffer.from(sign(owner, manifest.record, candidate, manifest.custodyKeyId), "hex"),
      Buffer.from(manifest.mac, "hex"),
    ));
    if (!custodyKey)
      throw new Error("evidence_manifest_integrity_failed");
    const record = manifest.record;
    const file = path(owner, record.id);
    const stat = await lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > LIMIT * 3 ||
      (stat.mode & 0o077) !== 0) throw new Error("unsafe_evidence_artifact");
    const artifact = await readFile(file);
    if (artifact.length !== record.retainedBytes || hash(artifact) !== record.artifactSha256)
      throw new Error("evidence_artifact_integrity_failed");
    const payload = unseal(owner, record.id, artifact, custodyKey);
    if (payload.length !== record.codecBytes || hash(payload) !== record.compressedSha256)
      throw new Error("evidence_payload_integrity_failed");
    const restored = nc2DecodeStrict(payload.toString("base64"), { maxOutputBytes: LIMIT });
    if (restored.outputBytes !== record.inputBytes || hash(restored.data) !== record.inputSha256)
      throw new Error("evidence_restoration_failed");
    const report = JSON.parse(restored.data) as Report;
    // Archive legacy material only AFTER full manifest/file/roundtrip proof.
    if (manifest.custodyKeyId === undefined) await custody.retain(owner, custodyKey);
    return { record, report, payload };
  };
  return {
    async capture(owner: string, previousRecordId?: string): Promise<NetworkNucleusRecord> {
      // Check custody key before collecting. No work is represented as retained without readback.
      const custodyKey = key(owner);
      let previous: NetworkNucleusRecord | undefined;
      if (previousRecordId !== undefined) {
        if (!uuid.test(previousRecordId)) throw new Error("invalid_previous_evidence_id");
        const manifest = await find(owner, previousRecordId);
        if (!manifest) throw new Error("previous_evidence_not_found");
        previous = (await verify(owner, manifest)).record;
      }
      const report = await collect();
      if (report.schema !== "gp.hub-pi1.operations-observation.v1" ||
        report.role !== "hub" || report.status !== "OBSERVATION_ONLY" ||
        typeof report.capturedAt !== "string" || !Number.isFinite(Date.parse(report.capturedAt)))
        throw new Error("unsupported_native_observation");
      const original = canonical(report);
      if (Buffer.byteLength(original) > LIMIT) throw new Error("observation_too_large");
      const encoded = nc2Encode(original);
      const payload = Buffer.from(encoded.compressed, "base64");
      const restored = nc2DecodeStrict(encoded.compressed, { maxOutputBytes: LIMIT });
      if (!Buffer.from(restored.data).equals(Buffer.from(original))) throw new Error("roundtrip_failed");
      const custodyKeyId = await custody.retain(owner, custodyKey);
      const id = randomUUID();
      const artifact = seal(owner, id, payload, custodyKey);
      const record: NetworkNucleusRecord = {
        id, observedAt: report.capturedAt, source: "mac-hub-operations-observation",
        codecProfile: "API-host NC2-LZ77 v2", inputBytes: Buffer.byteLength(original),
        codecBytes: payload.length, retainedBytes: artifact.length,
        savedBytes: Buffer.byteLength(original) - payload.length,
        savingsPercent: (1 - payload.length / Buffer.byteLength(original)) * 100,
        inputSha256: hash(original), compressedSha256: hash(payload), artifactSha256: hash(artifact),
        exactBytesVerified: true, custody: "encrypted-local-artifact-and-owner-keyed-audit-manifest",
        sourceSignature: "NOT_PROVIDED", pcmAcceptance: "NOT_ESTABLISHED",
        measurementScope: "Observation-payload bytes only; excludes audit manifest and HTTP/TLS. Not LAN bandwidth or field-service acceptance.",
        ...(previous ? { previousRecordId: previous.id, previousArtifactSha256: previous.artifactSha256 } : {}),
      };
      const folder = join(root, hash(owner));
      for (const dir of [root, folder]) {
        await mkdir(dir, { recursive: true, mode: 0o700 });
        const stat = await lstat(dir);
        if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("unsafe_evidence_directory");
        await chmod(dir, 0o700);
      }
      const handle = await open(path(owner, id), "wx", 0o600);
      try { await handle.writeFile(artifact); await handle.sync(); }
      finally { await handle.close(); }
      const directory = await open(folder, constants.O_RDONLY | constants.O_NOFOLLOW);
      try { await directory.sync(); } finally { await directory.close(); }
      const manifest: Manifest = { ownerScope: owner, record, custodyKeyId, mac: sign(owner, record, custodyKey, custodyKeyId) };
      await verify(owner, manifest);
      // Preserve the encrypted artifact if persistence has an uncertain outcome.
      // A failed request is not retention acceptance; owner-scoped readback can recover a committed record.
      const saved = await persist(owner, manifest);
      await verify(owner, saved);
      if (canonical(saved) !== canonical(manifest)) throw new Error("manifest_readback_failed");
      return record;
    },
    async list(owner: string): Promise<NetworkNucleusRecord[]> {
      const manifests = await history(owner);
      const result: NetworkNucleusRecord[] = [];
      for (const manifest of manifests) result.push((await verify(owner, manifest)).record);
      return result;
    },
    async get(owner: string, id: string) {
      if (!uuid.test(id)) return null;
      const manifest = await find(owner, id);
      return manifest ? verify(owner, manifest) : null;
    },
  };
}
