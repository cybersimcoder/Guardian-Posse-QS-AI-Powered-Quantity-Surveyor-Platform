// ── Module-integrity smoke: spiderclaw-core route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { afterEach, describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  appendSpiderClawJournalEvent,
  exportSpiderClawJournal,
  isLoopbackRequest,
  isSpiderClawReceiptAck,
  MAX_JOURNAL_BYTES,
  replayPendingSpiderClawEvents,
  spiderClawDeliveryStatus,
  validateSpiderClawReceiptEndpoint,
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

  it("replays the exact persisted event after outage and clears it only on a matching event-specific receipt", async () => {
    const stateDir = temporaryStateDir();
    const original = appendSpiderClawJournalEvent(stateDir, "workflow.completed", {
      outputHash: "e".repeat(64), outcome: "completed",
    });
    const attempts: Array<{ sourceId: string; event: unknown }> = [];
    const options = {
      sourceId: "node-a",
      sourceKey: "test-only-key",
      endpoint: "https://hub.test/api/spiderclaw/receipts/intake",
      send: async (_url: string, init: RequestInit) => {
        const body = JSON.parse(String(init.body)) as { sourceId: string; event: unknown };
        attempts.push(body);
        return new Response(JSON.stringify({
          ack: "spiderclaw-event-received-v1",
          sourceId: body.sourceId,
          eventId: original.eventId,
          eventHash: original.hash,
        }), { status: 200 });
      },
    };

    const first = await replayPendingSpiderClawEvents(stateDir, {
      ...options,
      send: async () => new Response("unavailable", { status: 503 }),
    });
    expect(first.pendingInBatch).toBe(1);
    expect(spiderClawDeliveryStatus(stateDir).pendingCount).toBe(1);

    const recovered = await replayPendingSpiderClawEvents(stateDir, options);
    expect(recovered.receivedCount).toBe(1);
    expect(recovered.pendingInBatch).toBe(0);
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toEqual({ sourceId: "node-a", event: original });
    expect(exportSpiderClawJournal(stateDir).events[0]).toEqual(original);
    expect(spiderClawDeliveryStatus(stateDir).receivedCount).toBe(1);
  });

  it("coalesces sustained outage evidence without growing the immutable journal", async () => {
    const stateDir = temporaryStateDir();
    const original = appendSpiderClawJournalEvent(stateDir, "workflow.completed");
    const file = path.join(stateDir, "governance-journal", "events.jsonl");
    const initialSize = fs.statSync(file).size;
    let sends = 0;
    const options = {
      sourceId: "node-a", sourceKey: "test-only-key", endpoint: "https://hub.test/intake",
      send: async () => {
        sends++;
        return new Response("unavailable", { status: 503 });
      },
    };

    for (let attempt = 0; attempt < 20; attempt++) {
      const result = await replayPendingSpiderClawEvents(stateDir, options);
      expect(result.pendingInBatch).toBe(1);
      expect(result.attemptedCount).toBe(1);
    }

    const journal = exportSpiderClawJournal(stateDir);
    expect(sends).toBe(20);
    expect(journal.events).toEqual([original]);
    expect(fs.statSync(file).size).toBe(initialSize);
    expect(journal.delivery.pendingEventIds).toEqual([original.eventId]);
    expect(verifySpiderClawJournal(stateDir).valid).toBe(true);
  });

  it("fails closed at the journal storage ceiling without altering undelivered records", () => {
    const stateDir = temporaryStateDir();
    const original = appendSpiderClawJournalEvent(stateDir, "workflow.completed");
    const file = path.join(stateDir, "governance-journal", "events.jsonl");
    const originalContents = fs.readFileSync(file);
    const sparse = fs.openSync(file, "r+");
    fs.ftruncateSync(sparse, MAX_JOURNAL_BYTES + 1);
    fs.closeSync(sparse);

    expect(verifySpiderClawJournal(stateDir).valid).toBe(false);
    expect(() => appendSpiderClawJournalEvent(stateDir, "workflow.started")).toThrow(/storage limit/);
    expect(fs.statSync(file).size).toBe(MAX_JOURNAL_BYTES + 1);
    expect(fs.readFileSync(file).subarray(0, originalContents.length)).toEqual(originalContents);
    expect(original.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(originalContents.length).toBeGreaterThan(0);
  });

  it("does not clear pending status for generic 2xx or mismatched event acknowledgements", async () => {
    const stateDir = temporaryStateDir();
    const event = appendSpiderClawJournalEvent(stateDir, "lace.completed");
    const replies = [
      { ok: true },
      { ack: "spiderclaw-event-received-v1", sourceId: "other-node", eventId: event.eventId, eventHash: event.hash },
      { ack: "spiderclaw-event-received-v1", sourceId: "node-a", eventId: "00000000-0000-4000-8000-000000000000", eventHash: event.hash },
    ];
    for (const reply of replies) {
      await replayPendingSpiderClawEvents(stateDir, {
        sourceId: "node-a", sourceKey: "test-only-key", endpoint: "https://hub.test/intake",
        send: async () => new Response(JSON.stringify(reply), { status: 200 }),
      });
      expect(spiderClawDeliveryStatus(stateDir).pendingCount).toBe(1);
      expect(spiderClawDeliveryStatus(stateDir).receivedCount).toBe(0);
    }
  });

  it("checks every source, event ID and hash component of a receipt acknowledgement", () => {
    const expected = { sourceId: "node-a", eventId: "event-id", eventHash: "f".repeat(64) };
    expect(isSpiderClawReceiptAck({
      ack: "spiderclaw-event-received-v1", ...expected,
    }, expected)).toBe(true);
    expect(isSpiderClawReceiptAck({
      ack: "spiderclaw-event-received-v1", ...expected, eventHash: "0".repeat(64),
    }, expected)).toBe(false);
  });

  it("rejects remote plain HTTP before sending credentials while allowing HTTPS and loopback HTTP", async () => {
    expect(() => validateSpiderClawReceiptEndpoint("http://relay.example/intake")).toThrow(/requires HTTPS/);
    expect(validateSpiderClawReceiptEndpoint("https://relay.example/intake").protocol).toBe("https:");
    expect(validateSpiderClawReceiptEndpoint("http://127.0.0.1:8080/intake").protocol).toBe("http:");
    expect(validateSpiderClawReceiptEndpoint("http://[::1]:8080/intake").protocol).toBe("http:");
    const stateDir = temporaryStateDir();
    appendSpiderClawJournalEvent(stateDir, "workflow.completed");
    let sends = 0;
    await expect(replayPendingSpiderClawEvents(stateDir, {
      sourceId: "node-a", sourceKey: "must-not-leak", endpoint: "http://remote.example/intake",
      send: async () => { sends++; return new Response("ok"); },
    })).rejects.toThrow(/requires HTTPS/);
    expect(sends).toBe(0);
  });

  it("prevents overlapping replays for a journal and limits each delivery batch", async () => {
    const stateDir = temporaryStateDir();
    for (let index = 0; index < 7; index++) {
      appendSpiderClawJournalEvent(stateDir, `batch.event.${index}`);
    }
    let sends = 0;
    let finishSend!: (response: Response) => void;
    const send = async () => {
      sends++;
      if (sends > 1) return new Response("unavailable", { status: 503 });
      return new Promise<Response>((resolve) => { finishSend = resolve; });
    };
    const options = {
      sourceId: "node-a", sourceKey: "test-only-key", endpoint: "https://hub.test/intake",
      maxBatchSize: 3, send,
    };
    const first = replayPendingSpiderClawEvents(stateDir, options);
    const second = replayPendingSpiderClawEvents(stateDir, options);
    expect(sends).toBe(1);
    finishSend(new Response("unavailable", { status: 503 }));
    const [one, two] = await Promise.all([first, second]);
    expect(one).toBe(two);
    expect(one.attemptedCount).toBe(3);
    expect(one.batchLimitReached).toBe(true);
    expect(one.pendingInBatch).toBe(3);
  });

  it("rejects proxy-forwarded non-loopback clients from loopback-only journal endpoints", () => {
    expect(isLoopbackRequest({
      socket: { remoteAddress: "127.0.0.1" }, ip: "203.0.113.12",
    } as never)).toBe(false);
    expect(isLoopbackRequest({
      socket: { remoteAddress: "::ffff:127.0.0.1" }, ip: "::1",
    } as never)).toBe(true);
  });

  it("automatically replays a newly journaled event when a configured loopback Hub is available", async () => {
    const stateDir = temporaryStateDir();
    const prior = {
      sourceId: process.env.SPIDERCLAW_SOURCE_ID,
      sourceKey: process.env.SPIDERCLAW_SOURCE_KEY,
      endpoint: process.env.SPIDERCLAW_HUB_RECEIPT_URL,
    };
    const server = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const envelope = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
        sourceId: string; event: { eventId: string; hash: string };
      };
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        ack: "spiderclaw-event-received-v1",
        sourceId: envelope.sourceId,
        eventId: envelope.event.eventId,
        eventHash: envelope.event.hash,
      }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test Hub failed to bind");
    process.env.SPIDERCLAW_SOURCE_ID = "automatic-test-node";
    process.env.SPIDERCLAW_SOURCE_KEY = "automatic-test-key";
    process.env.SPIDERCLAW_HUB_RECEIPT_URL = `http://127.0.0.1:${address.port}/intake`;
    try {
      const event = appendSpiderClawJournalEvent(stateDir, "workflow.completed");
      const deadline = Date.now() + 5_000;
      while (spiderClawDeliveryStatus(stateDir).receivedCount === 0 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      expect(spiderClawDeliveryStatus(stateDir).receivedEventIds).toContain(event.eventId);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (prior.sourceId === undefined) delete process.env.SPIDERCLAW_SOURCE_ID;
      else process.env.SPIDERCLAW_SOURCE_ID = prior.sourceId;
      if (prior.sourceKey === undefined) delete process.env.SPIDERCLAW_SOURCE_KEY;
      else process.env.SPIDERCLAW_SOURCE_KEY = prior.sourceKey;
      if (prior.endpoint === undefined) delete process.env.SPIDERCLAW_HUB_RECEIPT_URL;
      else process.env.SPIDERCLAW_HUB_RECEIPT_URL = prior.endpoint;
    }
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
