import fs from "node:fs/promises";
import { constants, type Stats } from "node:fs";
import path from "node:path";
import { readAuditCollectionHealth } from "./auditCollectionHealth.js";
import { apiAuditJournalEnabled } from "./auditCaptureConfig.js";

export const NATIVE_HUB_LOG_FILES = [
  "api-server.log", "guardian-qs.log", "launchd-hub.log", "nucleus-encoder.log",
  "nucleus-decoder.log", "ollama-offline.log", "update-checker.log",
  "guardianposse-grid.log", "ai-governance-evidence.log", "sovereign-wl-composer.log",
  "guardian-crm.log", "lsoa-desktop-agent.log", "forward-plan-engine.log",
  "verified-legal-ai.log", "kojie-talent-scout.log", "kojie-tools.log", "autospec.log",
] as const;
const MAX_BYTES = 64 * 1024;
const MAX_LINES = 200;
const privateOwned = (stat: Stats) =>
  stat.uid === process.getuid?.() && (stat.mode & 0o077) === 0;
const safeFile = (stat: Stats) =>
  stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1 && privateOwned(stat);

export async function readNativeHubLogs(selectedFile = "api-server.log", directory = path.resolve(
  process.env.GP_LOG_DIR || path.join(process.env.GP_HUB_PRODUCT_ROOT || process.cwd(), ".nucleus/logs"),
)) {
  if (!(NATIVE_HUB_LOG_FILES as readonly string[]).includes(selectedFile)) throw new Error("UNSUPPORTED_LOG");
  const result = {
    directory, files: [] as { name: string; bytes: number; modifiedAt: string }[],
    selectedFile, content: "", fileAvailable: false, truncated: false, checkedAt: new Date().toISOString(),
    auditCollection: readAuditCollectionHealth(),
    limitation: "The offline launcher enables bounded private file logging automatically. File observations do not prove a service is currently running. This viewer reads existing logs only; it never enables services, restarts them, or sends log content to AI or the cloud.",
  };
  let journal;
  if (!apiAuditJournalEnabled()) {
    journal = { state: "disabled" as const, observedAt: null, terminalPending: null, unfinished: null, limited: false, oldestStartedAt: null };
  } else {
    try {
      const { readApiOperationJournalHealth } = await import("./apiOperationJournal.js");
      journal = await readApiOperationJournalHealth();
    } catch {
      journal = { state: "unavailable" as const, observedAt: new Date().toISOString(), terminalPending: null,
        unfinished: null, limited: false, oldestStartedAt: null };
    }
  }
  const auditCollection = { ...result.auditCollection, journal };
  if (journal.state === "unavailable" || (journal.terminalPending ?? 0) > 0 || (journal.unfinished ?? 0) > 0)
    auditCollection.state = "attention-required";
  auditCollection.limitation += ` Journal readback: ${journal.state}; terminal pending ${journal.terminalPending ?? "unknown"}, unfinished ${journal.unfinished ?? "unknown"}. At most 100 oldest undelivered entries are summarized; counts are lower bounds when limited=${journal.limited}. This host-wide metadata is for the verified local operator only; no replay, DDL or activation is performed. Governor recovery: last observed ${auditCollection.recovery.observedAt ?? "not observed"}, failed passes ${auditCollection.recovery.failedPasses}, unknowns retained ${auditCollection.recovery.unknownRetained}. Neither service uptime nor an empty observed backlog proves complete audit capture.`;
  let dirStat;
  try { dirStat = await fs.lstat(directory); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ...result, auditCollection }; throw error; }
  if (!dirStat.isDirectory() || dirStat.isSymbolicLink() || !privateOwned(dirStat)) throw new Error("UNSAFE_LOG_DIRECTORY");
  const canonicalDirectory = await fs.realpath(directory);
  for (const name of NATIVE_HUB_LOG_FILES) {
    try {
      const stat = await fs.lstat(path.join(canonicalDirectory, name));
      if (safeFile(stat)) result.files.push({ name, bytes: stat.size, modifiedAt: stat.mtime.toISOString() });
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  let before;
  const filename = path.join(canonicalDirectory, selectedFile);
  try { before = await fs.lstat(filename); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ...result, auditCollection }; throw error; }
  if (!safeFile(before)) throw new Error("UNSAFE_LOG_FILE");
  const handle = await fs.open(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = await handle.stat();
    if (!safeFile(opened) || opened.dev !== before.dev || opened.ino !== before.ino) throw new Error("LOG_FILE_CHANGED");
    // Revalidate the configured directory after opening; never follow a substituted directory.
    const currentDirectory = await fs.lstat(directory);
    if (currentDirectory.dev !== dirStat.dev || currentDirectory.ino !== dirStat.ino ||
        !currentDirectory.isDirectory() || currentDirectory.isSymbolicLink() || !privateOwned(currentDirectory))
      throw new Error("LOG_DIRECTORY_CHANGED");
    const start = Math.max(0, opened.size - MAX_BYTES);
    const bytes = Buffer.alloc(Math.min(opened.size, MAX_BYTES));
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, start);
    const excerpt = bytes.subarray(0, bytesRead).toString("utf8");
    let lines = excerpt.split("\n");
    // Drop a partial first line when reading a byte tail.
    if (start > 0) lines.shift();
    if (lines.at(-1) === "") lines.pop();
    result.truncated = start > 0 || lines.length > MAX_LINES;
    result.content = lines.slice(-MAX_LINES).join("\n");
    result.fileAvailable = true;
    return { ...result, auditCollection };
  } finally { await handle.close(); }
}
