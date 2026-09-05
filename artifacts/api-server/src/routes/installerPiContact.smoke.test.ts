// ── Smoke guard: POST /api/installer-pi/contact  (task #814) ──────────────────
//
// The installer-pi contact gate is the first touch-point for any BFS demo or
// field deployment.  A prospect submits their details, receives a short-lived
// token, and that token gates access to the /sessions bootstrap endpoint.
//
// This test confirms:
//   1. Valid submissions return a token + expiresIn:3600.
//   2. Missing required fields (name / email / org) return 400.
//   3. The returned token gates /sessions — an anonymous call returns 403
//      CONTACT_REQUIRED; a call with the valid token is not rejected for auth.
//
// Strategy: spin the real router against the ephemeral test DB provisioned by
// the harness.  No mocking — the contact token lives in-memory for 1 h.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { pool } from "@workspace/db";
import { installerPiRouter } from "./installer-pi.js";
import { domainHash, ensureGovernedTrainingLedger } from "../services/governedTrainingBridge.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/api/installer-pi", installerPiRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => {
    server = s;
    baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    resolve();
  });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close(e => (e ? reject(e) : resolve())),
  );
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any;

async function post(path: string, body: AnyJson = {}, headers: Record<string, string> = {}): Promise<{ status: number; body: AnyJson }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as AnyJson };
}

// ── Contact endpoint ───────────────────────────────────────────────────────────

describe("POST /api/installer-pi/contact — BFS contact gate (#814)", () => {
  it("returns a token and expiresIn when all required fields are present", async () => {
    const { status, body } = await post("/api/installer-pi/contact", {
      name:    "Demo Engineer",
      email:   "engineer@brownfederalservices.com",
      org:     "Brown Federal Services",
      role:    "CTO",
      useCase: "BFS sovereign installer demo",
    });
    expect(status).toBe(200);
    expect(body).toHaveProperty("token");
    expect(typeof body.token).toBe("string");
    expect(body.token.length).toBeGreaterThan(20); // 24-byte hex = 48 chars
    expect(body).toHaveProperty("expiresIn", 3600);
  });

  it("returns 400 when name is missing", async () => {
    const { status, body } = await post("/api/installer-pi/contact", {
      email: "test@example.com",
      org:   "Acme Corp",
    });
    expect(status).toBe(400);
    expect(body.error).toBeTruthy();
  });

  it("returns 400 when email is missing", async () => {
    const { status, body } = await post("/api/installer-pi/contact", {
      name: "Jane Doe",
      org:  "Acme Corp",
    });
    expect(status).toBe(400);
    expect(body.error).toBeTruthy();
  });

  it("returns 400 when org is missing", async () => {
    const { status, body } = await post("/api/installer-pi/contact", {
      name:  "Jane Doe",
      email: "jane@example.com",
    });
    expect(status).toBe(400);
    expect(body.error).toBeTruthy();
  });
});

// ── Token gating on /sessions ──────────────────────────────────────────────────

describe("POST /api/installer-pi/sessions — contact-token gate (#814)", () => {
  it("returns 403 CONTACT_REQUIRED without a token", async () => {
    const { status, body } = await post("/api/installer-pi/sessions", {});
    expect(status).toBe(403);
    expect(body.code).toBe("CONTACT_REQUIRED");
  });

  it("returns 403 CONTACT_REQUIRED with a bogus token", async () => {
    const { status, body } = await post("/api/installer-pi/sessions", {
      contactToken: "not-a-real-token-aaabbbccc",
    });
    expect(status).toBe(403);
    expect(body.code).toBe("CONTACT_REQUIRED");
  });

  it("a valid contact token is accepted by /sessions (not rejected for auth)", async () => {
    // Obtain a fresh token
    const { status: cs, body: cb } = await post("/api/installer-pi/contact", {
      name:  "Token Test",
      email: "token@brownfederalservices.com",
      org:   "Brown Federal Services",
    });
    expect(cs).toBe(200);
    const token = cb.token as string;

    // Sessions call with the valid token must NOT return 403 CONTACT_REQUIRED.
    // It may return a different status (e.g. 200/400 depending on targetNodes),
    // but the auth gate must pass.
    const { status: ss, body: sb } = await post("/api/installer-pi/sessions", {
      contactToken: token,
      targetNodes:  [],
    });
    if (ss === 403) {
      // If somehow still 403, ensure it's not the CONTACT_REQUIRED code
      expect((sb as AnyJson).code).not.toBe("CONTACT_REQUIRED");
    }
    // Token is single-use — a second call with the same token must fail auth
    const { status: s2, body: b2 } = await post("/api/installer-pi/sessions", {
      contactToken: token,
      targetNodes:  [],
    });
    expect(s2).toBe(403);
    expect((b2 as AnyJson).code).toBe("CONTACT_REQUIRED");
  });

  it("emits hash-only operational evidence only after an administrator-authenticated session persists", async () => {
    const previousAdminKey = process.env.ADMIN_KEY;
    process.env.ADMIN_KEY = "installer-governed-test-key";
    try {
      await ensureGovernedTrainingLedger();
      const { status, body } = await post("/api/installer-pi/sessions", {
        targetNodes: ["NODE-A"],
      }, { "x-admin-key": process.env.ADMIN_KEY });
      expect(status).toBe(200);
      expect(body.sessionId).toEqual(expect.any(String));

      const runHash = domainHash("installer-pi/session/v1", body.sessionId);
      let rows: Array<{ payload_json: Record<string, unknown> }> = [];
      for (let attempt = 0; attempt < 20; attempt++) {
        ({ rows } = await pool.query(
          `SELECT payload_json FROM governed_training_event_ledger
           WHERE payload_json->>'runHash' = $1`,
          [runHash],
        ));
        if (rows.length) break;
        await new Promise(resolve => setTimeout(resolve, 25));
      }

      expect(rows).toHaveLength(1);
      expect(rows[0].payload_json).toMatchObject({
        eventClass: "outcome.recorded",
        toolId: "installer-pi-operational-outcomes",
        outcome: "accepted",
        inputSizeBucket: "two-to-ten",
        outputSizeBucket: "one",
      });
      expect(JSON.stringify(rows[0].payload_json)).not.toContain("NODE-A");
    } finally {
      if (previousAdminKey === undefined) delete process.env.ADMIN_KEY;
      else process.env.ADMIN_KEY = previousAdminKey;
    }
  });
});
