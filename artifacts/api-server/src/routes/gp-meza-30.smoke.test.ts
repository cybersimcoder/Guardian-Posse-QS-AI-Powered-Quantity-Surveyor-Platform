import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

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
const ready = Promise.all([
  import("./gp-meza-26-29.js"),
  import("./gp-meza-30.js"),
]).then(([upstream, meza30]) => {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(upstream.gpMeza2629Router);
  app.use(meza30.gpMeza30Router);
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

describe("GP-MEZA-30 proof routes", () => {
  it("requires machine authentication for filing, proof, and evidence operations", async () => {
    expect((await request("GET", "/gp-rtos/meza-30/filing")).status).toBe(401);
    expect((await request("POST", "/gp-rtos/meza-30/proof", {})).status).toBe(401);
    expect((await request("POST", "/gp-rtos/meza-30/evidence/verify", {})).status).toBe(401);
  });

  it("rejects an unretained run even when the caller supplies a valid identifier", async () => {
    const response = await request(
      "POST",
      "/gp-rtos/meza-30/proof",
      {
        upstreamRunId: "ecdf8b22-20d4-4f22-895f-c2217b0cf494",
        confidenceContext: {
          level: 0.8,
          basis: "caller assertion only",
        },
      },
      true,
    );
    expect(response.status).toBe(409);
    expect(response.body.error).toBe("verified_accepted_meza_29_run_required");
  });

  it("consumes an archived verified MEZA-29 run and exposes bounded evidence verification", async () => {
    const upstream = await request(
      "POST",
      "/gp-rtos/meza-26-29/proof",
      { seed: "meza-30-route", mode: "lossless", frameCount: 16 },
      true,
    );
    expect(upstream.status).toBe(200);

    const proof = await request(
      "POST",
      "/gp-rtos/meza-30/proof",
      {
        upstreamRunId: upstream.body.runId,
        confidenceContext: {
          level: 0.75,
          basis: "retained synthetic MEZA-29 graph",
        },
      },
      true,
    );
    expect(proof.status).toBe(200);
    expect(proof.body.result.decision).toBe("ACCEPTED");
    expect(proof.body.result.detail.paths[0].state).toBe("PATH_COMPLETE");
    expect(proof.body.upstream.resultDigest).toBe(upstream.body.evidence.resultDigest);
    expect(proof.body.hardwareRooted).toBe(false);
    expect(proof.body.legalConclusion).toBe(false);

    const secondUpstream = await request(
      "POST",
      "/gp-rtos/meza-26-29/proof",
      { seed: "meza-30-route-second", mode: "lossless", frameCount: 12 },
      true,
    );
    const secondProof = await request(
      "POST",
      "/gp-rtos/meza-30/proof",
      {
        upstreamRunId: secondUpstream.body.runId,
        confidenceContext: {
          level: 0.7,
          basis: "second retained synthetic MEZA-29 graph",
        },
      },
      true,
    );
    expect(secondProof.status).toBe(200);
    expect(secondProof.body.result.bundle.events.length).toBeGreaterThan(1);
    expect(secondProof.body.upstream.receiptHash).toBe(
      secondUpstream.body.result.stages["GP-MEZA-29"].bundle.headHash,
    );
    expect(secondProof.body.upstream.receiptHash).not.toBe(proof.body.upstream.receiptHash);

    const evidence = await request(
      "GET",
      `/gp-rtos/meza-30/evidence/${proof.body.runId}`,
      undefined,
      true,
    );
    expect(evidence.status).toBe(200);
    expect(evidence.body.complete).toBe(true);
    expect(evidence.body.bundle.schema).toBe("gp-meza-30-evidence/v1");

    const verification = await request(
      "POST",
      "/gp-rtos/meza-30/evidence/verify",
      { runId: proof.body.runId },
      true,
    );
    expect(verification.status).toBe(200);
    expect(verification.body.complete).toBe(true);
  });

  it("rejects malformed or unbounded path requests", async () => {
    const response = await request(
      "POST",
      "/gp-rtos/meza-30/proof",
      {
        upstreamRunId: "not-a-run",
        paths: [{
          pathId: "too-short",
          scope: "synthetic-linac",
          nodeIds: ["a", "b"],
          edgeIds: ["a→b"],
        }],
        confidenceContext: {
          level: 2,
          basis: "",
        },
      },
      true,
    );
    expect(response.status).toBe(400);
  });
});