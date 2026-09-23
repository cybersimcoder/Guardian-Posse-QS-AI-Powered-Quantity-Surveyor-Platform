import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Small, synchronous, optimistic file store used by the PCM4 registries.
 *
 * A rename protects readers from partial JSON, while the lock and revision
 * check prevent two API instances sharing a filesystem from silently losing a
 * lifecycle update. This is not a substitute for a transactional shared
 * database: deployments without a shared filesystem must not claim HA.
 */
export function readPcm4State<T>(
  file: string,
  empty: T,
  schema: string,
  recordsKey = "records",
): T {
  if (!fs.existsSync(file)) return structuredClone(empty);
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    throw new Error("PCM4 registry is unreadable");
  }
  const candidate = parsed as Record<string, unknown> | null;
  if (!candidate || candidate.schema !== schema ||
      typeof candidate.updatedAt !== "string" ||
      !Array.isArray(candidate[recordsKey])) {
    throw new Error("PCM4 registry has an invalid schema");
  }
  return candidate as T;
}

export function writePcm4State<T extends { updatedAt: string }>(
  file: string,
  state: T,
): void {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const lock = `${file}.lock`;
  let descriptor: number | undefined;
  const deadline = Date.now() + 10_000;
  try {
    while (descriptor === undefined) {
      try {
        descriptor = fs.openSync(lock, "wx", 0o600);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        // Never remove a lock owned by another process automatically. A
        // timeout or crashed writer must fail closed; deleting a lock after a
        // guessed age could re-introduce concurrent writes during a slow
        // filesystem operation. Operators can remove an orphaned .lock file
        // after verifying that no API instance is still running.
        if (Date.now() >= deadline) {
          throw new Error("PCM4 registry is busy; lifecycle update was not committed");
        }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      }
    }

    // Compare the revision read by the caller with the revision on disk.
    // A concurrent writer therefore fails closed instead of overwriting it.
    const current = fs.existsSync(file)
      ? readPcm4State<{ updatedAt: string }>(file, state, (state as { schema?: string }).schema ?? "")
      : null;
    if (current && current.updatedAt !== state.updatedAt) {
      throw new Error("PCM4 registry changed concurrently; retry the lifecycle update");
    }
    // A wall-clock timestamp alone can repeat within a millisecond. Move the
    // revision forward even when consecutive writes share the same clock tick.
    const previousMillis = Date.parse(state.updatedAt);
    if (!Number.isFinite(previousMillis)) throw new Error("PCM4 registry revision is invalid");
    const next = {
      ...state,
      updatedAt: new Date(Math.max(Date.now(), previousMillis + 1)).toISOString(),
    };
    const temporary = `${file}.tmp-${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
    try {
      fs.writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
      fs.renameSync(temporary, file);
    } finally {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  } finally {
    if (descriptor !== undefined) {
      fs.closeSync(descriptor);
      try { fs.unlinkSync(lock); } catch { /* lock may have been cleaned manually */ }
    }
  }
}