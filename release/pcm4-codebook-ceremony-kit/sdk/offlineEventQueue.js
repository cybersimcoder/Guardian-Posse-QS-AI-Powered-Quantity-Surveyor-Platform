import * as crypto from "node:crypto";
import { mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";
/** A small, injectable filesystem store with fsync + rename durability semantics. */
export class FileOfflineEventQueueStore {
    file;
    constructor(file) {
        this.file = file;
    }
    async read() {
        try {
            return await readFile(this.file);
        }
        catch (error) {
            if (error.code === "ENOENT")
                return undefined;
            throw error;
        }
    }
    async writeAtomic(contents) {
        await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
        const temporary = `${this.file}.${crypto.randomUUID()}.tmp`;
        try {
            const handle = await open(temporary, "w", 0o600);
            try {
                await handle.writeFile(contents);
                await handle.sync();
            }
            finally {
                await handle.close();
            }
            await rename(temporary, this.file);
            // Sync the directory so the rename itself survives a power failure.
            const directory = await open(dirname(this.file), "r");
            try {
                await directory.sync();
            }
            finally {
                await directory.close();
            }
        }
        catch (error) {
            await unlink(temporary).catch(() => undefined);
            throw error;
        }
    }
}
export class OfflineEventQueueError extends Error {
}
export class OfflineEventQueueIntegrityError extends OfflineEventQueueError {
}
export class OfflineEventQueueCapacityError extends OfflineEventQueueError {
}
function canonicalMetadata(metadata) {
    return JSON.stringify(Object.fromEntries(Object.entries(metadata).sort(([a], [b]) => a.localeCompare(b))));
}
/**
 * Encrypted persistent FIFO. Every mutation writes a complete authenticated
 * replacement, so an event is retained until the caller explicitly acknowledges it.
 */
export class EncryptedOfflineEventQueue {
    cfg;
    key;
    maxEvents;
    state;
    loading;
    writeTail = Promise.resolve();
    constructor(cfg) {
        this.cfg = cfg;
        this.key = Buffer.from(cfg.key);
        if (this.key.length !== 32)
            throw new OfflineEventQueueError("Offline event queue key must be exactly 32 bytes");
        if (!cfg.keyVersion)
            throw new OfflineEventQueueError("Offline event queue key version is required");
        this.maxEvents = cfg.maxEvents ?? 1_000;
        if (!Number.isSafeInteger(this.maxEvents) || this.maxEvents < 1)
            throw new OfflineEventQueueError("Offline event queue capacity must be a positive safe integer");
    }
    async next(stream) {
        await this.writeTail.catch(() => undefined);
        await this.ensureLoaded();
        return this.state.events.find(event => event.stream === stream);
    }
    async enqueue(event) {
        return this.mutate(async () => {
            if (this.state.events.length >= this.maxEvents)
                throw new OfflineEventQueueCapacityError(`Offline event queue capacity (${this.maxEvents}) exceeded; no event was dropped`);
            const queued = { ...event, id: crypto.randomUUID() };
            this.state.events.push(queued);
            await this.persist();
            return queued;
        });
    }
    async acknowledge(id) {
        await this.mutate(async () => {
            const index = this.state.events.findIndex(event => event.id === id);
            if (index < 0)
                throw new OfflineEventQueueIntegrityError("Offline event queue acknowledgement references an unknown event");
            this.state.events.splice(index, 1);
            await this.persist();
        });
    }
    async mutate(operation) {
        const result = this.writeTail.catch(() => undefined).then(async () => {
            await this.ensureLoaded();
            return operation();
        });
        // Keep serialization alive after a rejected mutation without creating an
        // unobserved rejected tail; the caller still receives the original error.
        this.writeTail = result.then(() => undefined, () => undefined);
        return result;
    }
    async ensureLoaded() {
        if (this.state)
            return;
        this.loading ??= this.load();
        await this.loading;
    }
    async load() {
        const contents = await this.cfg.store.read();
        if (!contents) {
            this.state = { version: 1, metadata: { ...this.cfg.metadata }, events: [] };
            return;
        }
        let envelope;
        try {
            envelope = JSON.parse(contents.toString("utf8"));
        }
        catch {
            throw new OfflineEventQueueIntegrityError("Offline event queue is corrupt");
        }
        if (envelope.version !== 1 || envelope.keyVersion !== this.cfg.keyVersion || canonicalMetadata(envelope.metadata) !== canonicalMetadata(this.cfg.metadata)) {
            throw new OfflineEventQueueIntegrityError("Offline event queue key version or authenticated metadata does not match");
        }
        try {
            const decipher = crypto.createDecipheriv("aes-256-gcm", this.key, Buffer.from(envelope.iv, "base64"));
            decipher.setAAD(Buffer.from(JSON.stringify({ version: envelope.version, keyVersion: envelope.keyVersion, metadata: envelope.metadata })));
            decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
            const state = JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, "base64")), decipher.final()]).toString("utf8"));
            if (state.version !== 1 || canonicalMetadata(state.metadata) !== canonicalMetadata(this.cfg.metadata) || !Array.isArray(state.events))
                throw new Error("invalid state");
            this.state = state;
        }
        catch {
            throw new OfflineEventQueueIntegrityError("Offline event queue authentication failed");
        }
    }
    async persist() {
        const iv = crypto.randomBytes(12);
        const metadata = { ...this.cfg.metadata };
        const aad = Buffer.from(JSON.stringify({ version: 1, keyVersion: this.cfg.keyVersion, metadata }));
        const cipher = crypto.createCipheriv("aes-256-gcm", this.key, iv);
        cipher.setAAD(aad);
        const ciphertext = Buffer.concat([cipher.update(JSON.stringify(this.state)), cipher.final()]);
        const envelope = { version: 1, keyVersion: this.cfg.keyVersion, metadata, iv: iv.toString("base64"), ciphertext: ciphertext.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
        await this.cfg.store.writeAtomic(Buffer.from(JSON.stringify(envelope)));
    }
}
//# sourceMappingURL=offlineEventQueue.js.map