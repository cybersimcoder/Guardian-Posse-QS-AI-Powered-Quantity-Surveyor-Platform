import * as crypto from "node:crypto";
import { mkdir, open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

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
export class FileOfflineEventQueueStore implements OfflineEventQueueStore {
  constructor(private readonly file: string) {}

  async read(): Promise<Buffer | undefined> {
    try { return await readFile(this.file); }
    catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  async writeAtomic(contents: Buffer): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    const temporary = `${this.file}.${crypto.randomUUID()}.tmp`;
    try {
      const handle = await open(temporary, "w", 0o600);
      try { await handle.writeFile(contents); await handle.sync(); }
      finally { await handle.close(); }
      await rename(temporary, this.file);
      // Sync the directory so the rename itself survives a power failure.
      const directory = await open(dirname(this.file), "r");
      try { await directory.sync(); } finally { await directory.close(); }
    } catch (error) {
      await unlink(temporary).catch(() => undefined);
      throw error;
    }
  }
}

export class OfflineEventQueueError extends Error {}
export class OfflineEventQueueIntegrityError extends OfflineEventQueueError {}
export class OfflineEventQueueCapacityError extends OfflineEventQueueError {}

export interface EncryptedOfflineEventQueueConfig {
  /** A dedicated, exactly 32-byte AES-256-GCM key. */
  key: Buffer | Uint8Array;
  keyVersion: string;
  store: OfflineEventQueueStore;
  /** Stable identity metadata that is authenticated along with ciphertext. */
  metadata: Record<string, string>;
  maxEvents?: number;
}

interface QueueState { version: 1; metadata: Record<string, string>; events: OfflineEvent[]; }
interface Envelope { version: 1; keyVersion: string; metadata: Record<string, string>; iv: string; ciphertext: string; tag: string; }

function canonicalMetadata(metadata: Record<string, string>): string {
  return JSON.stringify(Object.fromEntries(Object.entries(metadata).sort(([a], [b]) => a.localeCompare(b))));
}

/**
 * Encrypted persistent FIFO. Every mutation writes a complete authenticated
 * replacement, so an event is retained until the caller explicitly acknowledges it.
 */
export class EncryptedOfflineEventQueue {
  private readonly key: Buffer;
  private readonly maxEvents: number;
  private state?: QueueState;
  private loading?: Promise<void>;
  private writeTail: Promise<void> = Promise.resolve();

  constructor(private readonly cfg: EncryptedOfflineEventQueueConfig) {
    this.key = Buffer.from(cfg.key);
    if (this.key.length !== 32) throw new OfflineEventQueueError("Offline event queue key must be exactly 32 bytes");
    if (!cfg.keyVersion) throw new OfflineEventQueueError("Offline event queue key version is required");
    this.maxEvents = cfg.maxEvents ?? 1_000;
    if (!Number.isSafeInteger(this.maxEvents) || this.maxEvents < 1) throw new OfflineEventQueueError("Offline event queue capacity must be a positive safe integer");
  }

  async next(stream: OfflineEventStream): Promise<OfflineEvent | undefined> {
    await this.writeTail.catch(() => undefined);
    await this.ensureLoaded();
    return this.state!.events.find(event => event.stream === stream);
  }

  async snapshot(stream: OfflineEventStream): Promise<OfflineEvent[]> {
    await this.writeTail.catch(() => undefined);
    await this.ensureLoaded();
    return structuredClone(this.state!.events.filter(event => event.stream === stream));
  }

  async enqueue(event: Omit<OfflineEvent, "id">): Promise<OfflineEvent> {
    return this.mutate(async () => {
      if (this.state!.events.length >= this.maxEvents) throw new OfflineEventQueueCapacityError(`Offline event queue capacity (${this.maxEvents}) exceeded; no event was dropped`);
      const queued: OfflineEvent = { ...event, id: crypto.randomUUID() };
      this.state!.events.push(queued);
      await this.persist();
      return queued;
    });
  }

  async acknowledge(id: string): Promise<void> {
    await this.mutate(async () => {
      const index = this.state!.events.findIndex(event => event.id === id);
      if (index < 0) throw new OfflineEventQueueIntegrityError("Offline event queue acknowledgement references an unknown event");
      this.state!.events.splice(index, 1);
      await this.persist();
    });
  }

  private async mutate<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.writeTail.catch(() => undefined).then(async () => {
      await this.ensureLoaded();
      const previous = structuredClone(this.state!);
      try { return await operation(); }
      catch (error) { this.state = previous; throw error; }
    });
    // Keep serialization alive after a rejected mutation without creating an
    // unobserved rejected tail; the caller still receives the original error.
    this.writeTail = result.then(() => undefined, () => undefined);
    return result;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.state) return;
    this.loading ??= this.load();
    await this.loading;
  }

  private async load(): Promise<void> {
    const contents = await this.cfg.store.read();
    if (!contents) { this.state = { version: 1, metadata: { ...this.cfg.metadata }, events: [] }; return; }
    let envelope: Envelope;
    try { envelope = JSON.parse(contents.toString("utf8")) as Envelope; }
    catch { throw new OfflineEventQueueIntegrityError("Offline event queue is corrupt"); }
    if (envelope.version !== 1 || envelope.keyVersion !== this.cfg.keyVersion || canonicalMetadata(envelope.metadata) !== canonicalMetadata(this.cfg.metadata)) {
      throw new OfflineEventQueueIntegrityError("Offline event queue key version or authenticated metadata does not match");
    }
    try {
      const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, Buffer.from(envelope.iv, "base64"));
      decipher.setAAD(Buffer.from(JSON.stringify({ version: envelope.version, keyVersion: envelope.keyVersion, metadata: envelope.metadata })));
      decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
      const state = JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, "base64")), decipher.final()]).toString("utf8")) as QueueState;
      if (state.version !== 1 || canonicalMetadata(state.metadata) !== canonicalMetadata(this.cfg.metadata) || !Array.isArray(state.events)) throw new Error("invalid state");
      this.state = state;
    } catch {
      throw new OfflineEventQueueIntegrityError("Offline event queue authentication failed");
    }
  }

  private async persist(): Promise<void> {
    const iv = crypto.randomBytes(12);
    const metadata = { ...this.cfg.metadata };
    const aad = Buffer.from(JSON.stringify({ version: 1, keyVersion: this.cfg.keyVersion, metadata }));
    const cipher = crypto.createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(this.state)), cipher.final()]);
    const envelope: Envelope = { version: 1, keyVersion: this.cfg.keyVersion, metadata, iv: iv.toString("base64"), ciphertext: ciphertext.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
    await this.cfg.store.writeAtomic(Buffer.from(JSON.stringify(envelope)));
  }
}