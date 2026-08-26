import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CODEBOOK_ALGORITHM,
  CODEBOOK_ID,
  buildGcqCodebook,
  sourceDigest,
} from "@guardian-posse/nucleus-sdk";
import { nc2DecodeStrict, nc2Encode } from "./embeddedCodec.js";
import { GovernedNucleusRuntime } from "./governedNucleusRuntime.js";

const originalEnv = { ...process.env };
let tempDir = "";

function writeCodebook(file: string, marker = 0, updateTrustAnchor = true) {
  const source = Buffer.from(`approved governed runtime corpus marker=${marker}`.repeat(20));
  const provenance = {
    mode: "approved-local-corpus" as const,
    sourceManifestDigest: sourceDigest(Buffer.from(`manifest:codebook-${marker}.txt`)),
    sourceFileCount: 1,
    approvalId: "governed-runtime-test-approval",
  };
  const built = buildGcqCodebook(source, provenance);
  fs.writeFileSync(file, JSON.stringify({
    version: "2",
    codebookId: CODEBOOK_ID,
    algorithm: CODEBOOK_ALGORITHM,
    artifactDigest: built.artifactDigest,
    training: built.provenance,
    entries: built.entries,
  }));
  if (updateTrustAnchor) {
    process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST = built.artifactDigest;
  }
  return built.artifactDigest;
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "governed-nucleus-runtime-"));
  process.env.GOVERNED_NUCLEUS_STATE_DIR = path.join(tempDir, "state");
  process.env.GOVERNED_NUCLEUS_ANCHOR_DIR = path.join(tempDir, "anchor");
  process.env.NUCLEUS_CODEBOOK_PATH = path.join(tempDir, "codebook.json");
  delete process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST;
  delete process.env.GOVERNED_NUCLEUS_RTOS_RECORD;
});

afterEach(() => {
  process.env = { ...originalEnv };
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("governed local Nucleus runtime", () => {
  it("provisions a codebook-governance manifest and records an exact verified event chain", () => {
    writeCodebook(process.env.NUCLEUS_CODEBOOK_PATH!);
    const runtime = new GovernedNucleusRuntime();
    const manifest = runtime.provision();

    expect(manifest.codebook.status).toBe("present-verified");
    expect(manifest.codebook.governanceOnly).toBe(true);
    expect(manifest.rtosValidation.onTarget).toBe(false);

    const source = "Telemetry α: pump=p-17; state=nominal. ".repeat(100);
    const result = runtime.execute({
      data: source,
      sessionId: "session-001",
      actionId: "action-001",
      sourceHash: crypto.createHash("sha256").update(source).digest("hex"),
      sourceLabel: "pump telemetry",
    });
    const history = runtime.readEvents(result.runId);
    expect(history.valid).toBe(true);
    expect(history.events.map(event => event.stage)).toEqual([
      "queued",
      "task_started",
      "encode_started",
      "encode_completed",
      "decode_started",
      "decode_completed",
      "verify_passed",
      "epoch_sealed",
    ]);
    expect(history.events.every(event => JSON.stringify(event).includes(source))).toBe(false);
    expect(nc2DecodeStrict(result.compressed).data).toBe(source);
  });

  it("fails closed when a provisioned codebook artifact changes", () => {
    const codebook = process.env.NUCLEUS_CODEBOOK_PATH!;
    writeCodebook(codebook, 0);
    const runtime = new GovernedNucleusRuntime();
    runtime.provision();
    writeCodebook(codebook, 100, false);

    expect(() => runtime.provision()).toThrow("approved artifact digest");
    expect(runtime.status().ready).toBe(false);
  });

  it("rejects a weak 16-item JSON shape and a recomputed digest without the trust anchor", () => {
    const codebook = process.env.NUCLEUS_CODEBOOK_PATH!;
    fs.writeFileSync(codebook, JSON.stringify({
      entries: Array.from({ length: 16 }, (_, index) => ({ index })),
    }));
    process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST = "0".repeat(64);
    expect(() => new GovernedNucleusRuntime().provision()).toThrow("strict v2");

    writeCodebook(codebook, 5, true);
    const approved = process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST;
    writeCodebook(codebook, 6, false);
    process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST = approved;
    expect(() => new GovernedNucleusRuntime().provision()).toThrow("approved artifact digest");
  });

  it("detects a tampered RTOS claim and an event-log rollback", () => {
    const runtime = new GovernedNucleusRuntime();
    const manifest = runtime.provision();
    const manifestPath = path.join(process.env.GOVERNED_NUCLEUS_STATE_DIR!, "governed-compression-manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify({
      ...manifest,
      rtosValidation: { ...manifest.rtosValidation, onTarget: true },
    }));
    expect(runtime.status().ready).toBe(false);

    fs.rmSync(manifestPath);
    runtime.provision();
    const result = runtime.execute({
      data: "repeatable evidence".repeat(20),
      sessionId: "session-rollback-test",
      actionId: "action-rollback-test",
      sourceHash: "abc",
      sourceLabel: "rollback test",
    });
    const eventsPath = path.join(process.env.GOVERNED_NUCLEUS_STATE_DIR!, "governed-compression-events.jsonl");
    const retained = fs.readFileSync(eventsPath, "utf8").trim().split("\n").slice(0, -1).join("\n");
    fs.writeFileSync(eventsPath, `${retained}\n`);
    expect(runtime.readEvents(result.runId).valid).toBe(false);
    fs.rmSync(process.env.GOVERNED_NUCLEUS_STATE_DIR!, { recursive: true, force: true });
    expect(runtime.readEvents(result.runId).valid).toBe(false);
  });

  it("rejects raw-byte passthrough instead of silently changing the codec outcome", () => {
    const runtime = new GovernedNucleusRuntime();
    expect(() => runtime.execute({
      data: "abcdefghijklmnopqrstuvwxyz",
      sessionId: "session-raw-test",
      actionId: "action-raw-test",
      sourceHash: "abc",
      sourceLabel: "incompressible input",
    })).toThrow("raw-byte passthrough");
  });

  it("strictly round-trips empty, Unicode, and large low-repetition input while rejecting malformed tokens", () => {
    for (const source of [
      "",
      "安全なローカル圧縮 — Δοκιμή — مرحبا",
      Array.from({ length: 30_000 }, (_, index) => String.fromCharCode(33 + ((index * 73) % 90))).join(""),
    ]) {
      const encoded = nc2Encode(source);
      expect(nc2DecodeStrict(encoded.compressed, { maxOutputBytes: 256 * 1024 }).data).toBe(source);
    }

    const invalidOffset = Buffer.from([0xfe, 0x00, 0x01, 0x03]).toString("base64");
    expect(() => nc2DecodeStrict(invalidOffset)).toThrow("Invalid NC2 back-reference");
    expect(() => nc2DecodeStrict("not base64!")).toThrow("Invalid NC2 base64 payload");
  });
});