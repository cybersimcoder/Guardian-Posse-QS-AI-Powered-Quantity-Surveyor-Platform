import * as crypto from "node:crypto";
import {
  EncryptedOfflineEventQueue,
  type EncryptedOfflineEventQueueConfig,
  type OfflineEvent,
} from "./offlineEventQueue.js";
/**
 * NucleusClient — sends heartbeats + CRTA receipts to the hosted Nucleus API.
 *
 * Raw data never leaves the VPS. Only:
 *   - Heartbeat events (mode, nodeId, uptime, session stats)
 *   - CRTA chain receipts (sessionId, chainHead, blockCount, compressionRatio)
 * are sent to Nucleus. The compressed payload and sessionKey stay on-node.
 */

export interface NucleusClientConfig {
  nucleusApiUrl:       string;     // e.g. https://your-server.replit.app/api-server
  nodeId:              string;
  nodeLabel:           string;
  mode:                "encoder" | "decoder";
  /** PEM/DER Ed25519 private key. It never leaves this node. */
  privateKey:          string | crypto.KeyObject;
  /** Credential ID assigned by an authenticated Hub admin at enrollment. */
  credentialId:        string;
  heartbeatIntervalMs: number;
  /** Persist these durable counters locally and supply them on process restart. */
  initialHeartbeatSequence?: number;
  initialReceiptSequence?: number;
  /** Called after Hub success, before the sequence is considered committed locally. */
  sequenceStateStore?: {
    commit(state: NucleusSequenceState): void | Promise<void>;
  };
  /** Receives asynchronous heartbeat delivery failures started by start(). */
  onDeliveryError?: (error: Error) => void;
  /**
   * Durable encrypted event journal. Supplying this is required for delivery
   * across process loss; its key must be distinct from credentials and session
   * keys. Metadata is bound to this node and cannot be overridden.
   */
  offlineEventQueue?: Omit<EncryptedOfflineEventQueueConfig, "metadata">;
}

export interface NucleusSequenceState {
  version: 1;
  nodeId: string;
  credentialId: string;
  heartbeatSequence: number;
  receiptSequence: number;
}

export interface HeartbeatPayload {
  nodeId:          string;
  nodeLabel:       string;
  mode:            "encoder" | "decoder";
  ts:              string;
  uptimeMs:        number;
  sessionsTotal:   number;
  blocksTotal:     number;
  lastChainHead?:  string;
  credentialId:    string;
  sequence:        number;
  signature:       string;
}

export interface ReceiptPayload {
  type:             string;   // "ENCODER-CRTA" | "DECODER-VERIFY"
  nodeId:           string;
  sessionId:        string;
  chainHead:        string;
  blockCount:       number;
  originalBytes:    number;
  compressionRatio?: number;
  chainValid?:      boolean;
  failedBlocks?:    string[];
  codebookArtifactDigest?: string | null;
  runtimeVersion?:     string | null;
  ts:               string;
  sourceReceiptId:  string;
  credentialId:     string;
  sequence:         number;
  signature:        string;
}

/** Shared wire canonicalization. Do not sign JSON.stringify(payload): signature is excluded. */
export function canonicalFieldEvent(eventType: "heartbeat" | "receipt", body: Record<string, unknown>): string {
  const text = (value: unknown) => typeof value === "string" ? value : "";
  return JSON.stringify(eventType === "heartbeat"
    ? { eventType, nodeId: text(body.nodeId), credentialId: text(body.credentialId), sequence: body.sequence, ts: text(body.ts), nodeLabel: text(body.nodeLabel), mode: text(body.mode), uptimeMs: body.uptimeMs, sessionsTotal: body.sessionsTotal, blocksTotal: body.blocksTotal, lastChainHead: body.lastChainHead ?? null }
    : { eventType, nodeId: text(body.nodeId), credentialId: text(body.credentialId), sequence: body.sequence, ts: text(body.ts), type: text(body.type), sourceReceiptId: text(body.sourceReceiptId), sessionId: text(body.sessionId), chainHead: text(body.chainHead), blockCount: body.blockCount, originalBytes: body.originalBytes, compressionRatio: body.compressionRatio ?? null, chainValid: body.chainValid ?? null, failedBlocks: body.failedBlocks ?? null, codebookArtifactDigest: body.codebookArtifactDigest ?? null, ...(body.runtimeVersion == null ? {} : { runtimeVersion: text(body.runtimeVersion) }) });
}

export class NucleusClient {
  private cfg: NucleusClientConfig;
  private startMs: number;
  private sessionsTotal  = 0;
  private blocksTotal    = 0;
  private lastChainHead?: string;
  private timer?: ReturnType<typeof setInterval>;
  private heartbeatSequence: number;
  private receiptSequence: number;
  private heartbeatTail: Promise<void> = Promise.resolve();
  private receiptTail: Promise<void> = Promise.resolve();
  private stateTail: Promise<void> = Promise.resolve();
  private pendingHeartbeat?: HeartbeatPayload;
  private pendingReceipt?: ReceiptPayload;
  private offlineQueue?: EncryptedOfflineEventQueue;

  constructor(cfg: NucleusClientConfig) {
    this.cfg     = cfg;
    this.startMs = Date.now();
    if (!Number.isSafeInteger(cfg.initialHeartbeatSequence ?? 0) || (cfg.initialHeartbeatSequence ?? 0) < 0 ||
        !Number.isSafeInteger(cfg.initialReceiptSequence ?? 0) || (cfg.initialReceiptSequence ?? 0) < 0) {
      throw new Error("Initial Nucleus sequences must be non-negative safe integers");
    }
    this.heartbeatSequence = cfg.initialHeartbeatSequence ?? 0;
    this.receiptSequence = cfg.initialReceiptSequence ?? 0;
    if (cfg.offlineEventQueue) {
      this.offlineQueue = new EncryptedOfflineEventQueue({
        ...cfg.offlineEventQueue,
        metadata: { nodeId: cfg.nodeId, credentialId: cfg.credentialId },
      });
    }
  }

  start(): void {
    if (this.timer) return;
    void this.sendHeartbeat().catch(error => this.cfg.onDeliveryError?.(error));
    this.timer = setInterval(() => { void this.sendHeartbeat().catch(error => this.cfg.onDeliveryError?.(error)); }, this.cfg.heartbeatIntervalMs);
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = undefined; }
  }

  recordSession(blockCount: number, chainHead: string): void {
    this.sessionsTotal += 1;
    this.blocksTotal   += blockCount;
    this.lastChainHead  = chainHead;
  }

  private sign(eventType: "heartbeat" | "receipt", payload: Record<string, unknown>): string {
    return crypto.sign(null, Buffer.from(canonicalFieldEvent(eventType, payload)), this.cfg.privateKey).toString("base64");
  }
  private async deliver(path: string, payload: Record<string, unknown>): Promise<void> {
    let response: Response;
    try {
      response = await fetch(`${this.cfg.nucleusApiUrl}${path}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(8_000),
      });
    } catch (cause) { throw new Error(`Nucleus delivery failed: ${cause instanceof Error ? cause.message : String(cause)}`); }
    if (!response.ok) throw new Error(`Nucleus delivery rejected (${response.status}): ${await response.text()}`);
  }

  private currentState(heartbeatSequence = this.heartbeatSequence, receiptSequence = this.receiptSequence): NucleusSequenceState {
    return { version: 1, nodeId: this.cfg.nodeId, credentialId: this.cfg.credentialId, heartbeatSequence, receiptSequence };
  }

  /** Queue one stream without making a rejected queue poison later deliveries. */
  private queue(stream: "heartbeat" | "receipt", task: () => Promise<void>): Promise<void> {
    const tail = stream === "heartbeat" ? this.heartbeatTail : this.receiptTail;
    const result = tail.catch(() => undefined).then(task);
    if (stream === "heartbeat") this.heartbeatTail = result;
    else this.receiptTail = result;
    return result;
  }

  private commitSequence(stream: "heartbeat" | "receipt", sequence: number): Promise<void> {
    const commit = async () => {
      const heartbeatSequence = stream === "heartbeat" ? sequence : this.heartbeatSequence;
      const receiptSequence = stream === "receipt" ? sequence : this.receiptSequence;
      await this.cfg.sequenceStateStore?.commit(this.currentState(heartbeatSequence, receiptSequence));
      if (stream === "heartbeat") this.heartbeatSequence = sequence;
      else this.receiptSequence = sequence;
    };
    const result = this.stateTail.catch(() => undefined).then(commit);
    this.stateTail = result;
    return result;
  }

  /** Deliver and commit a journaled event, retaining it on any failure. */
  private async replayQueued(event: OfflineEvent): Promise<void> {
    await this.deliver(event.path, event.payload);
    await this.commitSequence(event.stream, Number(event.payload.sequence));
    await this.offlineQueue!.acknowledge(event.id);
  }

  async sendHeartbeat(): Promise<void> {
    return this.queue("heartbeat", async () => {
    const queued = await this.offlineQueue?.next("heartbeat");
    if (queued) {
      await this.replayQueued(queued);
      return;
    }
    if (this.pendingHeartbeat) {
      await this.deliver("/api/nucleus/field/heartbeat", this.pendingHeartbeat as unknown as Record<string, unknown>);
      await this.commitSequence("heartbeat", this.pendingHeartbeat.sequence);
      this.pendingHeartbeat = undefined;
      return;
    }
    const unsigned = {
      nodeId:         this.cfg.nodeId,
      nodeLabel:      this.cfg.nodeLabel,
      mode:           this.cfg.mode,
      ts:             new Date().toISOString(),
      uptimeMs:       Date.now() - this.startMs,
      sessionsTotal:  this.sessionsTotal,
      blocksTotal:    this.blocksTotal,
      lastChainHead:  this.lastChainHead,
    };
    const sequence = this.heartbeatSequence + 1;
    const payload: HeartbeatPayload = { ...unsigned, credentialId: this.cfg.credentialId, sequence, signature: "" };
    payload.signature = this.sign("heartbeat", payload as unknown as Record<string, unknown>);
    if (this.offlineQueue) {
      const event = await this.offlineQueue.enqueue({ stream: "heartbeat", path: "/api/nucleus/field/heartbeat", payload: payload as unknown as Record<string, unknown> });
      await this.replayQueued(event);
      return;
    }
    this.pendingHeartbeat = payload;
    await this.deliver("/api/nucleus/field/heartbeat", payload as unknown as Record<string, unknown>);
    await this.commitSequence("heartbeat", sequence);
    this.pendingHeartbeat = undefined;
    });
  }

  async sendReceipt(receipt: Omit<ReceiptPayload, "nodeId" | "ts" | "credentialId" | "sequence" | "signature">): Promise<void> {
    return this.queue("receipt", async () => {
    const queued = await this.offlineQueue?.next("receipt");
    if (queued) {
      const queuedSourceReceiptId = String(queued.payload.sourceReceiptId);
      await this.replayQueued(queued);
      if (queuedSourceReceiptId === receipt.sourceReceiptId) return;
    }
    if (this.pendingReceipt) {
      const pendingSourceReceiptId = this.pendingReceipt.sourceReceiptId;
      await this.deliver("/api/nucleus/field/receipt", this.pendingReceipt as unknown as Record<string, unknown>);
      await this.commitSequence("receipt", this.pendingReceipt.sequence);
      this.pendingReceipt = undefined;
      if (pendingSourceReceiptId === receipt.sourceReceiptId) return;
    }
    const sequence = this.receiptSequence + 1;
    const payload: ReceiptPayload = { ...receipt, nodeId: this.cfg.nodeId, ts: new Date().toISOString(), credentialId: this.cfg.credentialId, sequence, signature: "" };
    payload.signature = this.sign("receipt", payload as unknown as Record<string, unknown>);
    if (this.offlineQueue) {
      const event = await this.offlineQueue.enqueue({ stream: "receipt", path: "/api/nucleus/field/receipt", payload: payload as unknown as Record<string, unknown> });
      await this.replayQueued(event);
      return;
    }
    this.pendingReceipt = payload;
    await this.deliver("/api/nucleus/field/receipt", payload as unknown as Record<string, unknown>);
    await this.commitSequence("receipt", sequence);
    this.pendingReceipt = undefined;
    });
  }
}
