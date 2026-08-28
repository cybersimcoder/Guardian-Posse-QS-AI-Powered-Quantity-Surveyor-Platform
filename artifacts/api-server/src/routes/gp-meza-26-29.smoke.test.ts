import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { sha256 } from "../services/gpMeza2629Shared.js";

vi.mock("../middleware/security.js", () => ({
  requireApiKey: (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (req.headers["x-api-key"] !== "test-key") {
      return res.status(401).json({ error: "Unauthorized" });
    }
    next();
  },
}));

let server: http.Server;
let baseUrl: string;
const ready = import("./gp-meza-26-29.js").then((mod) => {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(mod.gpMeza2629Router);
  server = http.createServer(app);
  return new Promise<void>((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
    server.on("error", reject);
  });
});

afterAll(async () => {
  await ready.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close((error) => error ? reject(error) : resolve()),
  );
});

async function request(
  method: string,
  path: string,
  body?: unknown,
  authenticated = false,
) {
  await ready;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(authenticated ? { "x-api-key": "test-key" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() as Record<string, any> };
}

describe("GP-MEZA-26/29 live proof plane", () => {
  it("requires machine authentication for proof and evidence operations", async () => {
    expect((await request("GET", "/gp-rtos/meza-26-29/proof")).status).toBe(401);
    expect((await request("POST", "/gp-rtos/meza-26-29/proof", {})).status).toBe(401);
    expect((await request("POST", "/gp-rtos/meza-26-29/evidence/verify", {})).status).toBe(401);
  });

  it("runs a lossless synthetic pipeline without returning raw frame bytes or keys", async () => {
    const response = await request(
      "POST",
      "/gp-rtos/meza-26-29/proof",
      { seed: "route-lossless", mode: "lossless", frameCount: 16, gapIndexes: [10, 11] },
      true,
    );
    expect(response.status).toBe(200);
    expect(response.body.schema).toBe("gp-meza-26-29-operation/v1");
    expect(response.body.result.exactFrameRecovery).toBe(true);
    expect(response.body.result.stages["GP-MEZA-29"].decision).toBe("ACCEPTED");
    expect(response.body.hardwareRooted).toBe(false);
    const serialized = JSON.stringify(response.body);
    expect(serialized).not.toContain("GP-MEZA-SYNTHETIC-LINAC|");
    expect(serialized.toLowerCase()).not.toContain("sessionkey");
    expect(serialized.toLowerCase()).not.toContain("plaintext");
  });

  it("retrieves and verifies a stable bounded evidence snapshot", async () => {
    const operation = await request(
      "POST",
      "/gp-rtos/meza-26-29/proof",
      { seed: "evidence-snapshot", frameCount: 12 },
      true,
    );
    const runId = operation.body.runId;
    const evidence = await request(
      "GET",
      `/gp-rtos/meza-26-29/evidence/${runId}`,
      undefined,
      true,
    );
    expect(evidence.status).toBe(200);
    expect(evidence.body.complete).toBe(true);
    expect(evidence.body.bundles).toHaveLength(4);
    expect(evidence.body.bundles[0].events.length).toBeGreaterThan(1);
    expect(evidence.body.bundles[0].expectedCount).toBe(
      evidence.body.bundles[0].events.length,
    );
    const verification = await request(
      "POST",
      "/gp-rtos/meza-26-29/evidence/verify",
      { runId },
      true,
    );
    expect(verification.status).toBe(200);
    expect(verification.body.complete).toBe(true);
  });

  it("rejects caller-asserted cybersecurity observations without retained evidence", async () => {
    const response = await request(
      "POST",
      "/gp-rtos/meza-26-29/proof",
      {
        seed: "scoped-security",
        securityObservation: {
          observationDigest: sha256("blocked replay observation"),
          scope: "synthetic transport replay control",
          controlDecision: "BLOCKED",
        },
      },
      true,
    );
    expect(response.status).toBe(400);
  });

  it("rejects unbounded, malformed, or invented security evidence", async () => {
    expect((await request(
      "POST",
      "/gp-rtos/meza-26-29/proof",
      { frameCount: 1000 },
      true,
    )).status).toBe(400);
    expect((await request(
      "POST",
      "/gp-rtos/meza-26-29/proof",
      {
        securityObservation: {
          observationDigest: "invented",
          scope: "replay",
          controlDecision: "OBSERVED",
        },
      },
      true,
    )).status).toBe(400);
  });
});