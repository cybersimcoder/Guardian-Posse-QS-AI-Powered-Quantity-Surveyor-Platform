import { Storage } from "@google-cloud/storage";
import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { MAX_BYTES, ensure } from "./model.js";

export interface DocumentObjects {
  upload(key: string, size: number): Promise<{ uploadUrl: string; expiresAt: string; headers: Record<string, string> }>;
  read(key: string, generation?: string): Promise<{ bytes: Buffer; generation: string }>;
  delete(key: string): Promise<void>;
  restore?(key: string, bytes: Buffer): Promise<string>;
}
// Deliberately NOT the Replit sidecar adapter. Dedicated Google deployment uses
// its own ADC service identity and explicitly selected private bucket.
export function googleDocumentObjects(bucketName: string, projectId: string): DocumentObjects & {
  verifyBoundary(projectNumber: string, location: string): Promise<void>;
} {
  ensure(/^[a-z0-9][a-z0-9._-]{2,220}$/.test(bucketName), 503, "invalid_document_bucket");
  const bucket = new Storage({ projectId }).bucket(bucketName);
  return {
    async verifyBoundary(projectNumber, location) {
      const [meta] = await bucket.getMetadata();
      ensure(String(meta.projectNumber) === projectNumber && meta.location?.toLowerCase() === location.toLowerCase() &&
        meta.iamConfiguration?.publicAccessPrevention === "enforced" &&
        meta.iamConfiguration?.uniformBucketLevelAccess?.enabled === true,
      503, "document_storage_boundary_not_verified");
    },
    async upload(key, size) {
      const expires = Date.now() + 5 * 60_000;
      const [uploadUrl] = await bucket.file(key).getSignedUrl({
        version: "v4", action: "write", expires, contentType: "application/octet-stream",
        extensionHeaders: { "x-goog-if-generation-match": "0", "content-length": String(size) },
      });
      return { uploadUrl, expiresAt: new Date(expires).toISOString(),
        headers: { "Content-Type": "application/octet-stream", "x-goog-if-generation-match": "0" } };
    },
    async read(key, generation) {
      const source = bucket.file(key, generation ? { generation } : undefined);
      const [meta] = await source.getMetadata();
      ensure(Number(meta.size) > 0 && Number(meta.size) <= MAX_BYTES && meta.generation, 409, "object_size_invalid");
      // Pin the generation before reading. Cap the stream independently of metadata.
      const pinned = bucket.file(key, { generation: String(meta.generation) });
      const bytes: Buffer[] = [];
      let total = 0;
      for await (const chunk of pinned.createReadStream({ validation: "crc32c" })) {
        total += chunk.length;
        ensure(total <= MAX_BYTES, 409, "object_too_large");
        bytes.push(Buffer.from(chunk));
      }
      return { bytes: Buffer.concat(bytes), generation: String(meta.generation) };
    },
    async delete(key) {
      // Includes all noncurrent versions; an object name is never reused.
      const [versions] = await bucket.getFiles({ prefix: key, versions: true, autoPaginate: false, maxResults: 100 });
      const exact = versions.filter(file => file.name === key);
      ensure(versions.length < 100, 503, "object_cleanup_requires_operator");
      for (const file of exact) await file.delete({ ignoreNotFound: true });
    },
    async restore(key, bytes) {
      const file = bucket.file(key);
      await file.save(bytes, { resumable: false, contentType: "application/octet-stream",
        preconditionOpts: { ifGenerationMatch: 0 }, validation: "crc32c" });
      const [meta] = await file.getMetadata();
      ensure(meta.generation, 503, "restored_generation_missing");
      return String(meta.generation);
    },
  };
}
export type MalwareScanner = (bytes: Buffer) => Promise<"clean" | "infected">;
export const clamScanner: MalwareScanner = async bytes => {
  const definitions = await Promise.all(["/var/lib/clamav/daily.cvd", "/var/lib/clamav/daily.cld"]
    .map(file => stat(file).catch(() => null)));
  ensure(definitions.some(s => s?.isFile() && s.mtimeMs <= Date.now() + 60000 &&
    Date.now() - s.mtimeMs < 48 * 3600000), 503, "malware_definitions_unavailable_or_stale");
  return new Promise((resolve, reject) => {
  // Fixed executable and args; no document-controlled shell strings or paths.
  // freshclam freshness must also pass the target operations acceptance.
  const child = spawn("/usr/bin/clamscan", ["--no-summary", "--stdout", "-"], {
    stdio: ["pipe", "ignore", "ignore"], timeout: 30_000, env: { PATH: "/usr/bin:/bin" },
  });
  child.once("error", reject);
  child.stdin.on("error", () => { /* exit/error below determines scan result */ });
  child.once("close", (code, signal) => {
    if (signal || code !== 0 && code !== 1) reject(new Error("malware_scanner_unavailable"));
    else resolve(code === 0 ? "clean" : "infected");
  });
  child.stdin.end(bytes);
  });
};
