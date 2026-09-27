/**
 * Dedicated Hub intake for SpiderClaw's already-persisted governance events.
 * It records receipt metadata only: no action is executed and no local seal or
 * physical outcome is independently attested by this endpoint.
 */
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";

const router = Router();
const EVENT_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS spiderclaw_event_receipts (
    source_id text NOT NULL,
    event_id uuid NOT NULL,
    event_hash char(64) NOT NULL,
    event_json text NOT NULL,
    receipt_id uuid NOT NULL UNIQUE,
    received_at timestamptz NOT NULL DEFAULT NOW(),
    PRIMARY KEY (source_id, event_id)
  )
`;
let tableReady: Promise<void> | undefined;

type SpiderClawIntakeEvent = {
  sequence: number;
  timestamp: string;
  eventId: string;
  event: string;
  previousHash: string | null;
  metadata: Record<string, string | number | boolean | null>;
  hash: string;
};

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function getConfiguredSourceKeys(): Record<string, string> | null {
  const raw = process.env.SPIDERCLAW_HUB_SOURCE_KEYS;
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const entries = Object.entries(parsed);
    if (!entries.length || entries.some(([id, key]) =>
      !/^[A-Za-z0-9._:-]{1,160}$/.test(id) || typeof key !== "string" || key.length < 16)) return null;
    return parsed as Record<string, string>;
  } catch {
    return null;
  }
}

function isEqualSecret(actual: string, expected: string): boolean {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

export function validateSpiderClawIntakeEvent(input: unknown): SpiderClawIntakeEvent | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  const keys = ["sequence", "timestamp", "eventId", "event", "previousHash", "metadata", "hash"];
  if (Object.keys(value).length !== keys.length || Object.keys(value).some((key) => !keys.includes(key))) return null;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!Number.isSafeInteger(value.sequence) || Number(value.sequence) < 1
    || typeof value.timestamp !== "string" || !Number.isFinite(Date.parse(value.timestamp))
    || typeof value.eventId !== "string" || !uuid.test(value.eventId)
    || typeof value.event !== "string" || !/^[a-z][a-z0-9_.-]{0,79}$/.test(value.event)
    || !(value.previousHash === null || (typeof value.previousHash === "string" && /^[a-f0-9]{64}$/i.test(value.previousHash)))
    || !value.metadata || typeof value.metadata !== "object" || Array.isArray(value.metadata)
    || typeof value.hash !== "string" || !/^[a-f0-9]{64}$/i.test(value.hash)) return null;
  const metadata = value.metadata as Record<string, unknown>;
  const hashFields = new Set(["requestHash", "workflowHash", "taskHash", "contextHash", "outputHash", "eventHash", "topologyHash", "configHash", "deliveryEventHash"]);
  const outcomes = new Set(["started", "completed", "executed", "failed", "http_accepted", "rejected", "unreachable", "timed_out", "reachable", "offline", "retrying", "model_error", "received"]);
  const targets = new Set(["local-ollama", "gpcybersecurity.com", "otcomply.com", "gpcybersecurity", "otcomply"]);
  for (const [key, field] of Object.entries(metadata)) {
    const isHash = hashFields.has(key) && typeof field === "string" && /^[a-f0-9]{64}$/i.test(field);
    const isTarget = key === "target" && typeof field === "string" && targets.has(field);
    const isOutcome = key === "outcome" && typeof field === "string" && outcomes.has(field);
    const isSource = key === "sourceId" && typeof field === "string" && /^[A-Za-z0-9._:-]{1,160}$/.test(field);
    const isNumber = ["recordCount", "httpStatus"].includes(key) && typeof field === "number" && Number.isFinite(field);
    const isDeliveryId = key === "deliveryEventId" && typeof field === "string" && uuid.test(field);
    if (!(isHash || isTarget || isOutcome || isSource || isNumber || isDeliveryId)) return null;
  }
  const eventBody = {
    sequence: value.sequence as number,
    timestamp: value.timestamp,
    eventId: value.eventId,
    event: value.event,
    previousHash: value.previousHash as string | null,
    metadata: metadata as SpiderClawIntakeEvent["metadata"],
  };
  if (sha256(JSON.stringify(eventBody)) !== value.hash.toLowerCase()) return null;
  return { ...eventBody, hash: value.hash.toLowerCase() };
}

async function ensureEventTable(): Promise<void> {
  tableReady ??= pool.query(EVENT_TABLE_SQL).then(() => undefined).catch((error) => {
    tableReady = undefined;
    throw error;
  });
  await tableReady;
}

router.post("/spiderclaw/receipts/intake", async (req: Request, res: Response) => {
  const sourceId = req.get("X-SpiderClaw-Source") ?? "";
  const sourceKey = req.get("X-SpiderClaw-Key") ?? "";
  const configured = getConfiguredSourceKeys();
  if (!configured) {
    res.status(503).json({ error: "spiderclaw_source_auth_unconfigured" });
    return;
  }
  const expectedKey = configured[sourceId];
  if (!expectedKey || !sourceKey || !isEqualSecret(sourceKey, expectedKey)) {
    res.status(401).json({ error: "spiderclaw_source_auth_failed" });
    return;
  }
  const body = req.body as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)
    || Object.keys(body).length !== 2
    || body.sourceId !== sourceId) {
    res.status(400).json({ error: "source_bound_event_envelope_required" });
    return;
  }
  const event = validateSpiderClawIntakeEvent(body.event);
  if (!event) {
    res.status(400).json({ error: "invalid_spiderclaw_event" });
    return;
  }
  const eventJson = JSON.stringify(event);
  if (Buffer.byteLength(eventJson, "utf8") > 64 * 1024) {
    res.status(413).json({ error: "spiderclaw_event_too_large" });
    return;
  }
  try {
    await ensureEventTable();
    const receiptId = randomUUID();
    const inserted = await pool.query(
      `INSERT INTO spiderclaw_event_receipts (source_id, event_id, event_hash, event_json, receipt_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (source_id, event_id) DO NOTHING
       RETURNING receipt_id, received_at`,
      [sourceId, event.eventId, event.hash, eventJson, receiptId],
    );
    let result = inserted.rows[0] as { receipt_id: string; received_at: string } | undefined;
    if (!result) {
      const existing = await pool.query(
        `SELECT receipt_id, received_at, event_hash, event_json
           FROM spiderclaw_event_receipts WHERE source_id=$1 AND event_id=$2`,
        [sourceId, event.eventId],
      );
      const prior = existing.rows[0] as { receipt_id: string; received_at: string; event_hash: string; event_json: string } | undefined;
      if (!prior || prior.event_hash.trim() !== event.hash || prior.event_json !== eventJson) {
        res.status(409).json({ error: "spiderclaw_event_id_conflict" });
        return;
      }
      result = prior;
    }
    res.status(inserted.rows[0] ? 201 : 200).json({
      ack: "spiderclaw-event-received-v1",
      sourceId,
      eventId: event.eventId,
      eventHash: event.hash,
      receiptId: result.receipt_id,
      receivedAt: result.received_at,
    });
  } catch {
    res.status(503).json({ error: "spiderclaw_receipt_store_unavailable" });
  }
});

export default router;