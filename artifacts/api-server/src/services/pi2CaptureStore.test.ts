import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const storageState = vi.hoisted(() => ({
  objects: new Map<string, { bytes: Buffer; generation: string }>(),
  operations: [] as string[],
  failSave: false,
}));

const databaseState = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
}));

vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn(async (query: string, values: unknown[] = []) => {
      if (query.includes("CREATE TABLE IF NOT EXISTS")) return { rows: [] };
      if (query.startsWith("SELECT")) {
        const found = databaseState.rows.filter((row) => {
          if (query.includes(" AND id = $2")) {
            return row.owner_id === values[0] && row.id === values[1];
          }
          if (values.length === 1) return row.owner_id === values[0];
          return row.owner_id === values[0] && row.node_id === values[1] &&
            row.campaign_id === values[2] && row.receipt_hash === values[3];
        });
        return { rows: found };
      }
      if (query.startsWith("INSERT")) {
        storageState.operations.push("metadata-insert");
        const [id, owner_id, node_id, campaign_id, filename, object_path,
          object_generation, local_path, sha256, size_bytes, receipt_hash, storage_mode] = values;
        const existing = databaseState.rows.find((row) =>
          row.owner_id === owner_id && row.node_id === node_id &&
          row.campaign_id === campaign_id && row.receipt_hash === receipt_hash);
        if (existing) return { rows: [] };
        if (storage_mode === "app-storage" && storageState.objects.size === 0) {
          throw new Error("metadata attempted before durable storage");
        }
        const row = {
          id, owner_id, node_id, campaign_id, filename, object_path,
          object_generation, local_path, sha256, size_bytes, receipt_hash,
          storage_mode, created_at: new Date("2026-01-01T00:00:00.000Z"),
        };
        databaseState.rows.push(row);
        return { rows: [row] };
      }
      throw new Error(`Unexpected database query: ${query}`);
    }),
  },
}));

vi.mock("../lib/objectStorage.js", () => ({
  objectStorageClient: {
    bucket: (bucketName: string) => ({
      file: (objectName: string, options?: { generation?: number }) => {
        const key = `${bucketName}/${objectName}`;
        return {
          save: async (bytes: Buffer) => {
            storageState.operations.push("object-save");
            if (storageState.failSave) throw new Error("fixture object storage unavailable");
            if (storageState.objects.has(key)) throw Object.assign(new Error("already exists"), { code: 412 });
            storageState.objects.set(key, { bytes: Buffer.from(bytes), generation: "1234567890123456" });
          },
          getMetadata: async () => {
            const entry = storageState.objects.get(key);
            if (!entry) throw new Error("object missing");
            return [{ generation: entry.generation, size: String(entry.bytes.length) }];
          },
          download: async () => {
            const entry = storageState.objects.get(key);
            if (!entry || (options?.generation && options.generation.toString() !== entry.generation)) {
              throw new Error("exact generation missing");
            }
            storageState.operations.push("object-download");
            return [Buffer.from(entry.bytes)];
          },
        };
      },
    }),
  },
  ObjectStorageService: class {
    getPrivateObjectDir() {
      const value = process.env.PRIVATE_OBJECT_DIR;
      if (!value) throw new Error("PRIVATE_OBJECT_DIR not set");
      return value;
    }
  },
}));

const localPcapDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi2-capture-store-"));
process.env.PCAP_DIR = localPcapDir;
const {
  ensurePi2CaptureStoreTable,
  getPi2Capture,
  listPi2Captures,
  savePi2Capture,
} = await import("./pi2CaptureStore.js");

const bytes = Buffer.from("pcap fixture bytes");
const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
const receiptHash = "a".repeat(64);
const captureInput = {
  ownerId: "clerk:customer-a",
  nodeId: "node-a",
  campaignId: "campaign-a",
  filename: "network.pcap",
  bytes,
  sha256,
  receiptHash,
};

describe("Pi2 private capture storage", () => {
  beforeEach(async () => {
    storageState.objects.clear();
    storageState.operations.length = 0;
    storageState.failSave = false;
    databaseState.rows.length = 0;
    process.env.PCAP_STORAGE_MODE = "app-storage";
    process.env.PRIVATE_OBJECT_DIR = "/fixture-private-bucket/user-objects";
    delete process.env.REPLIT_DEPLOYMENT;
    await ensurePi2CaptureStoreTable();
  });

  afterEach(() => {
    delete process.env.PCAP_STORAGE_MODE;
    delete process.env.PRIVATE_OBJECT_DIR;
    delete process.env.REPLIT_DEPLOYMENT;
  });

  it("supports explicit offline Hub-local storage without claiming cloud durability", async () => {
    process.env.PCAP_STORAGE_MODE = "hub-local-filesystem";
    delete process.env.PRIVATE_OBJECT_DIR;
    const capture = await savePi2Capture(captureInput);
    expect(capture.storageMode).toBe("hub-local-filesystem");
    const storedPath = path.join(localPcapDir, `${capture.id}-${captureInput.filename}`);
    expect(fs.readFileSync(storedPath)).toEqual(bytes);
    const downloaded = await getPi2Capture("clerk:customer-a", capture.id);
    expect(downloaded?.bytes.equals(bytes)).toBe(true);
    expect(storageState.operations).not.toContain("object-save");
    expect(storageState.operations).not.toContain("object-download");
  });

  it("verifies App Storage bytes and generation before inserting owner-scoped metadata", async () => {
    const capture = await savePi2Capture(captureInput);
    expect(capture.storageMode).toBe("app-storage");
    expect(capture.ownerId).toBe("clerk:customer-a");
    expect(capture.sha256).toBe(sha256);
    expect(storageState.operations.indexOf("object-save")).toBeLessThan(
      storageState.operations.indexOf("metadata-insert"),
    );
    expect(storageState.operations.indexOf("object-download")).toBeLessThan(
      storageState.operations.indexOf("metadata-insert"),
    );

    const result = await getPi2Capture("clerk:customer-a", capture.id);
    expect(result?.bytes.equals(bytes)).toBe(true);
    expect(result?.capture.sizeBytes).toBe(bytes.length);
    expect(await getPi2Capture("clerk:customer-b", capture.id)).toBeNull();
    expect(await listPi2Captures("clerk:customer-b")).toEqual([]);
    expect((await listPi2Captures("clerk:customer-a")).map((item) => item.id)).toEqual([capture.id]);
  });

  it("is immutable and idempotent for the same signed receipt", async () => {
    const first = await savePi2Capture(captureInput);
    const saveCount = storageState.operations.filter((entry) => entry === "object-save").length;
    const retry = await savePi2Capture(captureInput);
    expect(retry.id).toBe(first.id);
    expect(storageState.operations.filter((entry) => entry === "object-save")).toHaveLength(saveCount);
    await expect(savePi2Capture({ ...captureInput, bytes: Buffer.from("different bytes") })).rejects.toThrow(
      /SHA-256 does not match/,
    );
  });

  it("fails closed when App Storage is unavailable and creates no metadata", async () => {
    storageState.failSave = true;
    await expect(savePi2Capture(captureInput)).rejects.toThrow(/storage unavailable/);
    expect(databaseState.rows).toHaveLength(0);
    expect(storageState.operations).not.toContain("metadata-insert");
  });

  it("rejects hosted local-disk fallback when private App Storage is unconfigured", async () => {
    process.env.REPLIT_DEPLOYMENT = "1";
    process.env.PCAP_STORAGE_MODE = "hub-local-filesystem";
    await expect(savePi2Capture(captureInput)).rejects.toThrow(/not permitted in hosted production/);
    expect(databaseState.rows).toHaveLength(0);
  });

  it("rechecks full digest and size on each generation-pinned download", async () => {
    const capture = await savePi2Capture(captureInput);
    const object = [...storageState.objects.entries()][0]!;
    storageState.objects.set(object[0], { ...object[1], bytes: Buffer.from("tampered bytes") });
    await expect(getPi2Capture("clerk:customer-a", capture.id)).rejects.toThrow(/size or SHA-256 verification/);
  });
});