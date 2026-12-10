import { constants, promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const HUB_LOG_SOURCES = ["api-server", "guardian-qs", "nucleus-encoder", "nucleus-decoder", "update-checker"] as const;
export type HubLogSource = typeof HUB_LOG_SOURCES[number];
export const READ_BYTES = 65_536;
export const READ_RECORDS = 100;
export interface LogCursor { identity: string; offset: number; checkpoint: string; }
const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/** Deliberately lossy redaction: no free text, paths, IDs, headers, bodies or error messages survive. */
export function projectOperationalLine(line: string) {
  let obj: Record<string, unknown> = {};
  try { const parsed = JSON.parse(line); if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) obj = parsed; } catch { /* plain stdout is classified only */ }
  const levels: Record<string, string> = { "10": "trace", "20": "debug", "30": "info", "40": "warn", "50": "error", "60": "fatal",
    trace: "trace", debug: "debug", info: "info", warn: "warn", error: "error", fatal: "fatal" };
  const level = (typeof obj.level === "string" || typeof obj.level === "number") && Object.hasOwn(levels, String(obj.level)) ? levels[String(obj.level)]! : "unknown";
  // Never retain caller-supplied timestamp strings, arbitrary "event" values or request route fragments.
  const time = typeof obj.time === "number" && obj.time >= 0 && obj.time <= 8_640_000_000_000_000
    ? new Date(obj.time).toISOString() : null;
  return { level, reportedAt: time, content: "omitted", credentialsCollected: false, requestContentCollected: false };
}

/** Only fixed basenames beneath the operator-reviewed directory. No walking, shell or remote fetch. */
export async function readHubLog(directory: string, source: HubLogSource, cursor: LogCursor | null) {
  if (!HUB_LOG_SOURCES.includes(source)) throw new Error("Source is not allowlisted");
  const root = await fs.realpath(directory);
  if (root !== path.resolve(directory)) throw new Error("Symlinked log directories are not supported");
  const directoryStat = await fs.stat(root);
  if (!directoryStat.isDirectory() || (directoryStat.mode & 0o022) !== 0 ||
    (process.getuid && directoryStat.uid !== process.getuid())) throw new Error("Unsafe log directory");
  if (cursor && (!Number.isSafeInteger(cursor.offset) || cursor.offset < 0 || typeof cursor.identity !== "string" ||
    !/^[a-f0-9]{64}$/.test(cursor.checkpoint))) throw new Error("Invalid stored cursor");
  const handle = await fs.open(path.join(root, `${source}.log`), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const st = await handle.stat();
    if (!st.isFile() || st.nlink !== 1 || (process.getuid && st.uid !== process.getuid()) || (st.mode & 0o022) !== 0) throw new Error("Unsafe log file");
    const identity = `${st.dev}:${st.ino}:${st.birthtimeMs}`;
    let start = cursor?.offset ?? 0;
    let gap: string | null = null;
    if (cursor) {
      const previous = Buffer.alloc(Math.min(64, cursor.offset));
      await handle.read(previous, 0, previous.length, cursor.offset - previous.length);
      if (cursor.identity !== identity || st.size < start || hash(previous) !== cursor.checkpoint) {
        start = 0; gap = "source-replaced-or-truncated: unread older bytes may be lost; rotated backups are not swept";
      }
    }
    const buffer = Buffer.alloc(Math.min(READ_BYTES, Math.max(0, st.size - start)));
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, start);
    const bytes = buffer.subarray(0, bytesRead);
    const records: Array<Record<string, unknown>> = [];
    let consumed = 0;
    while (consumed < bytes.length && records.length < READ_RECORDS) {
      const end = bytes.indexOf(10, consumed);
      if (end < 0) {
        // Preserve incomplete lines for retry, unless one line itself exceeds the read bound.
        if (bytes.length === READ_BYTES && consumed === 0) {
          records.push({ startOffset: start, endOffset: start + bytes.length, content: "oversized-fragment-omitted" });
          consumed = bytes.length; gap = "oversized-record-fragment-omitted";
        }
        break;
      }
      records.push({ startOffset: start + consumed, endOffset: start + end + 1,
        ...projectOperationalLine(bytes.subarray(consumed, end).toString("utf8")) });
      consumed = end + 1;
    }
    const after = await handle.stat();
    if (after.size < st.size || after.mtimeMs !== st.mtimeMs && after.size === st.size) throw new Error("Source changed during read; cursor not advanced");
    const offset = start + consumed;
    const checkpointBytes = Buffer.alloc(Math.min(64, offset));
    await handle.read(checkpointBytes, 0, checkpointBytes.length, offset - checkpointBytes.length);
    return { source, identity, startOffset: start, endOffset: offset, bytes: consumed, records, gap,
      remainingBytes: Math.max(0, after.size - offset), cursor: { identity, offset, checkpoint: hash(checkpointBytes) } };
  } finally { await handle.close(); }
}
