import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

/** Replace a complete file; a process interruption cannot leave a partial append. */
export async function atomicPrivateWrite(file: string, bytes: string): Promise<void> {
  try {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Local evidence/state must be a regular file.");
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  const temporary = `${file}.${randomUUID()}.next`;
  const handle = await fs.open(temporary, "wx", 0o600);
  try {
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally { await handle.close(); }
    await fs.rename(temporary, file);
    try {
      const directory = await fs.open(path.dirname(file), "r");
      try { await directory.sync(); } finally { await directory.close(); }
    } catch (error) {
      // Ignore unsupported directory fsync only, never a failed replacement.
      if (process.platform !== "win32" || !["EPERM", "EINVAL", "EISDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
    }
  } finally { await fs.rm(temporary, { force: true }); }
}

/** A damaged tail is visible, never silently dropped, rewritten or relayed. */
export async function readReceiptStore<T>(file: string, validate?: (value: unknown) => value is T): Promise<{ records: T[]; issue?: string }> {
  let text: string;
  try { text = await fs.readFile(file, "utf8"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { records: [] };
    throw error;
  }
  const records: T[] = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line) continue;
    try {
      const value = JSON.parse(line);
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid receipt");
      if (validate && !validate(value)) throw new Error("Invalid receipt schema");
      records.push(value);
    } catch {
      return { records, issue: `Receipt line ${index + 1} is damaged. Original bytes are preserved; chat and relay are paused for operator recovery.` };
    }
  }
  return { records };
}
