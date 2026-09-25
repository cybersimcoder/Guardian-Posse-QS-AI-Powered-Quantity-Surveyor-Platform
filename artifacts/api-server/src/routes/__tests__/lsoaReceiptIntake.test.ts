import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";

const harness = vi.hoisted(() => {
  const receipts: Array<{
    sessionId: string;
    actionId: string;
    seq: number;
    priorHash: string | null;
    chainHash: string;
    payloadHash: string;
  }> = [];
  const credentialHash = "0f007385b6f9d4b7eeb2748605afe1a984a0a3bfa3f014d09e2a784ce9e5cd1a";
  const client = {
    query: vi.fn(async (sql: string, values: unknown[] = []) => {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK"
        || sql.includes("pg_advisory_xact_lock") || sql.startsWith("UPDATE lsoa_sessions")) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("FROM lsoa_session_relay_credentials")) {
        return {
          rows: values[0] === "session-for-receipt-test" && values[1] === credentialHash ? [{ ok: true }] : [],
          rowCount: values[0] === "session-for-receipt-test" && values[1] === credentialHash ? 1 : 0,
        };
      }
      if (sql.includes("SELECT action_id, chain_seq, payload_hash")) {
        const [sessionId, actionId, seq] = values as [string, string, number];
        return {
          rows: receipts.filter((item) => item.sessionId === sessionId
            && (item.actionId === actionId || item.seq === seq)).map((item) => ({
              action_id: item.actionId,
              chain_seq: item.seq,
              payload_hash: item.payloadHash,
            })),
          rowCount: receipts.filter((item) => item.sessionId === sessionId
            && (item.actionId === actionId || item.seq === seq)).length,
        };
      }
      if (sql.includes("SELECT chain_seq, chain_hash")) {
        const latest = receipts.filter((item) => item.sessionId === values[0])
          .sort((a, b) => b.seq - a.seq)[0];
        return { rows: latest ? [{ chain_seq: latest.seq, chain_hash: latest.chainHash }] : [], rowCount: latest ? 1 : 0 };
      }
      if (sql.includes("INSERT INTO lsoa_receipt_intake")) {
        const [sessionId, actionId, seq, priorHash, chainHash, payloadHash] = values as [
          string, string, number, string | null, string, string,
        ];
        receipts.push({ sessionId, actionId, seq, priorHash, chainHash, payloadHash });
        return { rows: [{ action_id: actionId }], rowCount: 1 };
      }
      throw new Error(`Unexpected receipt intake SQL: ${sql}`);
    }),
    release: vi.fn(),
  };
  return {
    receipts,
    credentialHash,
    client,
    pool: {
      query: vi.fn(async () => ({ rows: [], rowCount: 0 })),
      connect: vi.fn(async () => client),
    },
  };
});

vi.mock("@workspace/db", () => ({ pool: harness.pool }));

type ResponseStub = {
  statusCode: number;
  body: unknown;
  status: (code: number) => ResponseStub;
  json: (body: unknown) => ResponseStub;
};

let intakeHandler: (req: unknown, res: unknown) => Promise<void>;

beforeAll(async () => {
  const module = await import("../lsoa.js");
  const router = module.default as unknown as {
    stack: Array<{ route?: { path?: string; stack?: Array<{ handle: (req: unknown, res: unknown) => Promise<void> }> } }>;
  };
  const layer = router.stack.find((entry) => entry.route?.path === "/lsoa/receipt-intake");
  if (!layer?.route?.stack?.[0]?.handle) throw new Error("receipt intake route handler not registered");
  intakeHandler = layer.route.stack[0].handle;
});

beforeEach(() => {
  harness.receipts.splice(0);
  harness.client.query.mockClear();
});

function envelope(overrides: Record<string, unknown> = {}) {
  return {
    schema: "lsoa-governance-receipt-v1",
    actionId: crypto.randomUUID(),
    sessionId: "session-for-receipt-test",
    seq: 1,
    actionType: "chat",
    timestamp: new Date().toISOString(),
    modelProvider: "ollama",
    modelName: "local-model",
    resultHash: "1".repeat(64),
    priorHash: null,
    preSealHash: "2".repeat(64),
    chainHash: "3".repeat(64),
    keyFingerprint: "4".repeat(64),
    regulationPackVersion: "pack-v1",
    regulationPackHash: "5".repeat(64),
    ...overrides,
  };
}

async function send(body: Record<string, unknown>, options: {
  credential?: string;
  sessionId?: string;
} = {}) {
  const response: ResponseStub = {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
  await intakeHandler({
    body,
    headers: { "x-lsoa-session-id": options.sessionId ?? "session-for-receipt-test" },
    get: (header: string) => header.toLowerCase() === "authorization"
      ? options.credential ? `Bearer ${options.credential}` : undefined
      : undefined,
  }, response);
  return response;
}

describe("LSOA metadata-only receipt intake", () => {
  it("rejects public hash-shaped forgery without the one-time session credential", async () => {
    const response = await send(envelope());
    expect(response.statusCode).toBe(401);
    expect(harness.receipts).toHaveLength(0);
  });

  it("rejects a credential bound to another session", async () => {
    const otherSession = "another-session";
    const response = await send(envelope({ sessionId: otherSession }), {
      credential: "A".repeat(43),
      sessionId: otherSession,
    });
    expect(response.statusCode).toBe(401);
    expect(harness.receipts).toHaveLength(0);
  });

  it("acknowledges exact retries but rejects conflicts, replay, and chain discontinuity", async () => {
    const first = envelope();
    const accepted = await send(first, { credential: "A".repeat(43) });
    expect(accepted.statusCode).toBe(201);
    const duplicate = await send(first, { credential: "A".repeat(43) });
    expect(duplicate.statusCode).toBe(200);
    expect((duplicate.body as { duplicate: boolean }).duplicate).toBe(true);

    const conflictingReplay = await send({ ...first, chainHash: "6".repeat(64) }, {
      credential: "A".repeat(43),
    });
    expect(conflictingReplay.statusCode).toBe(409);

    const gap = envelope({
      seq: 3,
      priorHash: first.chainHash,
    });
    expect((await send(gap, { credential: "A".repeat(43) })).statusCode).toBe(409);

    const second = envelope({
      seq: 2,
      priorHash: first.chainHash,
    });
    expect((await send(second, { credential: "A".repeat(43) })).statusCode).toBe(201);
    expect(harness.receipts).toHaveLength(2);
  });
});