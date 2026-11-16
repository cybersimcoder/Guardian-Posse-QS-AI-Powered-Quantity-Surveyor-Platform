import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inspectCollectorWarningCustody, readCollectorWarningCustody, retainCollectorWarning } from "./auditWarningCustody.js";

const exec = promisify(execFile);
let directory = "";
beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "warning-custody-"));
  await fs.chmod(directory, 0o700);
  vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", directory);
  vi.spyOn(process, "emitWarning").mockImplementation(() => undefined);
});
afterEach(async () => {
  vi.restoreAllMocks(); vi.unstubAllEnvs();
  await fs.rm(directory, { recursive: true, force: true });
});
describe("opt-in collector warning custody", () => {
  it("does not create storage when disabled or provision missing directories", async () => {
    vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", "");
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(false);
    expect(await fs.readdir(directory)).toEqual([]);
    vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", path.join(directory, "absent"));
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(false);
    expect(await fs.readdir(directory)).toEqual([]);
  });
  it("retains only sanitized metadata and reads it in a fresh CLI process", async () => {
    const requestId = randomUUID();
    expect(await retainCollectorWarning("delivery-unconfirmed", requestId)).toBe(true);
    expect(await retainCollectorWarning("capture-terminal", "secret-email@example.invalid?private")).toBe(true);
    const names = await fs.readdir(directory);
    for (const name of names) expect((await fs.stat(path.join(directory, name))).mode & 0o777).toBe(0o600);
    const result = await readCollectorWarningCustody(directory);
    expect(result).toMatchObject({ listedRecords: 2, limited: false, authenticated: false });
    expect(result.observations).toContainEqual(expect.objectContaining({ kind: "delivery-unconfirmed", requestId }));
    expect(result.observations).toContainEqual(expect.objectContaining({ kind: "capture-terminal", requestId: null }));
    expect(JSON.stringify(result)).not.toContain("secret-email");
    const child = await exec(process.execPath, ["--import", "tsx", "scripts/read-audit-warning-custody.ts", directory],
      { cwd: process.cwd(), env: { PATH: process.env.PATH, HOME: os.tmpdir() }, timeout: 10000 });
    expect(JSON.parse(child.stdout)).toEqual(result);
  });
  it("connects capture, delivery, unsigned and recovery warnings without storing action data", async () => {
    const health = await import("./auditCollectionHealth.js");
    health.observeAuditCapture("admission", randomUUID());
    health.auditCollectionFailed(randomUUID());
    health.auditCollectionCommitted(false, false);
    health.observeGovernorRecovery({ selected: 1, recovered: 1, skipped: 0, failed: 1, scanFailed: true });
    await vi.waitFor(async () => expect((await readCollectorWarningCustody(directory)).listedRecords).toBe(6));
    const result = await readCollectorWarningCustody(directory);
    expect(result.observations.map(r => r.kind).sort()).toEqual([
      "capture-admission", "delivery-unconfirmed", "recovery-failed", "recovery-unknown", "unsigned-event", "unsigned-receipt",
    ]);
  });
  it("bounds the pending queue without removing previously retained records", async () => {
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(true);
    const results = await Promise.all(Array.from({ length: 40 }, () => retainCollectorWarning("capture-capacity")));
    expect(results.filter(Boolean)).toHaveLength(32);
    expect((await readCollectorWarningCustody(directory)).listedRecords).toBe(33);
    expect(process.emitWarning).toHaveBeenCalledWith(expect.any(String), { code: "GP_AUDIT_WARNING_CUSTODY_UNCONFIRMED" });
  });
  it("retains existing records and refuses a full spool without rotation or deletion", async () => {
    const names = Array.from({ length: 1024 }, () => `${randomUUID()}.json`);
    await Promise.all(names.map(n => fs.writeFile(path.join(directory, n), "{}\n", { mode: 0o600 })));
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(false);
    expect((await fs.readdir(directory)).sort()).toEqual(names.sort());
    expect(await fs.readFile(path.join(directory, names[0]!), "utf8")).toBe("{}\n");
    expect(await inspectCollectorWarningCustody(directory)).toMatchObject({
      state: "capacity-reached", recordFiles: 1024, scanLimited: false,
    });
  });
  it("fails visibly on an occupied writer lock and never removes that lock", async () => {
    const lock = path.join(directory, ".writer.lock");
    await fs.writeFile(lock, "retained-stale-lock", { mode: 0o600 });
    const open = vi.spyOn(fs, "open");
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(false);
    expect(open.mock.calls.filter(args => String(args[0]).endsWith(".writer.lock"))).toHaveLength(4);
    expect(await fs.readFile(lock, "utf8")).toBe("retained-stale-lock");
    await expect(readCollectorWarningCustody(directory)).rejects.toThrow();
  });
  it("retries only transient pre-write lock contention without duplicating records", async () => {
    const open = fs.open.bind(fs);
    let attempts = 0;
    vi.spyOn(fs, "open").mockImplementation(async (...args) => {
      if (String(args[0]).endsWith(".writer.lock") && ++attempts < 3)
        throw Object.assign(Error("synthetic contention"), { code: "EEXIST" });
      return open(...args);
    });
    expect(await retainCollectorWarning("capture-terminal")).toBe(true);
    expect(attempts).toBe(3);
    expect((await readCollectorWarningCustody(directory)).listedRecords).toBe(1);
    expect(process.emitWarning).not.toHaveBeenCalled();
  });
  it("does not retry non-contention lock failures or uncertain publication", async () => {
    const open = fs.open.bind(fs);
    let attempts = 0;
    const opening = vi.spyOn(fs, "open").mockImplementation(async (...args) => {
      if (String(args[0]).endsWith(".writer.lock")) {
        attempts++;
        throw Object.assign(Error("private synthetic denial"), { code: "EACCES" });
      }
      return open(...args);
    });
    expect(await retainCollectorWarning("capture-terminal")).toBe(false);
    expect(attempts).toBe(1);
    opening.mockRestore();
    const link = vi.spyOn(fs, "link").mockRejectedValueOnce(Object.assign(Error("uncertain"), { code: "EIO" }));
    expect(await retainCollectorWarning("capture-terminal")).toBe(false);
    expect(link).toHaveBeenCalledTimes(1);
    expect(await inspectCollectorWarningCustody(directory)).toMatchObject({
      state: "inspection-required", recordFiles: 0, pendingFiles: 1, writerLockPresent: false,
    });
  });
  it("inspects blocked storage without reading or changing retained private bytes", async () => {
    await fs.writeFile(path.join(directory, ".writer.lock"), "private owner detail", { mode: 0o600 });
    await fs.writeFile(path.join(directory, `.pending-${randomUUID()}`), "private partial payload", { mode: 0o600 });
    await fs.writeFile(path.join(directory, `${randomUUID()}.json`), "invalid private record", { mode: 0o600 });
    await fs.symlink("/unread/private/target", path.join(directory, "private-name"));
    const before = await fs.readdir(directory);
    const result = await inspectCollectorWarningCustody(directory);
    expect(result).toMatchObject({ state: "inspection-required", writerLockPresent: true,
      pendingFiles: 1, recordFiles: 1, unsafeEntries: 1, authenticated: false,
      queueState: "not-observable-from-this-reader" });
    expect(JSON.stringify(result)).not.toMatch(/private owner|private partial|private record|private-name|unread/);
    const cli = await exec(process.execPath, ["--import", "tsx", "scripts/read-audit-warning-custody.ts", directory, "--status"],
      { cwd: process.cwd(), env: { PATH: process.env.PATH, HOME: os.tmpdir() }, timeout: 10000 });
    expect(JSON.parse(cli.stdout)).toEqual(result);
    expect(await fs.readdir(directory)).toEqual(before);
    expect(await fs.readFile(path.join(directory, ".writer.lock"), "utf8")).toBe("private owner detail");
    await expect(readCollectorWarningCustody(directory)).rejects.toThrow();
  });
  it("bounds metadata inspection without promoting incomplete counts to availability", async () => {
    for (let n = 0; n < 1028; n++) await fs.writeFile(path.join(directory, `unrecognized-${n}`), "", { mode: 0o600 });
    expect(await inspectCollectorWarningCustody(directory)).toMatchObject({
      state: "inspection-required", inspectedEntries: 1026, scanLimited: true,
    });
    expect(await fs.readdir(directory)).toHaveLength(1028);
  });
  it("does not enable storage or accept unsafe directories through diagnostic mode", async () => {
    expect(await inspectCollectorWarningCustody(directory)).toMatchObject({
      state: "metadata-only", recordFiles: 0, authenticated: false,
    });
    await fs.chmod(directory, 0o755);
    await expect(inspectCollectorWarningCustody(directory)).rejects.toThrow();
    await expect(inspectCollectorWarningCustody(path.join(directory, "missing"))).rejects.toThrow();
  });
  it("rejects symlink directories and permissive directories", async () => {
    const link = `${directory}-link`;
    await fs.symlink(directory, link);
    try {
      vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", link);
      expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(false);
      await expect(readCollectorWarningCustody(link)).rejects.toThrow();
    } finally { await fs.unlink(link); }
    vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", directory);
    await fs.chmod(directory, 0o755);
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(false);
    await expect(readCollectorWarningCustody(directory)).rejects.toThrow();
  });
  it.each(["symlink", "hardlink", "permissive", "partial"] as const)("refuses %s record readback", async kind => {
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(true);
    const [name] = await fs.readdir(directory);
    const filename = path.join(directory, name!);
    if (kind === "hardlink") await fs.link(filename, path.join(directory, `${randomUUID()}.json`));
    if (kind === "permissive") await fs.chmod(filename, 0o644);
    if (kind === "partial") await fs.writeFile(filename, '{"schema":');
    if (kind === "symlink") {
      await fs.rename(filename, `${filename}.saved`);
      await fs.symlink(`${filename}.saved`, filename);
    }
    await expect(readCollectorWarningCustody(directory)).rejects.toThrow();
  });
  it("leaves unconfirmed candidate bytes visible when file synchronization fails", async () => {
    const open = fs.open.bind(fs);
    vi.spyOn(fs, "open").mockImplementation(async (...args) => {
      const handle = await open(...args);
      if (String(args[0]).includes(".pending-")) vi.spyOn(handle, "sync").mockRejectedValueOnce(Error("synthetic private I/O detail"));
      return handle;
    });
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(false);
    expect((await fs.readdir(directory)).filter(n => n.startsWith(".pending-"))).toHaveLength(1);
    await expect(readCollectorWarningCustody(directory)).rejects.toThrow();
    expect(process.emitWarning).not.toHaveBeenCalledWith(expect.stringContaining("private I/O detail"), expect.anything());
  });
  it("never overlaps same-process writes and limits readback without acknowledging records", async () => {
    const result = await Promise.all(Array.from({ length: 10 }, () => retainCollectorWarning("capture-terminal")));
    expect(result.every(Boolean)).toBe(true);
    expect(await readCollectorWarningCustody(directory, 2)).toMatchObject({ listedRecords: 10, limited: true });
    expect((await readCollectorWarningCustody(directory, 1024)).observations).toHaveLength(10);
    expect((await fs.readdir(directory))).toHaveLength(10);
    await expect(readCollectorWarningCustody(directory, 1025)).rejects.toThrow();
  });
  it("retains records after independent writer processes exit without shared memory or PostgreSQL", async () => {
    const args = ["--import", "tsx", "--input-type=module", "-e",
      'import {retainCollectorWarning} from "./src/services/auditWarningCustody.ts"; console.log(JSON.stringify(await retainCollectorWarning("delivery-unconfirmed")));'];
    const results = await Promise.all(Array.from({ length: 4 }, () => exec(process.execPath, args,
      { cwd: process.cwd(), env: { PATH: process.env.PATH, HOME: os.tmpdir(), GP_AUDIT_WARNING_CUSTODY_DIR: directory }, timeout: 15000 })));
    const accepted = results.filter(r => JSON.parse(r.stdout)).length;
    expect(accepted).toBeGreaterThan(0);
    const records = await readCollectorWarningCustody(directory);
    expect(records.listedRecords).toBe(accepted);
    expect(new Set(records.observations.map(r => r.sessionId)).size).toBe(accepted);
    expect((await fs.readdir(directory))).toHaveLength(accepted);
  });
  it("acknowledges only after file sync, exclusive publication and directory sync", async () => {
    const steps: string[] = [];
    const open = fs.open.bind(fs), link = fs.link.bind(fs);
    vi.spyOn(fs, "open").mockImplementation(async (...args) => {
      const handle = await open(...args);
      const sync = handle.sync.bind(handle);
      if (String(args[0]).includes(".pending-") || String(args[0]) === directory) {
        vi.spyOn(handle, "sync").mockImplementation(async () => {
          steps.push(String(args[0]) === directory ? "directory-sync" : "file-sync");
          await sync();
        });
      }
      return handle;
    });
    vi.spyOn(fs, "link").mockImplementation(async (...args) => {
      steps.push("exclusive-publication"); await link(...args);
    });
    expect(await retainCollectorWarning("capture-terminal")).toBe(true);
    expect(steps).toEqual(["file-sync", "exclusive-publication", "directory-sync", "directory-sync"]);
  });
  it.each(["write", "publish", "directory-sync"] as const)("reports unconfirmed custody after %s failure", async failure => {
    const open = fs.open.bind(fs);
    vi.spyOn(fs, "open").mockImplementation(async (...args) => {
      const handle = await open(...args);
      if (failure === "write" && String(args[0]).includes(".pending-"))
        vi.spyOn(handle, "writeFile").mockRejectedValueOnce(Error("private synthetic write failure"));
      if (failure === "directory-sync" && String(args[0]) === directory)
        vi.spyOn(handle, "sync").mockRejectedValueOnce(Error("private synthetic sync failure"));
      return handle;
    });
    if (failure === "publish") vi.spyOn(fs, "link").mockRejectedValueOnce(Error("private synthetic publication failure"));
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(false);
    const retained = await fs.readdir(directory);
    expect(retained).toHaveLength(1);
    expect(process.emitWarning).toHaveBeenCalledWith(expect.any(String), { code: "GP_AUDIT_WARNING_CUSTODY_UNCONFIRMED" });
    if (failure !== "directory-sync") await expect(readCollectorWarningCustody(directory)).rejects.toThrow();
  });
  it("refuses foreign ownership and relative paths without changing them", async () => {
    vi.spyOn(process, "getuid").mockReturnValue(process.getuid() + 1);
    expect(await retainCollectorWarning("capture-terminal")).toBe(false);
    expect(await fs.readdir(directory)).toEqual([]);
    vi.restoreAllMocks();
    vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", "./relative");
    vi.spyOn(process, "emitWarning").mockImplementation(() => undefined);
    expect(await retainCollectorWarning("capture-terminal")).toBe(false);
  });
  it("returns no partial CLI output for invalid retained records", async () => {
    expect(await retainCollectorWarning("delivery-unconfirmed")).toBe(true);
    const [name] = await fs.readdir(directory);
    await fs.writeFile(path.join(directory, name!), '{"private":"never print this"}\n');
    try {
      await exec(process.execPath, ["--import", "tsx", "scripts/read-audit-warning-custody.ts", directory],
        { cwd: process.cwd(), env: { PATH: process.env.PATH, HOME: os.tmpdir() }, timeout: 10000 });
      throw Error("invalid readback unexpectedly succeeded");
    } catch (error) {
      expect(error).toMatchObject({ code: 1, stdout: "" });
      expect((error as { stderr: string }).stderr).not.toContain("never print this");
    }
  });
  it("rejects a private directory beneath a writable non-sticky ancestor", async () => {
    const parent = path.join(directory, "unsafe-parent"), child = path.join(parent, "private");
    await fs.mkdir(parent); await fs.chmod(parent, 0o777);
    await fs.mkdir(child, { mode: 0o700 });
    vi.stubEnv("GP_AUDIT_WARNING_CUSTODY_DIR", child);
    expect(await retainCollectorWarning("capture-terminal")).toBe(false);
    await expect(readCollectorWarningCustody(child)).rejects.toThrow();
    expect(await fs.readdir(child)).toEqual([]);
  });
});
