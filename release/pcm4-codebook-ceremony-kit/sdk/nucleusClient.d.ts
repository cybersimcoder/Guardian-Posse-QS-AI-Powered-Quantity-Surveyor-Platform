import * as crypto from "node:crypto";
import { type EncryptedOfflineEventQueueConfig } from "./offlineEventQueue.js";
/**
 * NucleusClient — sends heartbeats + CRTA receipts to the hosted Nucleus API.
 *
 * Raw data never leaves the VPS. Only:
 *   - Heartbeat events (mode, nodeId, uptime, session stats)
 *   - CRTA chain receipts (sessionId, chainHead, blockCount, compressionRatio)
 * are sent to Nucleus. The compressed payload and sessionKey stay on-node.
 */
export interface NucleusClientConfig {
    nucleusApiUrl: string;
    nodeId: string;
    nodeLabel: string;
    mode: "encoder" | "decoder";
    /** PEM/DER Ed25519 private key. It never leaves this node. */
    privateKey: string | crypto.KeyObject;
    /** Credential ID assigned by an authenticated Hub admin at enrollment. */
    credentialId: string;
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
    nodeId: string;
    nodeLabel: string;
    mode: "encoder" | "decoder";
    ts: string;
    uptimeMs: number;
    sessionsTotal: number;
    blocksTotal: number;
    lastChainHead?: string;
    credentialId: string;
    sequence: number;
    signature: string;
}
export interface ReceiptPayload {
    type: string;
    nodeId: string;
    sessionId: string;
    chainHead: string;
    blockCount: number;
    originalBytes: number;
    compressionRatio?: number;
    chainValid?: boolean;
    failedBlocks?: string[];
    codebookArtifactDigest?: string | null;
    runtimeVersion?: string | null;
    ts: string;
    sourceReceiptId: string;
    credentialId: string;
    sequence: number;
    signature: string;
}
/** Shared wire canonicalization. Do not sign JSON.stringify(payload): signature is excluded. */
export declare function canonicalFieldEvent(eventType: "heartbeat" | "receipt", body: Record<string, unknown>): string;
export declare class NucleusClient {
    private cfg;
    private startMs;
    private sessionsTotal;
    private blocksTotal;
    private lastChainHead?;
    private timer?;
    private heartbeatSequence;
    private receiptSequence;
    private heartbeatTail;
    private receiptTail;
    private stateTail;
    private pendingHeartbeat?;
    private pendingReceipt?;
    private offlineQueue?;
    constructor(cfg: NucleusClientConfig);
    start(): void;
    stop(): void;
    recordSession(blockCount: number, chainHead: string): void;
    private sign;
    private deliver;
    private currentState;
    /** Queue one stream without making a rejected queue poison later deliveries. */
    private queue;
    private commitSequence;
    /** Deliver and commit a journaled event, retaining it on any failure. */
    private replayQueued;
    sendHeartbeat(): Promise<void>;
    sendReceipt(receipt: Omit<ReceiptPayload, "nodeId" | "ts" | "credentialId" | "sequence" | "signature">): Promise<void>;
}
//# sourceMappingURL=nucleusClient.d.ts.map