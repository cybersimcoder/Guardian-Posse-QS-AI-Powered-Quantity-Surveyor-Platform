import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

const mockQuery = vi.hoisted(() => vi.fn());
vi.mock("@workspace/db", () => ({ pool: { query: mockQuery } }));

type Fixture = {
  node_id: string;
  receipt_type: string;
  received_at: string;
  payload: Record<string, unknown>;
  accepted: boolean;
  crypto_status: string;
  verified: boolean;
  key_id: string;
  key_node_id: string;
  key_status: string;
  key_algorithm: string;
};

let fixtures: Fixture[] = [];
let server: http.Server;
let base: string;

async function bootServer() {
  const express = (await import("express")).default;
  const { default: router } = await import("./pi-node-status.js");
  const app = express();
  app.use("/api/pi-node", router);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

function stopServer() {
  return new Promise<void>((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve()),
  );
}

function row(overrides: Partial<Fixture> = {}): Fixture {
  const id = "signed-node-01";
  return {
    node_id: id,
    receipt_type: "FPEH-CR",
    received_at: new Date().toISOString(),
    payload: { receiptType: "FPEH-CR", firmwareVersion: "1.2.3" },
    accepted: true,
    crypto_status: "verified",
    verified: true,
    key_id: "key-01",
    key_node_id: id,
    key_status: "active",
    key_algorithm: "Ed25519",
    ...overrides,
  };
}

beforeEach(() => {
  fixtures = [];
  mockQuery.mockImplementation(async (sql: string) => {
    const query = String(sql);
    for (const required of [
      "JOIN pi_telemetry_node_keys k",
      "k.key_id = p.key_id",
      "k.node_id = p.node_id",
      "k.status = 'active'",
      "k.algorithm = 'Ed25519'",
      "p.accepted = TRUE",
      "p.crypto_status = 'verified'",
      "p.verified = TRUE",
    ]) {
      expect(query).toContain(required);
    }
    // Model the database rows selected by those mandatory join/predicate terms.
    return {
      rows: fixtures.filter((packet) =>
        packet.accepted &&
        packet.crypto_status === "verified" &&
        packet.verified &&
        packet.key_status === "active" &&
        packet.key_algorithm === "Ed25519" &&
        packet.key_node_id === packet.node_id &&
        packet.key_id.length > 0,
      ),
    };
  });
});

beforeAll(bootServer);
afterAll(stopServer);

describe("Pi fleet receipt-backed source", () => {
  it("does not promote an accepted legacy bearer packet to sovereign telemetry", async () => {
    fixtures = [row({ crypto_status: "legacy", verified: false, key_id: "" })];

    const response = await fetch(`${base}/api/pi-node/fleet`);
    expect(response.status).toBe(200);
    const body = await response.json() as { nodes: Array<{ id: string; source?: string; online: boolean; lastHeartbeatTs: string | null }> };
    const harvest = body.nodes.find((node) => node.id === "harvest-pi");

    expect(harvest).toMatchObject({ source: "volatile", online: false, lastHeartbeatTs: null });
  });

  it("promotes only accepted, verified receipts matched to the active Ed25519 node key", async () => {
    fixtures = [
      row({ crypto_status: "legacy", verified: false, key_id: "" }),
      row(),
    ];

    const response = await fetch(`${base}/api/pi-node/fleet`);
    const body = await response.json() as {
      nodes: Array<{ id: string; source?: string; online: boolean; lastHeartbeatTs: string | null; reportedNodeId?: string }>;
    };
    const harvest = body.nodes.find((node) => node.id === "harvest-pi");

    expect(harvest).toMatchObject({
      source: "sovereign-telemetry",
      online: true,
      reportedNodeId: "signed-node-01",
      lastHeartbeatTs: fixtures[1].received_at,
    });
  });
});