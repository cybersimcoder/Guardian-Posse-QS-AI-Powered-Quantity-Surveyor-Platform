import * as crypto from "node:crypto";
import type { OfflineEventQueueStore, OfflineEventStream } from "./offlineEventQueue.js";
import { canonicalFieldEvent } from "./fieldEventWire.js";

export interface TelemetryMirrorConfig {
  destination: string;
  key: Buffer | Uint8Array;
  store: OfflineEventQueueStore;
  maxEvents?: number;
  timeoutMs?: number;
}
export interface MirrorIdentity {
  nodeId: string;
  credentialId: string;
  privateKey: string | crypto.KeyObject;
}
type Stream = OfflineEventStream;
type Counters = Record<Stream, number>;
type Event = { stream: Stream; payload: Record<string, unknown> };
type Binding = { destination: string; nodeId: string; credentialId: string };
type State = {
  version: 1; binding: Binding; issued: Counters; accepted: Counters;
  lastAcknowledgedAt: string | null; events: Event[];
};
export type MirrorStatus = {
  destination: string; state: "idle" | "queued" | "accepted" | "delivery-error" | "persistence-error";
  queuedEvents: number; accepted: Counters; issued: Counters; lastAcknowledgedAt: string | null;
  errorCode: string | null; acceptance: "receiver-acknowledgement-only";
};

/** Exact HTTPS receiver base, never a URL containing credentials or redirect parameters. */
export function mirrorDestination(value: string): string {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      !url.hostname || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    throw Error("Mirror requires an explicit HTTPS receiver without credentials, query or fragment");
  return url.href.replace(/\/+$/, "");
}

/**
 * One additional receiver, with its own destination-bound encrypted journal.
 * Issued counters, pending exact signatures and accepted counters commit together.
 * It never alters the primary receiver's identity, queue or acknowledgement.
 */
export class TelemetryMirror {
  private readonly key: Buffer;
  private readonly publicKey: crypto.KeyObject;
  private readonly binding: Binding;
  private readonly capacity: number;
  private state?: State;
  private tail: Promise<unknown> = Promise.resolve();
  private flight?: Promise<void>;
  private controller = new AbortController();
  private errorCode: string | null = null;

  constructor(private readonly cfg: TelemetryMirrorConfig, private readonly identity: MirrorIdentity) {
    this.key = Buffer.from(cfg.key);
    this.publicKey = crypto.createPublicKey(identity.privateKey);
    this.binding = { destination: mirrorDestination(cfg.destination), nodeId: identity.nodeId, credentialId: identity.credentialId };
    this.capacity = cfg.maxEvents ?? 1000;
    if (this.key.length !== 32 || !identity.nodeId || !identity.credentialId ||
        this.publicKey.asymmetricKeyType !== "ed25519" ||
        !Number.isSafeInteger(this.capacity) || this.capacity < 1 || this.capacity > 10000 ||
        !Number.isSafeInteger(cfg.timeoutMs ?? 5000) || (cfg.timeoutMs ?? 5000) < 1 || (cfg.timeoutMs ?? 5000) > 8000)
      throw Error("Invalid mirror identity, encryption key, capacity or timeout");
  }

  /** Explicit preparation only: refuses an occupied store; makes no network call. */
  async initialize(start?: Partial<Counters>): Promise<void> {
    await this.serial(async () => {
      if (await this.cfg.store.read()) throw Error("Refusing to overwrite an existing mirror journal");
      const base = { heartbeat: start?.heartbeat ?? 0, receipt: start?.receipt ?? 0 };
      const state: State = { version: 1, binding: this.binding,
        issued: { ...base }, accepted: { ...base },
        lastAcknowledgedAt: null, events: [] };
      await this.persist(state);
      this.state = state;
    });
  }

  async open(): Promise<void> { await this.serial(() => this.load()); }

  async enqueue(stream: Stream, input: Record<string, unknown>): Promise<void> {
    if (this.controller.signal.aborted) throw Error("Mirror publisher is closed");
    const allowed = stream === "heartbeat"
      ? ["nodeLabel", "mode", "uptimeMs", "sessionsTotal", "blocksTotal", "lastChainHead"]
      : ["type", "sourceReceiptId", "sessionId", "chainHead", "blockCount", "originalBytes",
          "compressionRatio", "chainValid", "failedBlocks", "codebookArtifactDigest", "runtimeVersion"];
    if (Object.keys(input).some(key => !allowed.includes(key))) throw Error("Only field telemetry metadata may be mirrored");
    const numbers = stream === "heartbeat" ? ["uptimeMs", "sessionsTotal", "blocksTotal"] : ["blockCount", "originalBytes"];
    if (numbers.some(key => !Number.isSafeInteger(input[key]) || Number(input[key]) < 0) ||
        (stream === "heartbeat" ? !["encoder", "decoder"].includes(String(input.mode)) || typeof input.nodeLabel !== "string" :
          !["ENCODER-CRTA", "DECODER-VERIFY"].includes(String(input.type)) ||
          typeof input.sourceReceiptId !== "string" || !input.sourceReceiptId ||
          typeof input.sessionId !== "string" || typeof input.chainHead !== "string"))
      throw Error("Invalid field telemetry metadata");
    await this.serial(async () => {
      await this.load();
      const next = structuredClone(this.state!);
      // Retrying a pending source receipt must not create a second mirror event.
      const prior = stream === "receipt" ? next.events.find(event =>
        event.stream === stream && event.payload.sourceReceiptId === input.sourceReceiptId) : undefined;
      if (prior) {
        const comparable = { ...input, nodeId: this.identity.nodeId, credentialId: this.identity.credentialId,
          ts: prior.payload.ts, sequence: prior.payload.sequence };
        if (canonicalFieldEvent(stream, comparable) !== canonicalFieldEvent(stream, prior.payload))
          throw Error("Mirror source receipt identifier reused with different content");
        return;
      }
      if (next.events.length >= this.capacity) throw Error("Mirror capacity exceeded; no retained event was dropped");
      const sequence = next.issued[stream] + 1;
      if (!Number.isSafeInteger(sequence)) throw Error("Mirror sequence exhausted");
      const payload = { ...input, nodeId: this.identity.nodeId, credentialId: this.identity.credentialId,
        ts: new Date().toISOString(), sequence, signature: "" };
      payload.signature = crypto.sign(null, Buffer.from(canonicalFieldEvent(stream, payload)), this.identity.privateKey).toString("base64");
      next.issued[stream] = sequence;
      next.events.push({ stream, payload });
      await this.persist(next);
      this.state = next;
    }).catch(error => { this.errorCode = "mirror_persistence_failed"; throw error; });
  }

  /** Bounded retry, independent of primary delivery. No unhandled background rejection. */
  kick(): void { if (!this.controller.signal.aborted) void this.flush().catch(() => {}); }

  async flush(): Promise<void> {
    if (this.flight) return this.flight;
    if (this.controller.signal.aborted) return;
    const run = async () => {
      try { await this.open(); }
      catch (error) { this.errorCode = "mirror_persistence_failed"; throw error; }
      await Promise.all((["heartbeat", "receipt"] as const).map(stream => this.drain(stream)));
      if (!this.state?.events.length && this.errorCode !== "mirror_persistence_failed") this.errorCode = null;
    };
    this.flight = run().finally(() => { this.flight = undefined; });
    return this.flight;
  }

  async close(): Promise<void> {
    this.controller.abort();
    await this.flight?.catch(() => {});
    await this.tail.catch(() => {});
  }

  status(): MirrorStatus {
    return {
      destination: this.binding.destination,
      state: this.errorCode === "mirror_persistence_failed" ? "persistence-error" :
        this.errorCode ? "delivery-error" : this.state?.events.length ? "queued" :
          this.state?.lastAcknowledgedAt ? "accepted" : "idle",
      queuedEvents: this.state?.events.length ?? 0,
      accepted: { ...(this.state?.accepted ?? { heartbeat: 0, receipt: 0 }) },
      issued: { ...(this.state?.issued ?? { heartbeat: 0, receipt: 0 }) },
      lastAcknowledgedAt: this.state?.lastAcknowledgedAt ?? null,
      errorCode: this.errorCode, acceptance: "receiver-acknowledgement-only",
    };
  }

  private async drain(stream: Stream): Promise<void> {
    for (let i = 0; i < 16 && !this.controller.signal.aborted; i++) {
      const event = await this.serial(async () => {
        await this.load();
        return structuredClone(this.state!.events.find(row => row.stream === stream));
      });
      if (!event) return;
      try {
        const signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(this.cfg.timeoutMs ?? 5000)]);
        const response = await fetch(`${this.binding.destination}/api/nucleus/field/${stream}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(event.payload), redirect: "error", signal,
        });
        if (!response.ok) { this.deliveryError(`mirror_http_${response.status}`); await response.body?.cancel(); return; }
        if (!response.headers.get("content-type")?.includes("application/json")) {
          await response.body?.cancel(); this.deliveryError("mirror_ack_invalid"); return;
        }
        // The receiver's small acknowledgement is not an unlimited export.
        const reader = response.body?.getReader();
        if (!reader) { this.deliveryError("mirror_ack_invalid"); return; }
        const chunks: Uint8Array[] = [];
        let size = 0;
        try {
          while (true) {
            const part = await reader.read();
            if (part.done) break;
            size += part.value.byteLength;
            if (size > 8192) throw Error("Acknowledgement exceeds limit");
            chunks.push(part.value);
          }
        } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
        const ack = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (ack?.ok !== true || !(ack.idempotentReplay === true
          ? ack.sequence === event.payload.sequence || (stream === "receipt" && typeof ack.receiptId === "string")
          : stream === "heartbeat" ? typeof ack.acknowledged === "string" && Number.isFinite(Date.parse(ack.acknowledged)) :
            typeof ack.receiptId === "string" && ack.nodeSignatureVerification === "verified_ed25519")) {
          this.deliveryError("mirror_ack_invalid"); return;
        }
        await this.serial(async () => {
          const next = structuredClone(this.state!);
          const index = next.events.findIndex(row => row.stream === stream && row.payload.sequence === event.payload.sequence);
          if (index < 0 || next.accepted[stream] + 1 !== event.payload.sequence) throw Error("Mirror acknowledgement sequence mismatch");
          next.accepted[stream] = Number(event.payload.sequence);
          next.events.splice(index, 1);
          next.lastAcknowledgedAt = new Date().toISOString();
          await this.persist(next);
          this.state = next;
        }).catch(error => { this.errorCode = "mirror_persistence_failed"; throw error; });
      } catch {
        this.deliveryError("mirror_transport_or_ack_failed");
        return;
      }
    }
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.tail.catch(() => {}).then(work);
    this.tail = result;
    return result;
  }

  private deliveryError(code: string): void {
    if (this.errorCode !== "mirror_persistence_failed") this.errorCode = code;
  }

  private async load(): Promise<void> {
    if (this.state) return;
    const bytes = await this.cfg.store.read();
    if (!bytes || bytes.length > 32 * 1024 * 1024) throw Error("Mirror journal missing or oversized; explicit preparation required");
    try {
      const envelope = JSON.parse(bytes.toString("utf8"));
      const aad = JSON.stringify({ version: 1, binding: this.binding });
      if (envelope.version !== 1 || JSON.stringify(envelope.binding) !== JSON.stringify(this.binding)) throw Error();
      const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, Buffer.from(envelope.iv, "base64"));
      decipher.setAAD(Buffer.from(aad));
      decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
      const state: State = JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, "base64")), decipher.final()]).toString("utf8"));
      if (state.version !== 1 || JSON.stringify(state.binding) !== JSON.stringify(this.binding) ||
          !Array.isArray(state.events) || state.events.length > this.capacity) throw Error();
      for (const stream of ["heartbeat", "receipt"] as const) {
        if (!Number.isSafeInteger(state.issued[stream]) || !Number.isSafeInteger(state.accepted[stream]) ||
            state.accepted[stream] < 0 || state.issued[stream] < state.accepted[stream]) throw Error();
        let sequence = state.accepted[stream];
        for (const event of state.events.filter(row => row.stream === stream)) {
          const p = event.payload;
          if (p.sequence !== ++sequence || p.nodeId !== this.binding.nodeId || p.credentialId !== this.binding.credentialId ||
              !crypto.verify(null, Buffer.from(canonicalFieldEvent(stream, p)), this.publicKey, Buffer.from(String(p.signature), "base64"))) throw Error();
        }
        if (sequence !== state.issued[stream]) throw Error();
      }
      if (state.events.some(row => row.stream !== "heartbeat" && row.stream !== "receipt")) throw Error();
      this.state = state;
    } catch { throw Error("Mirror journal binding, integrity or continuity check failed"); }
  }

  private async persist(state: State): Promise<void> {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(Buffer.from(JSON.stringify({ version: 1, binding: this.binding })));
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(state)), cipher.final()]);
    await this.cfg.store.writeAtomic(Buffer.from(JSON.stringify({ version: 1, binding: this.binding,
      iv: iv.toString("base64"), ciphertext: ciphertext.toString("base64"), tag: cipher.getAuthTag().toString("base64") })));
  }
}
