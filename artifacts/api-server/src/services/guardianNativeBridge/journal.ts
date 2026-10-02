import { constants } from "node:fs";
import { open, lstat, realpath, unlink } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { join } from "node:path";
import type { KeyLike } from "node:crypto";
import { canonical, hash, keyFingerprint, signValue, verifyValue, NativeBridgeDenied } from "./protocol.js";

export type NativeState = "accepted" | "executing" | "completed" | "rejected" | "failed" | "stopped" | "expired" | "unknown";
export interface JournalFact {
  commandId: string; commandHash: string; projectId: number;
  event: "accept" | "deny" | "execute" | "terminal" | "stop" | "read";
  state?: NativeState;
  detail: Record<string, unknown>;
}
export interface NativeReceipt extends JournalFact {
  schema: "gp.native.receipt.v1"; mode: "qualification"; liveAdmission: false;
  sequence: number; at: number; predecessorHash: string;
  receiptHash: string; signerFingerprint: string; signature: string;
}

/** One process owns the entire journal. Torn/tampered history fails closed. */
export class NativeJournal {
  readonly receipts: NativeReceipt[] = [];
  private handle!: FileHandle;
  private lockHandle!: FileHandle;
  private lockPath = "";
  private tail: Promise<unknown> = Promise.resolve();
  private broken = false;
  private closing?: Promise<void>;
  private constructor(private signingKey: KeyLike, private publicKey: KeyLike) {}

  static async create(directory: string, signingKey: KeyLike, publicKey: KeyLike, recoverDeadLock = false) {
    const meta = await lstat(directory);
    if (!meta.isDirectory() || meta.isSymbolicLink() || meta.uid !== process.getuid?.() ||
      (meta.mode & 0o077) !== 0 || await realpath(directory) !== directory) throw new NativeBridgeDenied("private_journal_directory_required");
    const journal = new NativeJournal(signingKey, publicKey);
    if (keyFingerprint(signingKey) !== keyFingerprint(publicKey)) throw new NativeBridgeDenied("journal_signer_pin_mismatch");
    journal.lockPath = join(directory, "receiver.lock");
    try {
      if (recoverDeadLock) {
        const previous = await open(journal.lockPath, constants.O_RDONLY | constants.O_NOFOLLOW).catch(error => {
          if (error.code === "ENOENT") return null;
          throw error;
        });
        if (previous) {
          try {
            const info = await previous.stat();
            const text = await previous.readFile("utf8");
            const pid = Number(text);
            if (info.uid !== process.getuid?.() || info.nlink !== 1 || !Number.isSafeInteger(pid) || pid < 1) throw new NativeBridgeDenied("invalid_recovery_lock");
            try { process.kill(pid, 0); throw new NativeBridgeDenied("receiver_already_running"); }
            catch (error: any) { if (error.code !== "ESRCH") throw error; }
            const current = await lstat(journal.lockPath);
            if (current.ino !== info.ino || current.dev !== info.dev) throw new NativeBridgeDenied("recovery_lock_changed");
            await unlink(journal.lockPath);
          } finally { await previous.close(); }
        }
      }
      journal.lockHandle = await open(journal.lockPath, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      await journal.lockHandle.writeFile(String(process.pid));
      await journal.lockHandle.sync();
      journal.handle = await open(join(directory, "receipts.ndjson"),
        constants.O_RDWR | constants.O_APPEND | constants.O_CREAT | constants.O_NOFOLLOW, 0o600);
      const directoryHandle = await open(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
      try { await directoryHandle.sync(); } finally { await directoryHandle.close(); }
      const file = await journal.handle.stat();
      if (!file.isFile() || file.nlink !== 1 || file.uid !== process.getuid?.() || (file.mode & 0o077) !== 0 || file.size > 16 * 1024 * 1024) {
        throw new NativeBridgeDenied("unsafe_or_oversized_journal");
      }
      const bytes = await journal.handle.readFile("utf8");
      if (bytes && !bytes.endsWith("\n")) throw new NativeBridgeDenied("torn_journal_requires_operator_reconciliation");
      for (const line of bytes.split("\n").filter(Boolean)) {
        const row: NativeReceipt = JSON.parse(line);
        const { receiptHash, signature, ...preimage } = row;
        const last = journal.receipts.at(-1);
        if (row.schema !== "gp.native.receipt.v1" || row.mode !== "qualification" || row.liveAdmission !== false ||
          row.sequence !== journal.receipts.length + 1 || row.predecessorHash !== (last?.receiptHash ?? "0".repeat(64)) ||
          row.signerFingerprint !== keyFingerprint(publicKey) || receiptHash !== hash(canonical(preimage)) ||
          !verifyValue(preimage, signature, publicKey, "gp.native.receipt.v1")) throw new NativeBridgeDenied("journal_integrity_failed");
        journal.receipts.push(row);
      }
      return journal;
    } catch (error) {
      await journal.handle?.close();
      if (journal.lockHandle) { await journal.lockHandle.close(); await unlink(journal.lockPath); }
      throw error;
    }
  }
  append(fact: JournalFact): Promise<NativeReceipt> {
    const pending = this.tail.then(async () => {
      if (this.broken) throw new NativeBridgeDenied("journal_unavailable");
      const preimage = { ...fact, schema: "gp.native.receipt.v1" as const, mode: "qualification" as const,
        liveAdmission: false as const, sequence: this.receipts.length + 1, at: Date.now(),
        predecessorHash: this.receipts.at(-1)?.receiptHash ?? "0".repeat(64),
        signerFingerprint: keyFingerprint(this.publicKey) };
      const row: NativeReceipt = { ...preimage, receiptHash: hash(canonical(preimage)),
        signature: signValue(preimage, this.signingKey, "gp.native.receipt.v1") };
      const text = `${canonical(row)}\n`;
      if (Buffer.byteLength(text) > 32768) throw new NativeBridgeDenied("receipt_too_large");
      if ((await this.handle.stat()).size + Buffer.byteLength(text) > 16 * 1024 * 1024) {
        throw new NativeBridgeDenied("journal_capacity_reached");
      }
      try {
        await this.handle.writeFile(text);
        await this.handle.sync();
        this.receipts.push(row);
        return row;
      } catch (error) { this.broken = true; throw error; }
    });
    this.tail = pending.catch(() => undefined);
    return pending;
  }
  latest(commandId: string) {
    return this.receipts.filter(row => row.commandId === commandId && row.state).at(-1);
  }
  close(): Promise<void> {
    this.closing ??= (async () => {
      await this.tail;
      const owned = await this.lockHandle.stat();
      await this.handle.close();
      const current = await lstat(this.lockPath);
      await this.lockHandle.close();
      if (current.ino !== owned.ino || current.dev !== owned.dev) throw new NativeBridgeDenied("receiver_lock_replaced");
      await unlink(this.lockPath);
    })();
    return this.closing;
  }
}