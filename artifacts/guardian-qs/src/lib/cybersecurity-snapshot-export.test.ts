import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash, webcrypto } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { canonicalPublicSnapshot, verifySnapshotExport } from "./cybersecurity-snapshot-core.mjs";
import { offlineSnapshotVerifier, prepareSnapshotExport, snapshotExportFilename } from "./cybersecurity-snapshot-export";
import { bindSnapshot, exportFixture, snapshotFixture } from "./__fixtures__/cybersecurity-snapshot";

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
afterEach(() => vi.unstubAllGlobals());

describe("public cybersecurity snapshot integrity", () => {
  it("canonicalizes sorted keys, nested arrays and UTF-8 without changing array order", () => {
    expect(canonicalPublicSnapshot({ z: [{ z: "漢字", a: "é" }, null], a: false }))
      .toBe('{"a":false,"z":[{"a":"é","z":"漢字"},null]}');
  });
  it("verifies the complete snapshot and selected cybersecurity membership", async () => {
    const doc = exportFixture();
    const result = await verifySnapshotExport(doc, sha256);
    expect(result.event.id).toBe(doc.selectedEventId);
    expect(result.digest).toBe(doc.snapshot.projection.digest);
  });
  it("rejects altered public observation bytes", async () => {
    const doc = exportFixture();
    doc.snapshot.events[0].decision = "HTTP 200";
    await expect(verifySnapshotExport(doc, sha256)).rejects.toThrow("checksum mismatch");
  });
  it("rejects a missing selected observation even when the snapshot checksum is valid", async () => {
    const doc = exportFixture(); doc.selectedEventId = "missing";
    await expect(verifySnapshotExport(doc, sha256)).rejects.toThrow("observation is missing");
  });
  it("rejects duplicate event IDs even with a recomputed checksum", async () => {
    const doc = exportFixture(); doc.snapshot.events.push({ ...doc.snapshot.events[0] });
    bindSnapshot(doc.snapshot);
    await expect(verifySnapshotExport(doc, sha256)).rejects.toThrow("duplicate observation");
  });
  it("rejects non-cybersecurity selection", async () => {
    const doc = exportFixture(); doc.snapshot.events[0].kind = "governance"; bindSnapshot(doc.snapshot);
    await expect(verifySnapshotExport(doc, sha256)).rejects.toThrow("observation is missing");
  });
  it.each(["snapshot", "event", "runtime", "source", "projection", "wrapper"])("rejects undeclared fields in %s", async target => {
    const doc = exportFixture();
    const records: Record<string, object> = {
      snapshot: doc.snapshot, event: doc.snapshot.events[0], runtime: doc.snapshot.runtime,
      source: doc.snapshot.sources[0], projection: doc.snapshot.projection, wrapper: doc,
    };
    Object.assign(records[target], { privatePayload: "must-not-export" });
    bindSnapshot(doc.snapshot);
    await expect(verifySnapshotExport(doc, sha256)).rejects.toThrow("public metadata fields");
  });
  it("rejects incomplete metadata and non-finite runtime figures", async () => {
    const incomplete = exportFixture();
    delete (incomplete.snapshot.events[0] as Partial<typeof incomplete.snapshot.events[0]>).receipt;
    await expect(verifySnapshotExport(incomplete, sha256)).rejects.toThrow("public metadata fields");
    const nonfinite = exportFixture(); nonfinite.snapshot.runtime.memoryMiB = Infinity;
    await expect(verifySnapshotExport(nonfinite, sha256)).rejects.toThrow("metadata number");
  });
  it("verifies archived snapshots without declaring current security status", async () => {
    const doc = exportFixture(); doc.snapshot = snapshotFixture("2020-01-01T00:00:00.000Z");
    const result = await verifySnapshotExport(doc, sha256);
    expect(result.snapshot.generatedAt).toBe("2020-01-01T00:00:00.000Z");
    expect(result).not.toHaveProperty("mitigated");
  });
  it("prepares exact frozen JSON and safe filenames using real Web Crypto", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const snapshot = snapshotFixture();
    const file = await prepareSnapshotExport(snapshot, snapshot.events[0].id);
    expect(JSON.parse(file.json).snapshot).toEqual(snapshot);
    expect(file.filename).toBe("gp-cybersecurity-fixture-event-1.json");
    expect(snapshotExportFilename("../../bad/path")).not.toMatch(/[\\/]/);
  });
  it("blocks browser export if the checksum fails or secure hashing is unavailable", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const snapshot = snapshotFixture(); snapshot.runtime.memoryMiB++;
    await expect(prepareSnapshotExport(snapshot, snapshot.events[0].id)).rejects.toThrow("checksum mismatch");
    vi.stubGlobal("crypto", {});
    await expect(prepareSnapshotExport(snapshotFixture(), "fixture-event-1")).rejects.toThrow("Secure browser hashing");
  });
});

describe("downloaded standalone offline verifier", () => {
  it("preserves approved response metadata in browser and offline exports while rejecting private nested fields", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const doc = exportFixture();
    const at = doc.snapshot.generatedAt;
    doc.snapshot.events[0].response = {
      id: "550e8400-e29b-41d4-a716-446655440000", action: "access_revoked", state: "verified_mitigated",
      proposedAt: at, approvedAt: at, actionAt: at, evidenceId: "550e8400-e29b-41d4-a716-446655440001",
      evidenceRecordedAt: at, reviewedAt: at, validUntil: at, mitigationAt: at,
      assurance: "Independent human attestation, not public verification of evidence bytes",
    };
    bindSnapshot(doc.snapshot);
    const prepared = await prepareSnapshotExport(doc.snapshot, doc.selectedEventId);
    expect(JSON.parse(prepared.json).snapshot.events[0].response).toEqual(doc.snapshot.events[0].response);
    const root = mkdtempSync(path.join(tmpdir(), "gp-response-snapshot-"));
    try {
      const script = path.join(root, "verify.mjs"), file = path.join(root, "response.json");
      writeFileSync(script, offlineSnapshotVerifier); writeFileSync(file, prepared.json);
      const valid = spawnSync(process.execPath, [script, file], { encoding: "utf8", timeout: 10000 });
      expect(valid.status).toBe(0);
      expect(JSON.parse(valid.stdout).assurance).toContain("Not proof of publisher identity");
      Object.assign(doc.snapshot.events[0].response, { ownerEmail: "private@example.test", evidenceSha256: "a".repeat(64) });
      bindSnapshot(doc.snapshot);
      await expect(prepareSnapshotExport(doc.snapshot, doc.selectedEventId)).rejects.toThrow("public metadata fields");
      writeFileSync(file, JSON.stringify(doc));
      expect(spawnSync(process.execPath, [script, file], { encoding: "utf8", timeout: 10000 }).status).toBe(1);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  it("runs its exact delivered bytes and rejects altered, missing, malformed and oversized exports", () => {
    const root = mkdtempSync(path.join(tmpdir(), "gp-public-snapshot-"));
    try {
      const script = path.join(root, "verify-cybersecurity-snapshot.mjs");
      const file = path.join(root, "snapshot.json");
      writeFileSync(script, offlineSnapshotVerifier);
      const run = () => spawnSync(process.execPath, [script, file], { encoding: "utf8", timeout: 10000 });
      const doc = exportFixture(); doc.snapshot = snapshotFixture("2020-01-01T00:00:00.000Z");
      writeFileSync(file, JSON.stringify(doc));
      const valid = run();
      expect(valid.status).toBe(0);
      const summary = JSON.parse(valid.stdout);
      expect(summary.status).toBe("CHECKSUM_AND_EVENT_MEMBERSHIP_VERIFIED");
      expect(summary.assurance).toContain("Not proof of publisher identity");
      expect(summary.freshness).toContain("No freshness claim");
      doc.snapshot.events[0].decision = "tampered";
      writeFileSync(file, JSON.stringify(doc));
      expect(run().status).toBe(1);
      const missing = exportFixture(); missing.selectedEventId = "missing";
      writeFileSync(file, JSON.stringify(missing));
      expect(run().status).toBe(1);
      writeFileSync(file, "{bad json");
      expect(run().status).toBe(1);
      writeFileSync(file, " ".repeat(1024 * 1024 + 1));
      expect(run().status).toBe(1);
      rmSync(file);
      const absent = run();
      expect(absent.status).toBe(1);
      expect(absent.stderr).toContain("VERIFICATION_FAILED");
      expect(absent.stderr).not.toContain(root);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
});
