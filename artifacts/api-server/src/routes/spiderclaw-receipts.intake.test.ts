import { createHash } from "node:crypto";
import { createServer } from "node:http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { databaseQuery } = vi.hoisted(() => ({ databaseQuery: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query: databaseQuery } }));

import spiderclawReceiptRouter from "./spiderclaw-receipts.js";

const originalSourceKeys = process.env.SPIDERCLAW_HUB_SOURCE_KEYS;
const sourceKey = "a-source-specific-test-key-that-is-long-enough";

function makeEvent() {
  const body = {
    sequence: 1,
    timestamp: "2025-01-01T00:00:00.000Z",
    eventId: "22222222-2222-4222-8222-222222222222",
    event: "workflow.completed",
    previousHash: null,
    metadata: { outputHash: "b".repeat(64), outcome: "completed" },
  };
  return { ...body, hash: createHash("sha256").update(JSON.stringify(body)).digest("hex") };
}

async function withReceiptApi<T>(run: (url: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use(spiderclawReceiptRouter);
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server failed to bind");
  try {
    return await run(`http://127.0.0.1:${address.port}/spiderclaw/receipts/intake`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

describe("SpiderClaw Hub receipt intake", () => {
  beforeEach(() => {
    process.env.SPIDERCLAW_HUB_SOURCE_KEYS = JSON.stringify({ "node-a": sourceKey, "node-b": "b-source-specific-test-key-that-is-long-enough" });
    databaseQuery.mockReset();
  });
  afterEach(() => {
    if (originalSourceKeys === undefined) delete process.env.SPIDERCLAW_HUB_SOURCE_KEYS;
    else process.env.SPIDERCLAW_HUB_SOURCE_KEYS = originalSourceKeys;
  });

  it("authenticates a key for its bound source and idempotently returns the same event receipt", async () => {
    const persisted = new Map<string, { receipt_id: string; received_at: string; event_hash: string; event_json: string }>();
    databaseQuery.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.includes("CREATE TABLE")) return { rows: [] };
      if (sql.includes("INSERT INTO spiderclaw_event_receipts")) {
        const [sourceId, eventId, eventHash, eventJson, receiptId] = values as string[];
        const key = `${sourceId}:${eventId}`;
        if (persisted.has(key)) return { rows: [] };
        persisted.set(key, {
          receipt_id: receiptId, received_at: "2025-01-01T00:00:01.000Z",
          event_hash: eventHash, event_json: eventJson,
        });
        return { rows: [{ receipt_id: receiptId, received_at: "2025-01-01T00:00:01.000Z" }] };
      }
      if (sql.includes("SELECT receipt_id, received_at, event_hash, event_json")) {
        const [sourceId, eventId] = values as string[];
        const row = persisted.get(`${sourceId}:${eventId}`);
        return { rows: row ? [row] : [] };
      }
      throw new Error("Unexpected receipt-store query");
    });

    await withReceiptApi(async (url) => {
      const event = makeEvent();
      const headers = {
        "Content-Type": "application/json",
        "X-SpiderClaw-Source": "node-a",
        "X-SpiderClaw-Key": sourceKey,
      };
      const send = () => fetch(url, { method: "POST", headers, body: JSON.stringify({ sourceId: "node-a", event }) });
      const first = await send();
      const firstAck = await first.json();
      const duplicate = await send();
      const duplicateAck = await duplicate.json();
      expect(first.status).toBe(201);
      expect(duplicate.status).toBe(200);
      expect(duplicateAck).toEqual(firstAck);
      expect(firstAck).toMatchObject({
        ack: "spiderclaw-event-received-v1", sourceId: "node-a",
        eventId: event.eventId, eventHash: event.hash,
      });

      const wrongSource = await fetch(url, {
        method: "POST",
        headers: { ...headers, "X-SpiderClaw-Source": "node-b" },
        body: JSON.stringify({ sourceId: "node-b", event }),
      });
      expect(wrongSource.status).toBe(401);
    });
  });
});