import { constants } from "node:fs";
import { chmod, lstat, mkdir, open, readdir } from "node:fs/promises";
import { createHash, timingSafeEqual } from "node:crypto";
import { join } from "node:path";

const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const idPattern = /^[a-f0-9]{64}$/;
const MAX_KEYS = 64;
export const networkCustodyKeyId = (key: Buffer) => digest(Buffer.concat([
  Buffer.from("gp.network-nucleus.custody-key.v1\0"), key,
]));

/**
 * Native, owner-only retained derived keys. Never served by the API. New writes
 * use the current session-derived key; historical keys only restore old bytes.
 * Keys are append-only: neither rotation nor verification rewrites evidence.
 */
export function networkCustodyHistory(root: string) {
  const dirs = (owner: string) => [root, join(root, digest(owner)), join(root, digest(owner), ".custody-keys")];
  const checkDirs = async (owner: string, create = false) => {
    for (const dir of dirs(owner)) {
      if (create) await mkdir(dir, { recursive: true, mode: 0o700 });
      const stat = await lstat(dir);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("unsafe_custody_directory");
      if (create) await chmod(dir, 0o700);
      else if ((stat.mode & 0o077) !== 0) throw new Error("unsafe_custody_directory");
    }
  };
  const read = async (owner: string, id: string): Promise<Buffer> => {
    if (!idPattern.test(id)) throw new Error("invalid_custody_key_id");
    await checkDirs(owner);
    const file = join(dirs(owner)[2], `${id}.key`);
    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size !== 32 || (stat.mode & 0o077) !== 0)
        throw new Error("unsafe_custody_key");
      const key = await handle.readFile();
      if (networkCustodyKeyId(key) !== id) throw new Error("custody_key_integrity_failed");
      return key;
    } finally { await handle.close(); }
  };
  const ids = async (owner: string): Promise<string[]> => {
    try { await checkDirs(owner); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    const names = await readdir(dirs(owner)[2]);
    if (names.length > MAX_KEYS || names.some(name => !/^[a-f0-9]{64}\.key$/.test(name)))
      throw new Error("invalid_custody_history");
    return names.sort().map(name => name.slice(0, -4));
  };
  return {
    read,
    async candidates(owner: string) {
      return Promise.all((await ids(owner)).map(id => read(owner, id)));
    },
    async retain(owner: string, key: Buffer): Promise<string> {
      if (key.length !== 32) throw new Error("invalid_custody_key");
      const id = networkCustodyKeyId(key);
      await checkDirs(owner, true);
      const existing = await ids(owner);
      if (existing.includes(id)) {
        if (!timingSafeEqual(await read(owner, id), key)) throw new Error("custody_key_integrity_failed");
        return id;
      }
      if (existing.length >= MAX_KEYS) throw new Error("custody_key_history_limit");
      const file = join(dirs(owner)[2], `${id}.key`);
      let handle;
      try { handle = await open(file, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        if (!timingSafeEqual(await read(owner, id), key)) throw new Error("custody_key_integrity_failed");
        return id;
      }
      try { await handle.writeFile(key); await handle.sync(); }
      finally { await handle.close(); }
      // Fsync the key entry and enclosing evidence directories before acceptance.
      for (const folder of dirs(owner).reverse()) {
        const dir = await open(folder, constants.O_RDONLY | constants.O_NOFOLLOW);
        try { await dir.sync(); } finally { await dir.close(); }
      }
      if (!timingSafeEqual(await read(owner, id), key)) throw new Error("custody_key_integrity_failed");
      return id;
    },
  };
}
