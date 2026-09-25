// ── Module-integrity smoke: spiderclaw-core route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { afterEach, describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  appendSpiderClawJournalEvent,
  exportSpiderClawJournal,
  verifySpiderClawJournal,
} from "./spiderclaw-core.js";

const tempDirs: string[] = [];

function temporaryStateDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "spiderclaw-journal-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("spiderclaw-core route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./spiderclaw-core.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });

  it("persists an offline event across restart and exports only metadata", () => {
    const stateDir = temporaryStateDir();
    appendSpiderClawJournalEvent(stateDir, "pipeline.push.started", {
      eventHash: "a".repeat(64), outcome: "offline",
    });

    // A second invocation models a process restart: sequence and head are recovered
    // from disk rather than from module-local state.
    appendSpiderClawJournalEvent(stateDir, "pipeline.retry.http_accepted", {
      eventHash: "a".repeat(64), outcome: "http_accepted",
    });
    const exported = exportSpiderClawJournal(stateDir);

    expect(exported.verification.valid).toBe(true);
    expect(exported.events.map((event) => event.event)).toEqual([
      "pipeline.push.started",
      "pipeline.retry.http_accepted",
    ]);
    expect(exported.events[1].sequence).toBe(2);
    expect(exported.label).toBe("hash-linked; not externally anchored");
    expect(JSON.stringify(exported)).not.toContain("relay secret or payload");
    expect(fs.statSync(path.join(stateDir, "governance-journal")).mode & 0o777).toBe(0o700);
    expect(fs.statSync(path.join(stateDir, "governance-journal", "events.jsonl")).mode & 0o777).toBe(0o600);
  });

  it("detects tampering and refuses to append to a broken chain", () => {
    const stateDir = temporaryStateDir();
    appendSpiderClawJournalEvent(stateDir, "workflow.started", { taskHash: "b".repeat(64) });
    const file = path.join(stateDir, "governance-journal", "events.jsonl");
    const event = JSON.parse(fs.readFileSync(file, "utf8")) as { metadata: { taskHash: string } };
    event.metadata.taskHash = "tampered";
    fs.writeFileSync(file, `${JSON.stringify(event)}\n`);

    expect(verifySpiderClawJournal(stateDir).valid).toBe(false);
    expect(() => appendSpiderClawJournalEvent(stateDir, "workflow.completed")).toThrow();
  });

  it("records retry outcomes without persisting request bodies or relay credentials", () => {
    const stateDir = temporaryStateDir();
    const eventHash = "c".repeat(64);
    appendSpiderClawJournalEvent(stateDir, "pipeline.retry.started", { eventHash, outcome: "retrying" });
    appendSpiderClawJournalEvent(stateDir, "pipeline.retry.failed", { eventHash, outcome: "unreachable" });
    const file = fs.readFileSync(path.join(stateDir, "governance-journal", "events.jsonl"), "utf8");

    expect(file).toContain("pipeline.retry.started");
    expect(file).toContain("pipeline.retry.failed");
    expect(file).not.toContain("relay secret or payload");
    expect(() => appendSpiderClawJournalEvent(
      stateDir, "unsafe", { payload: "raw relay body" } as unknown as Parameters<typeof appendSpiderClawJournalEvent>[2],
    )).toThrow();
  });

  it("serializes competing writer processes and fails closed on an abandoned lock", async () => {
    const stateDir = temporaryStateDir();
    const gatePath = path.join(stateDir, "start-writers");
    const moduleUrl = pathToFileURL(path.resolve(process.cwd(), "src/routes/spiderclaw-core.ts")).href;
    const workerCode = `
      import { appendSpiderClawJournalEvent } from ${JSON.stringify(moduleUrl)};
      import * as fs from "node:fs";
      const [directory, readyPath, gate, eventName] = process.argv.slice(1);
      fs.writeFileSync(readyPath, "ready");
      while (!fs.existsSync(gate)) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
      try {
        appendSpiderClawJournalEvent(directory, eventName, { eventHash: "d".repeat(64) });
        process.exit(0);
      } catch (error) {
        process.exit(error instanceof Error && error.message.includes("Journal lock exists") ? 3 : 4);
      }
    `;
    const workers = ["writer.one", "writer.two"].map((eventName) => {
      const readyPath = path.join(stateDir, `${eventName}.ready`);
      return {
        readyPath,
        child: spawn(process.execPath, [
          "--import", "tsx", "--input-type=module", "-e", workerCode,
          stateDir, readyPath, gatePath, eventName,
        ], { cwd: process.cwd(), stdio: "ignore" }),
      };
    });

    const deadline = Date.now() + 15_000;
    while (!workers.every(({ readyPath }) => fs.existsSync(readyPath)) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const bothReady = workers.every(({ readyPath }) => fs.existsSync(readyPath));
    fs.writeFileSync(gatePath, "go");
    const exits = await Promise.all(workers.map(({ child }) => new Promise<number | null>((resolve) => {
      child.once("close", (code) => resolve(code));
    })));
    expect(bothReady).toBe(true);
    expect(exits.every((code) => code === 0 || code === 3)).toBe(true);
    expect(exits.some((code) => code === 0)).toBe(true);
    expect(verifySpiderClawJournal(stateDir).valid).toBe(true);
    expect(exportSpiderClawJournal(stateDir).events.length).toBe(exits.filter((code) => code === 0).length);

    const lockPath = path.join(stateDir, "governance-journal", "events.lock");
    fs.writeFileSync(lockPath, JSON.stringify({ pid: 99999999, createdAt: "2000-01-01T00:00:00.000Z" }), { mode: 0o600 });
    expect(verifySpiderClawJournal(stateDir).valid).toBe(false);
    expect(verifySpiderClawJournal(stateDir).error).toContain("manual recovery");
    expect(() => appendSpiderClawJournalEvent(stateDir, "after.restart")).toThrow("manual recovery");
    // Simulate an operator validating/removing the stale lock, then restarting.
    fs.unlinkSync(lockPath);
    appendSpiderClawJournalEvent(stateDir, "after.manual.recovery");
    expect(verifySpiderClawJournal(stateDir).valid).toBe(true);
  });
});
