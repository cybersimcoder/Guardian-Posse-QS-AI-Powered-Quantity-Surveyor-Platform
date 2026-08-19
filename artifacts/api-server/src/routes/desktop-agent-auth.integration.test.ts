import crypto from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  query: vi.fn(),
  enrollmentToken: "single-use-enrollment-test-token",
  nodeCredential: "node-specific-test-credential",
  nodeId: "GP-Desktop-test-node",
  lastChainSeq: 0,
  lastCrtaHash: "GENESIS",
  acceptedStores: 0,
}));

vi.mock("@workspace/db", () => ({
  pool: {
    query: (...args: unknown[]) => harness.query(...args),
  },
}));

let server: Server;
let baseUrl = "";

function hash(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function signedPayload(options: {
  seq?: number;
  prevCrtaHash?: string;
  type?: "boot" | "full";
  timestamp?: string;
} = {}) {
  const sequence = options.seq ?? 1;
  const timestamp = options.timestamp ?? new Date().toISOString();
  const unsigned = {
    nodeId: harness.nodeId,
    ts: timestamp,
    seq: sequence,
    type: options.type ?? "boot",
    sys: {
      hostname: "test-node",
      platform: "linux",
      arch: "x64",
      ipv4s: ["10.0.0.10"],
      macs: ["00:11:22:33:44:55"],
    },
  };
  const crtaHash = hash(JSON.stringify(unsigned));
  return {
    ...unsigned,
    chain: {
      prevCrtaHash: options.prevCrtaHash ?? "GENESIS",
      crtaHash,
      hmac: crypto
        .createHmac("sha256", harness.nodeCredential)
        .update(`DCSA:${harness.nodeId}:${crtaHash}:${timestamp}`)
        .digest("hex"),
      seq: sequence,
    },
  };
}

beforeAll(async () => {
  harness.query.mockResolvedValue({ rows: [], rowCount: 0 });

  const { default: router } = await import("./desktop-agent.js");
  const app = express();
  app.use(express.json());
  app.use(router);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

beforeEach(() => {
  harness.lastChainSeq = 0;
  harness.lastCrtaHash = "GENESIS";
  harness.acceptedStores = 0;
  harness.query.mockReset();
  harness.query.mockImplementation(async (sqlValue: unknown, paramsValue?: unknown) => {
    const sql = String(sqlValue);
    if (sql.includes("WITH consumed AS")) {
      const params = paramsValue as unknown[] | undefined;
      const valid = params?.[1] === hash(harness.enrollmentToken);
      return {
        rows: [{ token_valid: valid, node_id: valid ? harness.nodeId : null }],
        rowCount: 1,
      };
    }
    if (sql.includes("FROM desktop_agent_credentials")) {
      return { rows: [{ secret_hash: hash(harness.nodeCredential) }], rowCount: 1 };
    }
    if (sql.includes("WITH advanced AS")) {
      const params = paramsValue as unknown[] | undefined;
      const sequence = Number(params?.[1]);
      const crtaHash = String(params?.[2]);
      const prevCrtaHash = String(params?.[3]);
      const accepted = sequence === harness.lastChainSeq + 1
        && prevCrtaHash === harness.lastCrtaHash;
      if (accepted) {
        harness.lastChainSeq = sequence;
        harness.lastCrtaHash = crtaHash;
        harness.acceptedStores += 1;
      }
      return { rows: [{ accepted }], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  });
});

describe("desktop agent node authentication and payload integrity", () => {
  it("rejects an invalid or expired one-time enrollment token", async () => {
    const response = await fetch(`${baseUrl}/desktop/agent/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer wrong-key",
      },
      body: JSON.stringify({ nodeId: harness.nodeId }),
    });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "invalid_or_expired_desktop_enrollment_token" });
  });

  it("consumes a valid one-time token and issues a node-specific credential", async () => {
    const response = await fetch(`${baseUrl}/desktop/agent/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${harness.enrollmentToken}`,
      },
      body: JSON.stringify({ nodeId: harness.nodeId }),
    });
    expect(response.status).toBe(201);
    const body = await response.json() as {
      nodeId: string;
      credential: string;
      credentialType: string;
    };
    expect(body.nodeId).toBe(harness.nodeId);
    expect(body.credential).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(body.credential).not.toBe(harness.enrollmentToken);
    expect(body.credentialType).toBe("node-specific-bearer");

    const insert = harness.query.mock.calls.find(([sql]) => String(sql).includes("WITH consumed AS"));
    expect(insert?.[1]?.[0]).toBe(harness.nodeId);
    expect(insert?.[1]?.[1]).toMatch(/^[a-f0-9]{64}$/);
    expect(insert?.[1]?.[1]).not.toBe(harness.enrollmentToken);
    expect(insert?.[1]?.[2]).toMatch(/^[a-f0-9]{64}$/);
    expect(insert?.[1]?.[2]).not.toBe(body.credential);
  });

  it("rejects a tampered payload even when the node credential is valid", async () => {
    const payload = signedPayload();
    payload.sys.hostname = "tampered-after-signing";
    const response = await fetch(`${baseUrl}/desktop/agent/boot`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${harness.nodeCredential}`,
      },
      body: JSON.stringify(payload),
    });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      ok: false,
      error: "desktop_payload_hash_mismatch",
    });
    expect(harness.query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO desktop_telemetry"))).toBe(false);
  });

  it("stores authenticated telemetry with explicit integrity markers", async () => {
    const response = await fetch(`${baseUrl}/desktop/agent/boot`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${harness.nodeCredential}`,
      },
      body: JSON.stringify(signedPayload()),
    });
    expect(response.status).toBe(200);
    const body = await response.json() as { ok: boolean; receipt: { hmac: string } };
    expect(body.ok).toBe(true);
    expect(body.receipt.hmac).toMatch(/^[a-f0-9]{64}$/);

    const atomicStore = harness.query.mock.calls.find(([sql]) => String(sql).includes("WITH advanced AS"));
    expect(String(atomicStore?.[0])).toContain("last_chain_seq + 1 = $2");
    expect(String(atomicStore?.[0])).toContain("last_crta_hash = $4");
    expect(String(atomicStore?.[0])).toContain("'node-credential',TRUE");
    expect(harness.acceptedStores).toBe(1);
  });

  it("rejects a duplicate live payload without storing it twice", async () => {
    const payload = signedPayload();
    const send = () => fetch(`${baseUrl}/desktop/agent/boot`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${harness.nodeCredential}`,
      },
      body: JSON.stringify(payload),
    });

    expect((await send()).status).toBe(200);
    const replay = await send();
    expect(replay.status).toBe(409);
    expect(await replay.json()).toEqual({
      ok: false,
      error: "desktop_chain_replay_or_out_of_order",
    });
    expect(harness.acceptedStores).toBe(1);
  });

  it("rejects an out-of-order live payload with the wrong predecessor", async () => {
    const response = await fetch(`${baseUrl}/desktop/agent/telemetry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${harness.nodeCredential}`,
      },
      body: JSON.stringify(signedPayload({
        seq: 2,
        prevCrtaHash: "GENESIS",
        type: "full",
      })),
    });

    expect(response.status).toBe(409);
    expect(harness.acceptedStores).toBe(0);
  });

  it("accepts ordered offline recovery and rejects a repeated item durably", async () => {
    const first = signedPayload({
      timestamp: new Date(Date.now() - 24 * 60 * 60_000).toISOString(),
    });
    const second = signedPayload({
      seq: 2,
      prevCrtaHash: first.chain.crtaHash,
      type: "full",
      timestamp: new Date(Date.now() - 23 * 60 * 60_000).toISOString(),
    });

    const drain = async (items: unknown[]) => fetch(`${baseUrl}/desktop/agent/offline-drain`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${harness.nodeCredential}`,
      },
      body: JSON.stringify({ items }),
    });

    const acceptedResponse = await drain([first, second]);
    expect(acceptedResponse.status).toBe(200);
    const accepted = await acceptedResponse.json() as {
      results: Array<{ ok: boolean }>;
    };
    expect(accepted.results.map((result) => result.ok)).toEqual([true, true]);
    expect(harness.acceptedStores).toBe(2);

    const replayResponse = await drain([second]);
    expect(replayResponse.status).toBe(200);
    const replay = await replayResponse.json() as {
      results: Array<{ ok: boolean; error?: string; retryable?: boolean }>;
    };
    expect(replay.results[0]).toEqual(expect.objectContaining({
      ok: false,
      error: "desktop_chain_replay_or_out_of_order",
      retryable: false,
    }));
    expect(harness.acceptedStores).toBe(2);
  });
});