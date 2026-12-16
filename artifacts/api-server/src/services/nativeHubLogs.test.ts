import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const journalRead = vi.hoisted(() => vi.fn());
vi.mock("./apiOperationJournal.js", () => ({ readApiOperationJournalHealth: journalRead }));
import { NATIVE_HUB_LOG_FILES, readNativeHubLogs } from "./nativeHubLogs";
let directory: string;
beforeEach(async () => {
  vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "0");
  journalRead.mockReset();
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "native-hub-logs-"));
  await fs.chmod(directory, 0o700);
});
afterEach(async () => { vi.unstubAllEnvs(); await fs.rm(directory, { recursive: true, force: true }); });
const write = (name: string, data: string) => fs.writeFile(path.join(directory, name), data, { mode: 0o600 });
describe("read-only native Hub log tails", () => {
  it("does not query or activate a disabled journal", async () => {
    const result = await readNativeHubLogs("api-server.log", directory);
    expect(result.auditCollection.journal).toMatchObject({ state: "disabled", terminalPending: null, unfinished: null });
    expect(journalRead).not.toHaveBeenCalled();
    expect(process.env.GP_API_AUDIT_JOURNAL_ENABLED).toBe("0");
  });
  it("exposes bounded journal backlog without equating it to service health", async () => {
    vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "1");
    journalRead.mockResolvedValue({ state: "observed", observedAt: new Date().toISOString(),
      terminalPending: 60, unfinished: 40, limited: true, oldestStartedAt: new Date(0).toISOString() });
    await write("api-server.log", "retained log");
    const result = await readNativeHubLogs("api-server.log", directory);
    expect(result).toMatchObject({ content: "retained log", auditCollection: {
      state: "attention-required", journal: { terminalPending: 60, unfinished: 40, limited: true },
    } });
    expect(result.auditCollection.limitation).toContain("counts are lower bounds");
    expect(result.auditCollection.limitation).toContain("empty observed backlog");
    expect(journalRead).toHaveBeenCalledOnce();
    const { GetNativeHubLogsResponse } = await import("@workspace/api-zod");
    expect(GetNativeHubLogsResponse.parse(result).auditCollection?.journal).toEqual(result.auditCollection.journal);
  });
  it("isolates unavailable journal storage from safe log reads and reports unknown counts", async () => {
    vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "1");
    journalRead.mockRejectedValue(new Error("private database detail"));
    await write("api-server.log", "available log");
    const result = await readNativeHubLogs("api-server.log", directory);
    expect(result).toMatchObject({ content: "available log", auditCollection: {
      state: "attention-required", journal: { state: "unavailable", terminalPending: null, unfinished: null },
    } });
    expect(JSON.stringify(result)).not.toContain("private database detail");
  });
  it("lists only supported private logs and reads without modifying their bytes", async () => {
    await write("api-server.log", "first\nsecond\n");
    await write(".env.offline", "never-list-this");
    const before = await fs.stat(path.join(directory, "api-server.log"));
    const result = await readNativeHubLogs("api-server.log", directory);
    expect(result.files.map(file => file.name)).toEqual(["api-server.log"]);
    expect(result).toMatchObject({ fileAvailable: true, content: "first\nsecond", truncated: false, directory });
    expect((await fs.stat(path.join(directory, "api-server.log"))).mtimeMs).toBe(before.mtimeMs);
    expect(await fs.readFile(path.join(directory, "api-server.log"), "utf8")).toBe("first\nsecond\n");
  });
  it("bounds reads to a byte tail and the last 200 lines", async () => {
    await write("api-server.log", Array.from({ length: 1000 }, (_, n) => `${n}:${"x".repeat(100)}`).join("\n"));
    const result = await readNativeHubLogs("api-server.log", directory);
    expect(result.truncated).toBe(true);
    expect(result.content.split("\n")).toHaveLength(200);
    expect(result.content).toContain("999:");
    expect(Buffer.byteLength(result.content)).toBeLessThanOrEqual(64 * 1024);
  });
  it("reports a missing file or directory honestly without creating either", async () => {
    const result = await readNativeHubLogs("api-server.log", path.join(directory, "absent"));
    expect(result).toMatchObject({ files: [], content: "", fileAvailable: false });
    await expect(fs.stat(path.join(directory, "absent"))).rejects.toMatchObject({ code: "ENOENT" });
  });
  it("rejects traversal and arbitrary file names before reading", async () => {
    for (const name of ["../.env.offline", "/etc/passwd", "api-server.log.1", ".env.offline"])
      await expect(readNativeHubLogs(name, directory)).rejects.toThrow("UNSUPPORTED_LOG");
  });
  it("refuses symlinks, hard links and publicly readable logs", async () => {
    await write("guardian-qs.log", "private");
    await fs.symlink(path.join(directory, "guardian-qs.log"), path.join(directory, "api-server.log"));
    await expect(readNativeHubLogs("api-server.log", directory)).rejects.toThrow("UNSAFE_LOG_FILE");
    await fs.unlink(path.join(directory, "api-server.log"));
    await fs.link(path.join(directory, "guardian-qs.log"), path.join(directory, "api-server.log"));
    await expect(readNativeHubLogs("api-server.log", directory)).rejects.toThrow("UNSAFE_LOG_FILE");
    await fs.unlink(path.join(directory, "api-server.log"));
    await fs.chmod(path.join(directory, "guardian-qs.log"), 0o644);
    await expect(readNativeHubLogs("guardian-qs.log", directory)).rejects.toThrow("UNSAFE_LOG_FILE");
  });
  it("does not silently repair unsafe directory permissions", async () => {
    await fs.chmod(directory, 0o755);
    await expect(readNativeHubLogs("api-server.log", directory)).rejects.toThrow("UNSAFE_LOG_DIRECTORY");
    expect((await fs.stat(directory)).mode & 0o777).toBe(0o755);
  });
  it("matches the already-enabled offline launcher and generated request contract", async () => {
    const startup = await fs.readFile(new URL("../../../../scripts/offline/start.sh", import.meta.url), "utf8");
    expect(startup).toContain('LOG_DIR="${GP_LOG_DIR:-$REPO_ROOT/.nucleus/logs}"');
    expect(startup).toContain('node "$LOG_STREAM" "$LOG_DIR/$name.log" -- "$@" &');
    expect(startup).toContain("start_logged api-server env");
    expect(startup).toContain("start_logged guardian-qs env");
    const { GetNativeHubLogsQueryParams } = await import("@workspace/api-zod");
    for (const file of NATIVE_HUB_LOG_FILES) expect(GetNativeHubLogsQueryParams.safeParse({ file }).success).toBe(true);
    expect(GetNativeHubLogsQueryParams.safeParse({ file: "../.env.offline" }).success).toBe(false);
  });
});
