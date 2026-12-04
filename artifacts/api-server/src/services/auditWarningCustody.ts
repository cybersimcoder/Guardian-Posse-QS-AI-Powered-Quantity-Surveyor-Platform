import fs from "node:fs/promises";
import { constants, type Stats } from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";

const kinds = [
  "capture-capacity", "capture-admission", "capture-terminal", "capture-delivery-pending",
  "capture-non-durable-delivery", "delivery-unconfirmed", "unsigned-event", "unsigned-receipt",
  "recovery-failed", "recovery-unknown",
  "cm-attempt-admission", "cm-attempt-terminal",
  "agent-recording-unavailable",
] as const;
export type CollectorWarningKind = typeof kinds[number];
type WarningRecord = {
  schema: "gp.audit-warning-custody.v1"; id: string; sessionId: string;
  observedAt: string; kind: CollectorWarningKind; requestId: string | null;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sessionId = randomUUID();
const MAX_RECORDS = 1024, MAX_BYTES = 1024, MAX_PENDING = 32;
let pending = 0;
let queue: Promise<unknown> = Promise.resolve();
const privateOwned = (s: Stats) => typeof process.getuid === "function" &&
  s.uid === process.getuid() && (s.mode & 0o077) === 0;
const same = (a: Stats, b: Stats) => a.dev === b.dev && a.ino === b.ino;
const safeFile = (s: Stats) => s.isFile() && s.nlink === 1 && privateOwned(s);
function unconfirmed() {
  process.emitWarning("Collector warning custody is unconfirmed; retain stderr and inspect the configured private spool. No retained data was deleted and no uncertain write was retried.",
    { code: "GP_AUDIT_WARNING_CUSTODY_UNCONFIRMED" });
}
async function directoryState(directory: string) {
  if (!path.isAbsolute(directory) || path.resolve(directory) !== directory ||
      await fs.realpath(directory) !== directory) throw Error("UNSAFE_CUSTODY_DIRECTORY");
  const s = await fs.lstat(directory);
  if (!s.isDirectory() || s.isSymbolicLink() || !privateOwned(s)) throw Error("UNSAFE_CUSTODY_DIRECTORY");
  for (let parent = path.dirname(directory); ; parent = path.dirname(parent)) {
    const ancestor = await fs.lstat(parent);
    if (!ancestor.isDirectory() || (ancestor.uid !== 0 && ancestor.uid !== process.getuid!()) ||
        ((ancestor.mode & 0o022) !== 0 && (ancestor.mode & 0o1000) === 0))
      throw Error("UNSAFE_CUSTODY_ANCESTOR");
    if (parent === path.dirname(parent)) break;
  }
  return s;
}
async function listRecords(directory: string, writing = false) {
  const names: string[] = [];
  for await (const entry of await fs.opendir(directory)) {
    if (entry.name === ".writer.lock" && writing) continue;
    if (!entry.name.endsWith(".json") || !uuid.test(entry.name.slice(0, -5)) ||
        names.length >= MAX_RECORDS) throw Error("CUSTODY_DIRECTORY_UNAVAILABLE");
    if (!safeFile(await fs.lstat(path.join(directory, entry.name)))) throw Error("UNSAFE_CUSTODY_FILE");
    names.push(entry.name);
  }
  return names.sort();
}
async function appendWarning(directory: string, record: WarningRecord, id: string) {
  const before = await directoryState(directory);
  const dir = await fs.open(directory, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  let lock: Awaited<ReturnType<typeof fs.open>> | undefined;
  let lockIdentity: Stats | undefined;
  try {
    if (!same(before, await dir.stat())) throw Error("CUSTODY_DIRECTORY_CHANGED");
    for (let attempt = 0; ; attempt++) {
      try {
        lock = await fs.open(path.join(directory, ".writer.lock"),
          constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST" || attempt === 3) throw error;
        await wait(15 * (attempt + 1));
        if (!same(before, await directoryState(directory))) throw Error("CUSTODY_DIRECTORY_CHANGED");
      }
    }
    lockIdentity = await lock.stat();
    if ((await listRecords(directory, true)).length >= MAX_RECORDS) throw Error("CUSTODY_FULL");
    const bytes = Buffer.from(JSON.stringify(record) + "\n");
    if (bytes.length > MAX_BYTES) throw Error("CUSTODY_RECORD_TOO_LARGE");
    const candidate = path.join(directory, `.pending-${id}`);
    const file = await fs.open(candidate,
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try {
      if (!safeFile(await file.stat())) throw Error("UNSAFE_CUSTODY_FILE");
      await file.writeFile(bytes);
      await file.sync();
    } finally { await file.close(); }
    await fs.link(candidate, path.join(directory, `${id}.json`));
    await fs.unlink(candidate);
    await dir.sync();
    if (!same(before, await directoryState(directory))) throw Error("CUSTODY_DIRECTORY_CHANGED");
  } finally {
    try {
      if (lock) {
        await lock.close();
        if (!same(before, await directoryState(directory)) ||
            !same(lockIdentity!, await fs.lstat(path.join(directory, ".writer.lock"))))
          throw Error("CUSTODY_LOCK_CHANGED");
        await fs.unlink(path.join(directory, ".writer.lock"));
        await dir.sync();
      }
    } finally { await dir.close(); }
  }
}
export function retainCollectorWarning(kind: CollectorWarningKind, requestId?: string): Promise<boolean> {
  const directory = process.env.GP_AUDIT_WARNING_CUSTODY_DIR;
  if (!directory) return Promise.resolve(false);
  if (pending >= MAX_PENDING || !kinds.includes(kind)) {
    unconfirmed();
    return Promise.resolve(false);
  }
  const id = randomUUID();
  const record: WarningRecord = { schema: "gp.audit-warning-custody.v1", id, sessionId,
    observedAt: new Date().toISOString(), kind,
    requestId: requestId && uuid.test(requestId) ? requestId : null };
  pending++;
  const result = queue.then(async () => {
    try { await appendWarning(directory, record, id); return true; }
    catch { unconfirmed(); return false; }
    finally { pending--; }
  });
  queue = result;
  return result;
}
export async function readCollectorWarningCustody(directory: string, limit = 100) {
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RECORDS) throw Error("INVALID_CUSTODY_LIMIT");
  const before = await directoryState(directory);
  const names = await listRecords(directory);
  const observations: (WarningRecord & { sha256: string })[] = [];
  for (const name of names) {
    const file = await fs.open(path.join(directory, name),
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const opened = await file.stat();
      if (!safeFile(opened) || opened.size > MAX_BYTES) throw Error("UNSAFE_CUSTODY_FILE");
      const bytes = Buffer.alloc(MAX_BYTES + 1);
      const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
      if (bytesRead !== opened.size || !same(opened, await fs.lstat(path.join(directory, name))))
        throw Error("CUSTODY_FILE_CHANGED");
      const raw = bytes.subarray(0, bytesRead);
      const r: WarningRecord = JSON.parse(raw.toString("utf8"));
      const after = await file.stat();
      if (after.size !== opened.size || after.mtimeMs !== opened.mtimeMs ||
          raw.toString("utf8") !== JSON.stringify(r) + "\n" ||
          Object.keys(r).sort().join(",") !== "id,kind,observedAt,requestId,schema,sessionId" ||
          r.schema !== "gp.audit-warning-custody.v1" || r.id !== name.slice(0, -5) ||
          !uuid.test(r.sessionId) || !kinds.includes(r.kind) ||
          (r.requestId !== null && !uuid.test(r.requestId)) ||
          typeof r.observedAt !== "string" || new Date(r.observedAt).toISOString() !== r.observedAt)
        throw Error("INVALID_CUSTODY_RECORD");
      observations.push({ ...r, sha256: createHash("sha256").update(raw).digest("hex") });
    } finally { await file.close(); }
  }
  if (!same(before, await directoryState(directory))) throw Error("CUSTODY_DIRECTORY_CHANGED");
  await fs.lstat(path.join(directory, ".writer.lock")).then(() => {
    throw Error("CUSTODY_WRITER_ACTIVE");
  }, error => { if (error.code !== "ENOENT") throw error; });
  return { schema: "gp.audit-warning-custody-readback.v1", observations: observations.slice(0, limit),
    listedRecords: observations.length, limited: observations.length > limit, authenticated: false,
    limitation: "Unsigned local warning observations, not action outcomes, receipt verification or independent custody. SHA-256 binds read bytes only, not original writer acknowledgement or power-loss durability. Listing is not an atomic directory snapshot; concurrent new records may be absent. Empty results do not prove capture. No replay, deletion, acknowledgement or activation is performed." };
}

export async function inspectCollectorWarningCustody(directory: string) {
  const before = await directoryState(directory);
  let recordFiles = 0, pendingFiles = 0, unsafeEntries = 0, inspectedEntries = 0;
  let writerLockPresent = false, scanLimited = false;
  for await (const entry of await fs.opendir(directory)) {
    if (inspectedEntries === MAX_RECORDS + 2) { scanLimited = true; break; }
    inspectedEntries++;
    const s = await fs.lstat(path.join(directory, entry.name));
    if (entry.name === ".writer.lock") writerLockPresent = true;
    if (!safeFile(s) || s.size > MAX_BYTES) { unsafeEntries++; continue; }
    if (entry.name === ".writer.lock") continue;
    if (entry.name.endsWith(".json") && uuid.test(entry.name.slice(0, -5))) recordFiles++;
    else if (entry.name.startsWith(".pending-") && uuid.test(entry.name.slice(9))) pendingFiles++;
    else unsafeEntries++;
  }
  if (!same(before, await directoryState(directory))) throw Error("CUSTODY_DIRECTORY_CHANGED");
  return {
    schema: "gp.audit-warning-custody-status.v1",
    state: writerLockPresent || pendingFiles || unsafeEntries || scanLimited ? "inspection-required"
      : recordFiles >= MAX_RECORDS ? "capacity-reached" : "metadata-only",
    recordFiles, pendingFiles, unsafeEntries, writerLockPresent, inspectedEntries, scanLimited,
    recordLimit: MAX_RECORDS, queueState: "not-observable-from-this-reader",
    authenticated: false,
    limitation: "Metadata only, not record validation, original acknowledgement, lock-owner liveness or complete capture. Concurrent changes may be absent. No record contents or names are returned; no lock, file, configuration or queue is changed. Preserve the spool and stderr for separately approved inspection.",
  };
}
