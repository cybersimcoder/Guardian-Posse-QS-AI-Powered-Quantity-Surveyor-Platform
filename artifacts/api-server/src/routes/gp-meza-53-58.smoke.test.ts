import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  candidateBindingDigest,
  sha256,
} from "../services/gpMeza5358Shared.js";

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
const ready = import("./gp-meza-53-58.js").then((mod) => {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(mod.gpMeza5358Router);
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
  return {
    status: response.status,
    body: await response.json() as Record<string, any>,
  };
}

describe("GP-MEZA-53/58 live proof plane", () => {
  it("requires machine authentication for proof and evidence operations", async () => {
    expect((await request("GET", "/gp-rtos/meza-53-58/proof")).status).toBe(401);
    expect((await request("POST", "/gp-rtos/meza-53/evaluate", {})).status).toBe(401);
    expect((await request("POST", "/gp-rtos/meza-53-58/evidence/verify", {})).status).toBe(401);
  });

  it("runs the disclosure-bound deterministic proof report", async () => {
    const response = await request(
      "GET",
      "/gp-rtos/meza-53-58/proof",
      undefined,
      true,
    );
    expect(response.status).toBe(200);
    expect(response.body.schema).toBe("gp-meza-53-58-proof/v1");
    expect(Object.values(response.body.invariants).every(Boolean)).toBe(true);
    expect(response.body.hardwareRooted).toBe(false);
    expect(response.body.legalConclusion).toBe(false);
  });

  it("executes all six mechanisms without returning protected inputs", async () => {
    const h = sha256("artifact");
    const independentOperations = [
      request("POST", "/gp-rtos/meza-53/evaluate", {
        sampleDigest: h,
        entropyBits: 128,
        floorBits: 128,
        candidateBindingDigest: candidateBindingDigest("GP-MEZA-53"),
      }, true),
      request("POST", "/gp-rtos/meza-54/partition", {
        modifications: [
          { tileId: "single", ownerIds: ["tile-a"] },
          { tileId: "conflict", ownerIds: ["tile-a", "tile-b"] },
        ],
        candidateBindingDigest: candidateBindingDigest("GP-MEZA-54"),
      }, true),
      request("POST", "/gp-rtos/meza-55/bind", {
        claimDigest: h,
        evidenceDigest: h,
        relevance: "evidence-demonstrating",
        candidateBindingDigest: candidateBindingDigest("GP-MEZA-55"),
      }, true),
    ];
    const responses = await Promise.all(independentOperations);
    const codebook = await request("POST", "/gp-rtos/meza-56/sift", {
      corpusBase64: Buffer.from("governed corpus governed corpus").toString("base64"),
      domainId: "test-domain",
      minimumEntropyBits: 1,
      candidateBindingDigest: candidateBindingDigest("GP-MEZA-56"),
    }, true);
    const codeword = await request("POST", "/gp-rtos/meza-57/encrypt-session", {
        meza56RunId: codebook.body.runId,
        symbolId: "symbol-a",
        bitLength: 8,
        stratum: "primary",
        position: 0,
        plaintextBase64: Buffer.from("protected-codeword").toString("base64"),
        expectedCoverage: 1,
        candidateBindingDigest: candidateBindingDigest("GP-MEZA-57"),
      }, true);
    const nucleus = await request("POST", "/gp-rtos/meza-58/attest-session", {
        meza56RunId: codebook.body.runId,
        meza57RunId: codeword.body.runId,
        inputBase64: Buffer.from("nucleus session input").toString("base64"),
        telemetryDigest: h,
        telemetryKind: "synthetic",
        compatibleVersions: true,
        rotationDigest: h,
        candidateBindingDigest: candidateBindingDigest("GP-MEZA-58"),
      }, true);
    responses.push(codebook, codeword, nucleus);
    expect(responses.every((response) => response.status === 200)).toBe(true);
    expect(responses.every((response) => response.body.runId)).toBe(true);
    const serialized = JSON.stringify(responses);
    expect(serialized).not.toContain("protected-codeword");
    expect(serialized).not.toContain("governed corpus");
    expect(serialized.toLowerCase()).not.toContain("sessionkey");
  });

  it("retrieves and verifies the exact bounded run evidence on demand", async () => {
    const h = sha256("evidence");
    const operation = await request("POST", "/gp-rtos/meza-55/bind", {
      claimDigest: h,
      relevance: "process-gated",
      candidateBindingDigest: candidateBindingDigest("GP-MEZA-55"),
    }, true);
    expect(operation.status).toBe(200);

    const evidence = await request(
      "GET",
      `/gp-rtos/meza-53-58/evidence/${operation.body.runId}`,
      undefined,
      true,
    );
    expect(evidence.status).toBe(200);
    expect(evidence.body.complete).toBe(true);
    expect(evidence.body.portableAfterRestart).toBe(false);

    const verification = await request(
      "POST",
      "/gp-rtos/meza-53-58/evidence/verify",
      { runId: operation.body.runId },
      true,
    );
    expect(verification.status).toBe(200);
    expect(verification.body.valid).toBe(true);
    expect(verification.body.scope).toContain("same-process");
  });

  it("rejects invented or mismatched upstream codec evidence", async () => {
    const forged = await request(
      "POST",
      "/gp-rtos/meza-57/encrypt-session",
      {
        meza56RunId: "00000000-0000-4000-8000-000000000000",
        symbolId: "symbol",
        bitLength: 8,
        stratum: "primary",
        position: 0,
        plaintextBase64: Buffer.from("x").toString("base64"),
        candidateBindingDigest: candidateBindingDigest("GP-MEZA-57"),
      },
      true,
    );
    expect(forged.status).toBe(409);
    expect(forged.body.error).toBe("verified_meza_56_run_required");
  });

  it("keeps an earlier MEZA-53 evidence snapshot stable after re-evaluation", async () => {
    const sampleDigest = sha256("stable-history");
    const candidate = candidateBindingDigest("GP-MEZA-53");
    const first = await request("POST", "/gp-rtos/meza-53/evaluate", {
      sampleDigest,
      entropyBits: 128,
      floorBits: 96,
      candidateBindingDigest: candidate,
    }, true);
    const before = await request(
      "GET",
      `/gp-rtos/meza-53-58/evidence/${first.body.runId}`,
      undefined,
      true,
    );
    await request("POST", "/gp-rtos/meza-53/evaluate", {
      sampleDigest,
      entropyBits: 128,
      floorBits: 192,
      priorFloorBits: 96,
      candidateBindingDigest: candidate,
    }, true);
    const after = await request(
      "GET",
      `/gp-rtos/meza-53-58/evidence/${first.body.runId}`,
      undefined,
      true,
    );
    expect(after.body.bundles[0].headHash).toBe(before.body.bundles[0].headHash);
    expect(after.body.bundles[0].expectedCount).toBe(
      before.body.bundles[0].expectedCount,
    );
  });
});