import crypto from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";
import { generateToken } from "../middleware/security.js";
import router, { ensurePiTelemetryTables } from "./pi-telemetry.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")(
  "legacy key custody guard (disposable PostgreSQL only)", () => {
    const nodeId = `fixture-ownerless-${crypto.randomUUID()}`;
    const keyId = `${nodeId}-ed25519`;
    const pair = crypto.generateKeyPairSync("ed25519");
    const publicKeyPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    const priorMode = process.env.PI_TELEMETRY_SCOPE_MODE;
    const priorDeployment = process.env.PI_TELEMETRY_DEPLOYMENT_ID;
    let isolated = false, server: Server | undefined, base: string, admin: string;

    async function post(path: string, authorization: string, body: unknown) {
      const response = await fetch(`${base}${path}`, {
        method: "POST", headers: { authorization: `Bearer ${authorization}`, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    }
    async function ticket(deployment = "fixture-legacy-claim-a") {
      process.env.PI_TELEMETRY_DEPLOYMENT_ID = deployment;
      const response = await post("/telemetry/pi2/bootstrap-tokens", admin, { nodeId });
      expect(response.status).toBe(201);
      return response.body as { ticketId: string; enrollmentToken: string };
    }
    async function snapshot() {
      const result = await pool.query(
        `SELECT
          (SELECT row_to_json(k)::text FROM pi_telemetry_node_keys k WHERE key_id=$1) AS key_bytes,
          (SELECT row_to_json(n)::text FROM pi_telemetry_nodes n WHERE node_id=$2) AS node_bytes,
          (SELECT json_agg(row_to_json(p) ORDER BY id)::text FROM pi_telemetry_packets p WHERE node_id=$2) AS packet_bytes`,
        [keyId, nodeId]);
      return result.rows[0];
    }
    async function rejectClaim(pem: string, claim: { ticketId: string; enrollmentToken: string }) {
      const before = await snapshot();
      const response = await post("/telemetry/pi2/enroll", claim.enrollmentToken,
        { nodeId, keyId, publicKeyPem: pem });
      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: "pi2_signing_key_already_bound_to_another_scope" });
      expect(await snapshot()).toEqual(before);
      const tickets = await pool.query(
        "SELECT consumed_at,enrolled_key_id FROM pi_telemetry_bootstrap_tokens WHERE token_id=$1", [claim.ticketId]);
      expect(tickets.rows).toEqual([{ consumed_at: null, enrolled_key_id: null }]);
      const scoped = await pool.query(
        "SELECT key_id FROM pi_telemetry_node_keys WHERE public_node_id=$1 AND owner_id IS NOT NULL", [nodeId]);
      expect(scoped.rows).toEqual([]);
    }

    beforeAll(async () => {
      await assertGovernorTestDatabase(pool);
      isolated = true;
      process.env.PI_TELEMETRY_SCOPE_MODE = "single-tenant";
      process.env.PI_TELEMETRY_DEPLOYMENT_ID = "fixture-legacy-claim-a";
      admin = generateToken("fixture-legacy-guard@example.test", true);
      await ensurePiTelemetryTables();
      await pool.query("INSERT INTO pi_telemetry_nodes(node_id,label,role) VALUES($1,'Fixture legacy Pi','field')", [nodeId]);
      await pool.query(
        "INSERT INTO pi_telemetry_node_keys(key_id,node_id,public_key_pem,status) VALUES($1,$2,$3,'active')",
        [keyId, nodeId, publicKeyPem]);
      await pool.query(
        `INSERT INTO pi_telemetry_packets(node_id,epoch_seq,payload,key_id,receipt_hash,signature)
         VALUES($1,1,$2::jsonb,$3,$4,'fixture-legacy-signature')`,
        [nodeId, JSON.stringify({ fixtureOnly: true, retainedHistory: "must remain ownerless" }), keyId,
          crypto.randomBytes(32).toString("hex")]);
      const app = express().use(express.json()).use("/api", router);
      await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
      const address = server!.address();
      if (!address || typeof address === "string") throw Error("fixture server unavailable");
      base = `http://127.0.0.1:${address.port}/api`;
    });
    afterAll(async () => {
      if (server) await new Promise<void>((resolve, reject) => server!.close(e => e ? reject(e) : resolve()));
      if (isolated) {
        await pool.query("DELETE FROM pi_telemetry_bootstrap_tokens WHERE node_id=$1", [nodeId]);
        await pool.query("DELETE FROM pi_telemetry_packets WHERE node_id=$1", [nodeId]);
        await pool.query("DELETE FROM pi_telemetry_node_keys WHERE key_id=$1 OR public_node_id=$2", [keyId, nodeId]);
        await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id=$1", [nodeId]);
      }
      if (priorMode === undefined) delete process.env.PI_TELEMETRY_SCOPE_MODE;
      else process.env.PI_TELEMETRY_SCOPE_MODE = priorMode;
      if (priorDeployment === undefined) delete process.env.PI_TELEMETRY_DEPLOYMENT_ID;
      else process.env.PI_TELEMETRY_DEPLOYMENT_ID = priorDeployment;
    });

    it.each(["original", "CRLF", "rewrapped"] as const)(
      "rejects ownerless key adoption with %s PEM and preserves all legacy evidence", async encoding => {
        let pem = publicKeyPem;
        if (encoding === "CRLF") pem = pem.replaceAll("\n", "\r\n");
        if (encoding === "rewrapped") {
          const base64 = pem.replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s/g, "");
          pem = `-----BEGIN PUBLIC KEY-----\n${base64.match(/.{1,16}/g)!.join("\n")}\n-----END PUBLIC KEY-----\n`;
        }
        // Prove the encoding variation still represents the exact same public key.
        expect(crypto.createPublicKey(pem).export({ type: "spki", format: "der" }))
          .toEqual(pair.publicKey.export({ type: "spki", format: "der" }));
        await rejectClaim(pem, await ticket());
      });

    it("rejects competing owners without consuming either ticket or modifying the legacy scope", async () => {
      const claims = [await ticket("fixture-legacy-claim-a"), await ticket("fixture-legacy-claim-b")];
      const before = await snapshot();
      await Promise.all(claims.map(claim => rejectClaim(publicKeyPem, claim)));
      expect(await snapshot()).toEqual(before);
    });

    it("does not let a new public key ID bypass the fingerprint scope guard", async () => {
      const claim = await ticket();
      const before = await snapshot();
      const response = await post("/telemetry/pi2/enroll", claim.enrollmentToken,
        { nodeId, keyId: "fixture-renamed-public-key", publicKeyPem });
      expect(response.status).toBe(409);
      expect(response.body.error).toBe("pi2_signing_key_already_bound_to_another_scope");
      expect(await snapshot()).toEqual(before);
      const consumed = await pool.query(
        "SELECT consumed_at,enrolled_key_id FROM pi_telemetry_bootstrap_tokens WHERE token_id=$1", [claim.ticketId]);
      expect(consumed.rows).toEqual([{ consumed_at: null, enrolled_key_id: null }]);
    });
  });
