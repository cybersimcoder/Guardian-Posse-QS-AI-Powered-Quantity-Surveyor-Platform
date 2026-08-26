import { EventEmitter } from "node:events";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  verifyCodebookArtifactV2,
} from "@guardian-posse/nucleus-sdk";
import { nc2DecodeStrict, nc2Encode } from "./embeddedCodec.js";

export const GOVERNED_NC2_CODEC_ID = "nucleus-embedded-nc2";
export const GOVERNED_NC2_CODEC_VERSION = "2";
const MANIFEST_NAME = "governed-compression-manifest.json";
const EVENTS_NAME = "governed-compression-events.jsonl";

export type GovernedCompressionStage =
  | "queued"
  | "task_started"
  | "encode_started"
  | "encode_completed"
  | "decode_started"
  | "decode_completed"
  | "verify_passed"
  | "task_failed"
  | "epoch_sealed";

export type GovernedCompressionEvent = {
  schema: "governed-compression-event-v1";
  seq: number;
  eventId: string;
  runId: string;
  sessionId: string;
  actionId: string;
  stage: GovernedCompressionStage;
  ts: string;
  details: Record<string, unknown>;
  prevHash: string | null;
  entryHash: string;
};

export type GovernedCompressionManifest = {
  schema: "governed-compression-manifest-v1";
  createdAt: string;
  runtime: {
    id: "nucleus-governed-local-runtime";
    version: "1";
    stateDirectory: string;
  };
  codec: {
    id: typeof GOVERNED_NC2_CODEC_ID;
    version: typeof GOVERNED_NC2_CODEC_VERSION;
    fingerprint: string;
    mode: "lossless";
    implementation: "Nucleus Embedded NC2-LZ77";
    artifactPath: string | null;
    artifactSha256: string | null;
  };
  codebook: {
    status: "absent" | "present-verified";
    path: string | null;
    sha256: string | null;
    artifactDigest: string | null;
    approvedArtifactDigest: string | null;
    sourceDigest: string | null;
    approvalId: string | null;
    governanceOnly: true;
    appliesTo: "future-codebook-mode-only";
    note: string;
  };
  rtosValidation: {
    status: "unavailable" | "recorded-simulator-port";
    mode: "simulator-port";
    onTarget: false;
    artifactPath: string | null;
    artifactSha256: string | null;
  };
};

export class GovernedRuntimeError extends Error {
  constructor(message: string, readonly runId: string) {
    super(message);
    this.name = "GovernedRuntimeError";
  }
}

function sha256(value: string | Buffer): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function workspaceRoot(): string {
  return path.resolve(process.cwd(), "../..");
}

function stateDirectory(): string {
  return path.resolve(
    process.env.GOVERNED_NUCLEUS_STATE_DIR
      ?? process.env.SPIDERCLAW_STATE_DIR
      ?? path.join(workspaceRoot(), ".nucleus", "state"),
  );
}

function anchorDirectory(): string {
  return path.resolve(
    process.env.GOVERNED_NUCLEUS_ANCHOR_DIR
      ?? path.join(workspaceRoot(), ".governed-nucleus-anchor"),
  );
}

function codebookPath(): string {
  return path.resolve(
    process.env.NUCLEUS_CODEBOOK_PATH
      ?? path.join(workspaceRoot(), ".nucleus", "codebook.json"),
  );
}

function rtosRecordPath(): string {
  return path.resolve(
    process.env.GOVERNED_NUCLEUS_RTOS_RECORD
      ?? path.join(workspaceRoot(), "native", "gp-rtos-harness", "build", "gp-rtos-run.json"),
  );
}

function executorArtifact(): { path: string | null; sha256: string | null } {
  const file = path.join(workspaceRoot(), "artifacts", "api-server", "src", "lib", "embeddedCodec.ts");
  if (!fs.existsSync(file)) return { path: null, sha256: null };
  return { path: file, sha256: sha256(fs.readFileSync(file)) };
}

function codecFingerprint(): string {
  return sha256(`${GOVERNED_NC2_CODEC_ID}|${GOVERNED_NC2_CODEC_VERSION}|lossless|strict-v1|${executorArtifact().sha256 ?? "unavailable"}`);
}

export const GOVERNED_NC2_CODEC_FINGERPRINT = codecFingerprint();

function canonicalEventPayload(event: Omit<GovernedCompressionEvent, "entryHash">): string {
  return JSON.stringify({
    schema: event.schema,
    seq: event.seq,
    eventId: event.eventId,
    runId: event.runId,
    sessionId: event.sessionId,
    actionId: event.actionId,
    stage: event.stage,
    ts: event.ts,
    details: event.details,
    prevHash: event.prevHash,
  });
}

function readCodebook(): GovernedCompressionManifest["codebook"] {
  const file = codebookPath();
  if (!fs.existsSync(file)) {
    return {
      status: "absent",
      path: null,
      sha256: null,
      artifactDigest: null,
      approvedArtifactDigest: null,
      sourceDigest: null,
      approvalId: null,
      governanceOnly: true,
      appliesTo: "future-codebook-mode-only",
      note: "No codebook artifact is installed. Lossless NC2 remains available because it does not transform bytes through the GCQ codebook path.",
    };
  }

  const content = fs.readFileSync(file);
  let parsed: unknown;
  try {
    parsed = JSON.parse(content.toString("utf8"));
  } catch {
    throw new Error("Configured codebook is not valid JSON");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Configured codebook does not have the required v2 object shape");
  }
  const approvedArtifactDigest = process.env.NUCLEUS_CODEBOOK_APPROVED_DIGEST?.trim().toLowerCase();
  if (!approvedArtifactDigest || !/^[a-f0-9]{64}$/.test(approvedArtifactDigest)) {
    throw new Error("Configured codebook requires NUCLEUS_CODEBOOK_APPROVED_DIGEST as its trust anchor");
  }
  const verified = verifyCodebookArtifactV2(parsed, approvedArtifactDigest);

  return {
    status: "present-verified",
    path: file,
    sha256: sha256(content),
    artifactDigest: verified.artifactDigest,
    approvedArtifactDigest,
    sourceDigest: verified.provenance.sourceDigest,
    approvalId: verified.provenance.approvalId,
    governanceOnly: true,
    appliesTo: "future-codebook-mode-only",
    note: "The artifact is fingerprinted for governance provenance. It is not applied to the lossless NC2 byte stream; the codebook-driven Full path remains unavailable for arbitrary lossless data.",
  };
}

function readRtosValidation(): GovernedCompressionManifest["rtosValidation"] {
  const file = rtosRecordPath();
  if (!fs.existsSync(file)) {
    return {
      status: "unavailable",
      mode: "simulator-port",
      onTarget: false,
      artifactPath: null,
      artifactSha256: null,
    };
  }
  const content = fs.readFileSync(file);
  try {
    const parsed = JSON.parse(content.toString("utf8")) as {
      harness?: string;
      codec?: string;
      scheduler?: string;
      receipts?: { roundtripValid?: boolean }[];
      summary?: { result?: string };
    };
    if (
      parsed.harness !== "gp-rtos-native"
      || parsed.codec !== "NC2-LZ77"
      || !/FreeRTOS.*POSIX/i.test(parsed.scheduler ?? "")
      || parsed.summary?.result !== "PASS"
      || !Array.isArray(parsed.receipts)
      || parsed.receipts.length === 0
      || !parsed.receipts.every(receipt => receipt.roundtripValid === true)
    ) {
      throw new Error("not a passing simulator record");
    }
  } catch {
    return {
      status: "unavailable",
      mode: "simulator-port",
      onTarget: false,
      artifactPath: null,
      artifactSha256: null,
    };
  }
  return {
    status: "recorded-simulator-port",
    mode: "simulator-port",
    onTarget: false,
    artifactPath: file,
    artifactSha256: sha256(content),
  };
}

export class GovernedNucleusRuntime extends EventEmitter {
  private manifestPath(): string {
    return path.join(stateDirectory(), MANIFEST_NAME);
  }

  private eventsPath(): string {
    return path.join(stateDirectory(), EVENTS_NAME);
  }

  private headPath(): string {
    return path.join(anchorDirectory(), "governed-compression-chain-head.json");
  }

  private keyPath(): string {
    return path.join(anchorDirectory(), "governed-compression-chain.key");
  }

  private localChainKey(): Buffer {
    if (!fs.existsSync(this.keyPath())) {
      fs.writeFileSync(this.keyPath(), crypto.randomBytes(32), { mode: 0o600 });
    }
    const key = fs.readFileSync(this.keyPath());
    if (key.byteLength !== 32) throw new Error("Governed compression event-chain key is invalid");
    return key;
  }

  private headSeal(seq: number, entryHash: string): string {
    return crypto.createHmac("sha256", this.localChainKey()).update(`${seq}|${entryHash}`).digest("hex");
  }

  private readHead(): { seq: number; entryHash: string; seal: string } | null {
    if (!fs.existsSync(this.headPath())) return null;
    try {
      const head = JSON.parse(fs.readFileSync(this.headPath(), "utf8")) as { seq?: unknown; entryHash?: unknown; seal?: unknown };
      if (
        !Number.isSafeInteger(head.seq)
        || typeof head.entryHash !== "string"
        || typeof head.seal !== "string"
        || head.seal !== this.headSeal(head.seq as number, head.entryHash)
      ) {
        throw new Error("invalid local chain head");
      }
      return head as { seq: number; entryHash: string; seal: string };
    } catch {
      throw new Error("Governed compression event-chain head integrity check failed");
    }
  }

  private writeHead(event: GovernedCompressionEvent): void {
    const head = {
      seq: event.seq,
      entryHash: event.entryHash,
      seal: this.headSeal(event.seq, event.entryHash),
    };
    const temporary = `${this.headPath()}.tmp-${process.pid}`;
    fs.writeFileSync(temporary, `${JSON.stringify(head)}\n`, { mode: 0o600 });
    fs.renameSync(temporary, this.headPath());
  }

  provision(): GovernedCompressionManifest {
    const stateDir = stateDirectory();
    fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(anchorDirectory(), { recursive: true, mode: 0o700 });
    const artifact = executorArtifact();
    const expected: GovernedCompressionManifest = {
      schema: "governed-compression-manifest-v1",
      createdAt: new Date().toISOString(),
      runtime: {
        id: "nucleus-governed-local-runtime",
        version: "1",
        stateDirectory: stateDir,
      },
      codec: {
        id: GOVERNED_NC2_CODEC_ID,
        version: GOVERNED_NC2_CODEC_VERSION,
        fingerprint: codecFingerprint(),
        mode: "lossless",
        implementation: "Nucleus Embedded NC2-LZ77",
        artifactPath: artifact.path,
        artifactSha256: artifact.sha256,
      },
      codebook: readCodebook(),
      rtosValidation: readRtosValidation(),
    };

    if (!fs.existsSync(this.manifestPath())) {
      fs.writeFileSync(this.manifestPath(), `${JSON.stringify(expected, null, 2)}\n`, { mode: 0o600 });
      return expected;
    }

    const existing = this.readManifest();
    if (
      existing.codec.id !== expected.codec.id
      || existing.codec.version !== expected.codec.version
      || existing.codec.fingerprint !== expected.codec.fingerprint
      || existing.codec.artifactSha256 !== expected.codec.artifactSha256
      || existing.codebook.sha256 !== expected.codebook.sha256
      || existing.codebook.status !== expected.codebook.status
      || existing.codebook.artifactDigest !== expected.codebook.artifactDigest
      || existing.codebook.approvedArtifactDigest !== expected.codebook.approvedArtifactDigest
      || existing.rtosValidation.status !== expected.rtosValidation.status
      || existing.rtosValidation.artifactSha256 !== expected.rtosValidation.artifactSha256
      || existing.rtosValidation.onTarget !== false
    ) {
      throw new Error("Governed compression manifest is stale or does not match the installed codec/codebook artifact. Re-provision the local runtime before compressing data.");
    }
    return existing;
  }

  readManifest(): GovernedCompressionManifest {
    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(this.manifestPath(), "utf8"));
    } catch {
      throw new Error("Governed compression manifest is unreadable");
    }
    const candidate = parsed as Partial<GovernedCompressionManifest>;
    const artifact = executorArtifact();
    const codebook = readCodebook();
    const rtosValidation = readRtosValidation();
    if (
      candidate.schema !== "governed-compression-manifest-v1"
      || candidate.codec?.id !== GOVERNED_NC2_CODEC_ID
      || candidate.codec?.version !== GOVERNED_NC2_CODEC_VERSION
      || candidate.codec?.fingerprint !== codecFingerprint()
      || candidate.codec?.mode !== "lossless"
      || candidate.codec?.artifactSha256 !== artifact.sha256
      || candidate.codebook?.status !== codebook.status
      || candidate.codebook?.sha256 !== codebook.sha256
      || candidate.codebook?.artifactDigest !== codebook.artifactDigest
      || candidate.codebook?.approvedArtifactDigest !== codebook.approvedArtifactDigest
      || candidate.codebook?.sourceDigest !== codebook.sourceDigest
      || candidate.codebook?.approvalId !== codebook.approvalId
      || candidate.codebook?.governanceOnly !== true
      || candidate.codebook?.appliesTo !== "future-codebook-mode-only"
      || candidate.rtosValidation?.status !== rtosValidation.status
      || candidate.rtosValidation?.artifactSha256 !== rtosValidation.artifactSha256
      || candidate.rtosValidation?.mode !== "simulator-port"
      || candidate.rtosValidation?.onTarget !== false
    ) {
      throw new Error("Governed compression manifest is invalid for this runtime");
    }
    return candidate as GovernedCompressionManifest;
  }

  status(): {
    ready: boolean;
    manifest: GovernedCompressionManifest | null;
    eventIntegrity: { valid: boolean; count: number; head: string | null };
    error?: string;
  } {
    try {
      const manifest = this.provision();
      const events = this.readEvents();
      return {
        ready: true,
        manifest,
        eventIntegrity: {
          valid: events.valid,
          count: events.events.length,
          head: events.events.at(-1)?.entryHash ?? null,
        },
      };
    } catch (error) {
      return {
        ready: false,
        manifest: null,
        eventIntegrity: { valid: false, count: 0, head: null },
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  readEvents(runId?: string, afterSeq = 0, sessionId?: string): {
    valid: boolean;
    events: GovernedCompressionEvent[];
  } {
    if (!fs.existsSync(this.eventsPath())) {
      return { valid: !this.readHead(), events: [] };
    }
    const lines = fs.readFileSync(this.eventsPath(), "utf8").split("\n").filter(Boolean);
    const events: GovernedCompressionEvent[] = [];
    let valid = true;
    let prior: string | null = null;
    for (const line of lines) {
      try {
        const event = JSON.parse(line) as GovernedCompressionEvent;
        const { entryHash: _entryHash, ...unsigned } = event;
        const calculated = sha256(canonicalEventPayload(unsigned));
        if (
          event.schema !== "governed-compression-event-v1"
          || event.prevHash !== prior
          || event.entryHash !== calculated
        ) {
          valid = false;
        }
        prior = event.entryHash;
        if (
          (!runId || event.runId === runId)
          && (!sessionId || event.sessionId === sessionId)
          && event.seq > afterSeq
        ) events.push(event);
      } catch {
        valid = false;
      }
    }
    const head = this.readHead();
    const allFinalHash = prior;
    const allFinalSeq = lines.length ? (() => {
      try { return (JSON.parse(lines.at(-1)!) as GovernedCompressionEvent).seq; } catch { return -1; }
    })() : 0;
    if ((head && (head.entryHash !== allFinalHash || head.seq !== allFinalSeq)) || (!head && lines.length > 0)) {
      valid = false;
    }
    return { valid, events };
  }

  private record(
    runId: string,
    sessionId: string,
    actionId: string,
    stage: GovernedCompressionStage,
    details: Record<string, unknown>,
  ): GovernedCompressionEvent {
    const state = this.readEvents();
    if (!state.valid) {
      throw new Error("Governed compression event log integrity check failed");
    }
    const allEvents = this.readEvents(undefined, 0).events;
    const event: Omit<GovernedCompressionEvent, "entryHash"> = {
      schema: "governed-compression-event-v1",
      seq: (allEvents.at(-1)?.seq ?? 0) + 1,
      eventId: crypto.randomUUID(),
      runId,
      sessionId,
      actionId,
      stage,
      ts: new Date().toISOString(),
      details,
      prevHash: allEvents.at(-1)?.entryHash ?? null,
    };
    const completed: GovernedCompressionEvent = {
      ...event,
      entryHash: sha256(canonicalEventPayload(event)),
    };
    fs.appendFileSync(this.eventsPath(), `${JSON.stringify(completed)}\n`, { mode: 0o600 });
    this.writeHead(completed);
    this.emit("event", completed);
    return completed;
  }

  execute(input: {
    data: string;
    sessionId: string;
    actionId: string;
    sourceHash: string;
    sourceLabel: string;
  }): {
    runId: string;
    manifest: GovernedCompressionManifest;
    compressed: string;
    originalBytes: number;
    compressedBytes: number;
    compressionFactor: number;
    compressedHash: string;
    events: GovernedCompressionEvent[];
  } {
    const manifest = this.provision();
    const runId = crypto.randomUUID();
    const baseDetails = {
      sourceLabel: input.sourceLabel.slice(0, 120),
      sourceHash: input.sourceHash,
      sourceBytes: Buffer.byteLength(input.data, "utf8"),
      codec: manifest.codec,
      codebook: {
        status: manifest.codebook.status,
        sha256: manifest.codebook.sha256,
        governanceOnly: true,
      },
      execution: {
        executor: "node-local-nc2",
        rtosTask: "pcm-encode",
        rtosRole: "scheduling-metadata-and-simulator-validation-only",
        onTarget: false,
      },
    };
    const events: GovernedCompressionEvent[] = [];
    try {
      events.push(this.record(runId, input.sessionId, input.actionId, "queued", baseDetails));
      events.push(this.record(runId, input.sessionId, input.actionId, "task_started", baseDetails));
      events.push(this.record(runId, input.sessionId, input.actionId, "encode_started", baseDetails));
      const encoded = nc2Encode(input.data);
      if (encoded.strategy !== "packed") {
        throw new Error("NC2 packing would expand this input; raw-byte passthrough is not an approved governed execution mode");
      }
      const compressedHash = sha256(encoded.compressed);
      events.push(this.record(runId, input.sessionId, input.actionId, "encode_completed", {
        ...baseDetails,
        originalBytes: encoded.originalBytes,
        compressedBytes: encoded.compressedBytes,
        compressedHash,
      }));
      events.push(this.record(runId, input.sessionId, input.actionId, "decode_started", {
        ...baseDetails,
        compressedHash,
      }));
      const restored = nc2DecodeStrict(encoded.compressed, { maxOutputBytes: 256 * 1024 });
      events.push(this.record(runId, input.sessionId, input.actionId, "decode_completed", {
        ...baseDetails,
        restoredBytes: restored.outputBytes,
        compressedHash,
      }));
      if (restored.data !== input.data) {
        throw new Error("Lossless round-trip verification failed");
      }
      const compressionFactor = encoded.compressedBytes
        ? +(encoded.originalBytes / encoded.compressedBytes).toFixed(4)
        : 0;
      events.push(this.record(runId, input.sessionId, input.actionId, "verify_passed", {
        ...baseDetails,
        compressedHash,
        originalBytes: encoded.originalBytes,
        compressedBytes: encoded.compressedBytes,
        compressionFactor,
        roundTripVerified: true,
      }));
      events.push(this.record(runId, input.sessionId, input.actionId, "epoch_sealed", {
        ...baseDetails,
        compressedHash,
        terminal: "executed",
      }));
      return {
        runId,
        manifest,
        compressed: encoded.compressed,
        originalBytes: encoded.originalBytes,
        compressedBytes: encoded.compressedBytes,
        compressionFactor,
        compressedHash,
        events,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        this.record(runId, input.sessionId, input.actionId, "task_failed", {
          ...baseDetails,
          error: message,
          terminal: "failed",
        });
      } catch {
        // Preserve the original executor error. A broken evidence log is surfaced
        // by the status endpoint and causes later operations to fail closed.
      }
      throw new GovernedRuntimeError(message, runId);
    }
  }
}

export const governedNucleusRuntime = new GovernedNucleusRuntime();