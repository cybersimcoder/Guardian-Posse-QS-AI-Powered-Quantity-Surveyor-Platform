export type OfflineEventStream = "heartbeat" | "receipt";
export interface OfflineEvent {
    id: string;
    stream: OfflineEventStream;
    path: string;
    /** The already-signed wire payload. It is never regenerated during replay. */
    payload: Record<string, unknown>;
}
export interface OfflineEventQueueStore {
    read(): Promise<Buffer | undefined>;
    writeAtomic(contents: Buffer): Promise<void>;
}
/** A small, injectable filesystem store with fsync + rename durability semantics. */
export declare class FileOfflineEventQueueStore implements OfflineEventQueueStore {
    private readonly file;
    constructor(file: string);
    read(): Promise<Buffer | undefined>;
    writeAtomic(contents: Buffer): Promise<void>;
}
export declare class OfflineEventQueueError extends Error {
}
export declare class OfflineEventQueueIntegrityError extends OfflineEventQueueError {
}
export declare class OfflineEventQueueCapacityError extends OfflineEventQueueError {
}
export interface EncryptedOfflineEventQueueConfig {
    /** A dedicated, exactly 32-byte AES-256-GCM key. */
    key: Buffer | Uint8Array;
    keyVersion: string;
    store: OfflineEventQueueStore;
    /** Stable identity metadata that is authenticated along with ciphertext. */
    metadata: Record<string, string>;
    maxEvents?: number;
}
/**
 * Encrypted persistent FIFO. Every mutation writes a complete authenticated
 * replacement, so an event is retained until the caller explicitly acknowledges it.
 */
export declare class EncryptedOfflineEventQueue {
    private readonly cfg;
    private readonly key;
    private readonly maxEvents;
    private state?;
    private loading?;
    private writeTail;
    constructor(cfg: EncryptedOfflineEventQueueConfig);
    next(stream: OfflineEventStream): Promise<OfflineEvent | undefined>;
    enqueue(event: Omit<OfflineEvent, "id">): Promise<OfflineEvent>;
    acknowledge(id: string): Promise<void>;
    private mutate;
    private ensureLoaded;
    private load;
    private persist;
}
//# sourceMappingURL=offlineEventQueue.d.ts.map