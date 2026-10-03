import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { generatePlatformToken, generateToken, generateClerkExchangeToken } from "../middleware/security.js";
import telemetryRouter, { ensurePiTelemetryTables } from "./pi-telemetry.js";
import kojieHubRouter from "./kojie-hub.js";

const suffix = crypto.randomBytes(6).toString("hex");
const NODE_ID = `edge-owner-e2e-${suffix}`;
const LEGACY_NODE_ID = `edge-legacy-e2e-${suffix}`;
const OWNER1 = `edge-owner-one-${suffix}`;
const OWNER2 = `edge-owner-two-${suffix}`;
const OWNER1_TOKEN = generatePlatformToken(OWNER1, "one@example.test", "Owner One", "user");
const OWNER2_TOKEN = generatePlatformToken(OWNER2, "two@example.test", "Owner Two", "user");
const oldApiKey = process.env.KOJIE_API_KEY;

describe("owner-bound Mac Mini Edge presence", () => {
  const app = express().use(express.json()).use("/api", telemetryRouter).use("/api", kojieHubRouter);
  const pair = crypto.generateKeyPairSync("ed25519");
  const wrongPair = crypto.generateKeyPairSync("ed25519");
  const publicKeyPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
  let server: Server;
  let baseUrl: string;

  async function request(path: string, options: {
    method?: string; body?: object; token?: string; headers?: Record<string, string>;
  } = {}) {
    const response = await fetch(`${baseUrl}/api${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...options.headers,
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });
    return { status: response.status, body: await response.json() as Record<string, any>, text: await response.text().catch(() => "") };
  }

  async function issueTicket(token = OWNER1_TOKEN) {
    return request("/telemetry/edge/pairing-tickets", {
      method: "POST", token, body: { nodeId: NODE_ID },
    });
  }

  function signedBeat(sequence: number, keyPair = pair) {
    const fields = {
      nodeId: NODE_ID,
      sequence,
      timestamp: new Date().toISOString(),
      nonce: crypto.randomBytes(18).toString("base64url"),
    };
    const signature = crypto.sign(null, Buffer.from(JSON.stringify(fields), "utf8"), keyPair.privateKey).toString("base64");
    return { ...fields, signature };
  }

  beforeAll(async () => {
    process.env.KOJIE_API_KEY = `legacy-${suffix}`;
    await ensurePiTelemetryTables();
    await pool.query("DELETE FROM edge_pairing_tickets WHERE node_id = ANY($1)", [[NODE_ID]]);
    await pool.query("DELETE FROM edge_node_identities WHERE node_id = ANY($1)", [[NODE_ID]]);
    await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id = ANY($1)", [[NODE_ID, LEGACY_NODE_ID]]);
    await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind TCP port");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM edge_pairing_tickets WHERE node_id = ANY($1)", [[NODE_ID]]);
    await pool.query("DELETE FROM edge_node_identities WHERE node_id = ANY($1)", [[NODE_ID]]);
    await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id = ANY($1)", [[NODE_ID, LEGACY_NODE_ID]]);
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (oldApiKey === undefined) delete process.env.KOJIE_API_KEY;
    else process.env.KOJIE_API_KEY = oldApiKey;
  });

  it("requires owner authorization, consumes pairing once, and exposes only the signing owner", async () => {
    expect((await request("/telemetry/edge/pairing-tickets", {
      method: "POST", body: { nodeId: NODE_ID },
    })).status).toBe(401);
    expect((await request("/telemetry/edge/pairing-tickets", {
      method: "POST", token: OWNER1_TOKEN, body: { nodeId: NODE_ID, ownerId: OWNER2 },
    })).status).toBe(400);

    const issued = await issueTicket();
    expect(issued.status).toBe(201);
    const credential = issued.body.pairingCredential as string;
    expect(credential).toBeTruthy();
    const ticketRow = await pool.query("SELECT token_hash FROM edge_pairing_tickets WHERE node_id=$1", [NODE_ID]);
    expect(ticketRow.rows[0].token_hash).toBe(crypto.createHash("sha256").update(credential).digest("hex"));
    expect(ticketRow.rows[0].token_hash).not.toBe(credential);

    const enroll = await request("/telemetry/edge/enroll", {
      method: "POST", body: { nodeId: NODE_ID, pairingCredential: credential, publicKeyPem },
    });
    expect(enroll.status).toBe(201);
    expect(enroll.body.nodeId).toBe(NODE_ID);
    expect((await request("/telemetry/edge/enroll", {
      method: "POST", body: { nodeId: NODE_ID, pairingCredential: credential, publicKeyPem },
    })).status).toBe(403);

    const wrongKeyBeat = await request("/telemetry/edge/signed-heartbeat", {
      method: "POST", body: signedBeat(1, wrongPair),
    });
    expect(wrongKeyBeat.status).toBe(401);
    const heartbeat = signedBeat(1);
    expect((await request("/telemetry/edge/signed-heartbeat", { method: "POST", body: heartbeat })).status).toBe(200);
    expect((await request("/telemetry/edge/signed-heartbeat", { method: "POST", body: heartbeat })).status).toBe(409);

    const bound = await pool.query(
      "SELECT owner_id, role, status FROM pi_telemetry_nodes WHERE node_id=$1",
      [NODE_ID],
    );
    expect(bound.rows[0]).toMatchObject({ owner_id: `platform:${OWNER1}`, role: "edge", status: "online" });
    expect((await issueTicket(OWNER2_TOKEN)).status).toBe(403);
    const owner1Nodes = await request("/telemetry/nodes", { token: OWNER1_TOKEN });
    const owner2Nodes = await request("/telemetry/nodes", { token: OWNER2_TOKEN });
    expect(owner1Nodes.status).toBe(200);
    expect(owner1Nodes.body.nodes.some((node: any) => node.node_id === NODE_ID && node.role === "edge")).toBe(true);
    expect(owner2Nodes.status).toBe(200);
    expect(owner2Nodes.body.nodes.some((node: any) => node.node_id === NODE_ID)).toBe(false);
  });

  it("keeps shared-key legacy beacons ownerless and invisible, and rejects owner-bound collisions", async () => {
    const legacy = await request("/telemetry/edge-heartbeat", {
      method: "POST",
      headers: { "x-api-key": process.env.KOJIE_API_KEY! },
      body: { nodeId: LEGACY_NODE_ID, edgePort: "8090" },
    });
    expect(legacy.status).toBe(200);
    const legacyRow = await pool.query("SELECT owner_id, role FROM pi_telemetry_nodes WHERE node_id=$1", [LEGACY_NODE_ID]);
    expect(legacyRow.rows[0]).toMatchObject({ owner_id: null, role: "edge" });
    const view = await request("/telemetry/nodes", { token: OWNER1_TOKEN });
    expect(view.body.nodes.some((node: any) => node.node_id === LEGACY_NODE_ID)).toBe(false);

    const ownerBoundCollision = await request("/telemetry/edge-heartbeat", {
      method: "POST",
      headers: { "x-api-key": process.env.KOJIE_API_KEY! },
      body: { nodeId: NODE_ID, edgePort: "8090" },
    });
    expect(ownerBoundCollision.status).toBe(409);
    const unchanged = await pool.query("SELECT owner_id FROM pi_telemetry_nodes WHERE node_id=$1", [NODE_ID]);
    expect(unchanged.rows[0].owner_id).toBe(`platform:${OWNER1}`);
  });

  it("generates a pairing-guided installer without embedding shared or pairing credentials", async () => {
    const old = process.env.KOJIE_API_KEY;
    process.env.KOJIE_API_KEY = `installer-secret-${suffix}`;
    const token = generateToken("kojie@kojie.works", true);
    const response = await fetch(`${baseUrl}/api/kojie/pi/script?target=mac-mini-edge`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const script = await response.text();
    expect(response.status).toBe(200);
    expect(script).toContain("read -r -s");
    expect(script).toContain("/api/telemetry/edge/enroll");
    expect(script).toContain("/api/telemetry/edge/signed-heartbeat");
    expect(script).toContain("Pairing requires HTTPS for non-loopback HUB_URL");
    expect(script).toContain('["localhost", "127.0.0.1", "[::1]", "::1"]');
    expect(script).toContain('hub.protocol === "https:" || (hub.protocol === "http:" && loopback)');
    expect(script.indexOf("Pairing requires HTTPS for non-loopback HUB_URL"))
      .toBeLessThan(script.indexOf("Paste one-time Edge pairing credential"));
    expect(script).toContain('HUB_URL="${HUB_URL:-}"');
    expect(script).toContain("Set HUB_URL=https://<TLS-enabled Hub hostname> before running this installer");
    expect(script.match(/redirect: 'error'/g)).toHaveLength(2);
    expect(script).not.toContain(`installer-secret-${suffix}`);
    expect(script).not.toContain("KOJIE_API_KEY=");
    if (old === undefined) delete process.env.KOJIE_API_KEY;
    else process.env.KOJIE_API_KEY = old;
  });

  it("accepts the actual hosted companion protocol under its verified Clerk exchange owner", async () => {
    const native = createRequire(import.meta.url)("../assets/edge-hosted-presence.cjs");
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "edge-companion-wire-"));
    const root = path.join(temporary, "companion");
    const config = native.prepare(root, "https://fixture.example.test");
    const owner = `user_edge_companion_${suffix}`;
    try {
      const ticket = await request("/telemetry/edge/pairing-tickets", {
        method: "POST", token: generateClerkExchangeToken("companion@example.test", false, owner),
        body: { nodeId: config.nodeId },
      });
      expect(ticket.status).toBe(201);
      const transport = (url: string, options: RequestInit) => fetch(
        url.replace("https://fixture.example.test", baseUrl), options,
      );
      const acknowledgement = await native.pair(root, async () => ticket.body.pairingCredential, transport);
      expect(acknowledgement).toMatchObject({ nodeId: config.nodeId, status: "online" });
      const visible = await request("/telemetry/nodes", {
        token: generateClerkExchangeToken("companion@example.test", false, owner),
      });
      expect(visible.body.nodes.some((node: any) => node.node_id === config.nodeId && node.role === "edge")).toBe(true);
      const other = await request("/telemetry/nodes", { token: OWNER2_TOKEN });
      expect(other.body.nodes.some((node: any) => node.node_id === config.nodeId)).toBe(false);
    } finally {
      await pool.query("DELETE FROM edge_pairing_tickets WHERE node_id=$1", [config.nodeId]);
      await pool.query("DELETE FROM edge_node_identities WHERE node_id=$1", [config.nodeId]);
      await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id=$1", [config.nodeId]);
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  });
});