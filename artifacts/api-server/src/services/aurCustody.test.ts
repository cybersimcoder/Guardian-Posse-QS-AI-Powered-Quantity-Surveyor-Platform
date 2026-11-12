import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
const mocks = vi.hoisted(() => ({ query: vi.fn(), capture: vi.fn(), rows: [] as any[] }));
vi.mock("@workspace/db", () => ({ pool: { query: mocks.query } }));
vi.mock("./aurVerification.js", () => ({ captureAurVerificationBundle: mocks.capture }));
import { retainAurCustody, listAurCustody, readOwnedAurCustody, protectedAurBaseline, ownedAurCustodyBaseline } from "./aurCustody.js";
import { readAuditArchiveFile, storeAuditArchiveFile } from "./auditEvidenceFileStore.js";
import { sha256, snapshotDescriptor } from "@workspace/governance-documents/aur-integrity";
let directory: string;
const receipt = { formatVersion: 1, aurSerial: 1, eventType: "data_access", actor: "fixture@example.invalid",
  resourceId: "fixture", actionSummaryHash: sha256("fixture"), outcome: "success", issuedAt: "2026-11-12T12:00:00.000Z",
  keyed: false, aurTag: null, prevAurTag: "0".repeat(64) };
beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "aur-private-custody-"));
  vi.stubEnv("GP_AUTH_MODE", "local"); vi.stubEnv("GP_AUDIT_ARCHIVE_DIR", directory); vi.stubEnv("REPLIT_DEPLOYMENT", "0");
  vi.stubEnv("GP_AUR_MONITOR_BASELINE", "");
  mocks.rows.length = 0;
  mocks.query.mockImplementation(async (text: string, values?: any[]) => {
    if (text.includes("INSERT INTO gp_aur_custody")) {
      const row = { id: values![0], owner_email: values![1], file_ref: JSON.parse(values![2]), snapshot_digest: values![3],
        receipt_count: values![4], created_at: new Date() }; mocks.rows.push(row); return { rows: [row] };
    }
    if (text.includes("WHERE owner_email=$1 AND id=$2")) return { rows: mocks.rows.filter(row => row.owner_email === values![0] && row.id === values![1]) };
    if (text.includes("WHERE owner_email=$1")) return { rows: mocks.rows.filter(row => row.owner_email === values![0]) };
    return { rows: [] };
  });
  mocks.capture.mockResolvedValue({ schema: "gp.aur.verification-bundle.v1", capturedAt: new Date().toISOString(),
    scope: "installation-wide-admin", snapshotDigest: snapshotDescriptor([receipt]).snapshotDigest,
    capture: { complete: true, totalCount: 1 }, receipts: [receipt], events: [] });
});
afterEach(async () => { vi.unstubAllEnvs(); await fs.rm(directory, { recursive: true, force: true }); });
describe("private AUR custody without fabricated independent trust", () => {
  it("retains a complete private bundle, verifies readback, exports a pin manifest and enforces account ownership", async () => {
    const retained = await retainAurCustody("Owner@Example.invalid");
    expect(retained.snapshot).toMatchObject({ receiptCount: 1, storageMode: "hub-local", readbackVerified: true, independentCustodyVerified: false });
    expect((await listAurCustody("owner@example.invalid")).snapshots.length).toBe(1);
    expect((await listAurCustody("other@example.invalid")).snapshots.length).toBe(0);
    expect(JSON.parse((await readOwnedAurCustody("owner@example.invalid", retained.snapshot.id)).toString()).receipts.length).toBe(1);
    expect(await ownedAurCustodyBaseline("owner@example.invalid", retained.snapshot.id)).toEqual(retained.baseline);
    await expect(readOwnedAurCustody("other@example.invalid", retained.snapshot.id)).rejects.toMatchObject({ status: 404 });
    expect(protectedAurBaseline()).toBeNull();
    vi.stubEnv("GP_AUR_MONITOR_BASELINE", JSON.stringify(retained.baseline));
    expect(protectedAurBaseline()?.snapshotDigest).toBe(retained.snapshot.snapshotDigest);
    vi.stubEnv("GP_AUR_MONITOR_BASELINE", '{"private":"not-to-be-printed"');
    expect(() => protectedAurBaseline()).toThrow("configuration is invalid");
  });
  it("rejects altered, linked and non-private local evidence without changing permissions", async () => {
    const retained = await retainAurCustody("owner@example.invalid");
    const ref = retained.baseline.ref, file = path.join(directory, ref.ownerScope, `${ref.id}.json`);
    await fs.chmod(file, 0o644);
    await expect(readAuditArchiveFile(ref)).rejects.toMatchObject({ status: 422 });
    expect((await fs.stat(file)).mode & 0o777).toBe(0o644);
    await fs.chmod(file, 0o600); await fs.link(file, path.join(directory, "alias"));
    await expect(readAuditArchiveFile(ref)).rejects.toMatchObject({ status: 422 });
    await fs.unlink(path.join(directory, "alias"));
    const raw = await fs.readFile(file); raw[0] = 0x20; await fs.writeFile(file, raw);
    await expect(readAuditArchiveFile(ref)).rejects.toMatchObject({ status: 422 });
  });
  it("never overwrites an occupied private object or follows a symlinked archive root", async () => {
    const scope = "a".repeat(64), id = randomUUID();
    await storeAuditArchiveFile(scope, id, Buffer.from("{}"));
    await expect(storeAuditArchiveFile(scope, id, Buffer.from('{"replace":true}'))).rejects.toBeTruthy();
    const outside = path.join(directory, "outside"); await fs.mkdir(outside, { mode: 0o700 });
    const link = path.join(directory, "link"); await fs.symlink(outside, link);
    vi.stubEnv("GP_AUDIT_ARCHIVE_DIR", link);
    await expect(storeAuditArchiveFile("b".repeat(64), randomUUID(), Buffer.from("{}"))).rejects.toMatchObject({ status: 503 });
    expect(await fs.readdir(outside)).toEqual([]);
  });
  it("refuses empty baselines and owner-private storage failures instead of saving a truncated snapshot", async () => {
    mocks.capture.mockResolvedValueOnce({ receipts: [] });
    await expect(retainAurCustody("owner@example.invalid")).rejects.toMatchObject({ status: 409 });
    await fs.chmod(directory, 0o755);
    await expect(retainAurCustody("owner@example.invalid")).rejects.toMatchObject({ status: 503 });
    expect(mocks.rows.length).toBe(0);
  });
});
