import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import {
  computeControlReceiptHash,
  createNucleusPipelineControlRouter,
  flagsForPipelineMode,
  getEffectivePipelineMode,
} from "./nucleus-pipeline-control.js";
import { generatePlatformToken } from "../middleware/security.js";

describe("nucleus-pipeline-control", () => {
  it("maps pipeline modes deterministically to fail-closed subsystem flags", () => {
    expect(flagsForPipelineMode("on")).toEqual({
      nucleusCompressionEnabled: true,
      codewordsEnabled: true,
      pcmGovernanceEnabled: true,
      rtosDispatchEnabled: true,
    });
    expect(flagsForPipelineMode("passthrough")).toEqual({
      nucleusCompressionEnabled: false,
      codewordsEnabled: false,
      pcmGovernanceEnabled: true,
      rtosDispatchEnabled: false,
    });
    expect(flagsForPipelineMode("off")).toEqual({
      nucleusCompressionEnabled: false,
      codewordsEnabled: false,
      pcmGovernanceEnabled: false,
      rtosDispatchEnabled: false,
    });
  });

  it("computes deterministic tamper-evident SHA-256 receipt hashes", () => {
    const base = {
      ownerId: "platform:test-user",
      targetId: "fleet",
      action: "set" as const,
      mode: "passthrough" as const,
      flags: flagsForPipelineMode("passthrough"),
      reason: "Isolating sensor noise",
      updatedBy: "operator@guardianposse.com",
      updatedAt: "2026-12-16T00:00:00.000Z",
      prevReceiptHash: "genesis",
    };
    const h1 = computeControlReceiptHash(base);
    const h2 = computeControlReceiptHash({ ...base });
    const h3 = computeControlReceiptHash({ ...base, mode: "off" });
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  describe("API integration with real PostgreSQL", () => {
    let server: http.Server;
    let baseUrl: string;
    let authHeader: string;
    const ownerUserId = `test-pipeline-${Date.now()}`;

    beforeAll(async () => {
      const token = generatePlatformToken(
        ownerUserId,
        "pipeline-op@guardianposse.com",
        "Pipeline Operator",
        "admin",
      );
      authHeader = `Bearer ${token}`;

      const app = express();
      app.use(express.json());
      app.use("/api", createNucleusPipelineControlRouter());
      server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
      if (server) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });

    it("rejects unauthenticated requests with 401", async () => {
      const res = await fetch(`${baseUrl}/api/nucleus/pipeline-control`);
      expect(res.status).toBe(401);
    });

    it("toggles fleet mode, sets/clears per-node override, and maintains a valid hash chain", async () => {
      const initial = await fetch(`${baseUrl}/api/nucleus/pipeline-control`, {
        headers: { Authorization: authHeader },
      });
      expect(initial.status).toBe(200);
      const initialBody = (await initial.json()) as any;
      expect(initialBody.fleet.mode).toBe("on");
      expect(initialBody.chainValid).toBe(true);

      const passRes = await fetch(`${baseUrl}/api/nucleus/pipeline-control`, {
        method: "PUT",
        headers: { Authorization: authHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ targetId: "fleet", mode: "passthrough", reason: "A/B raw telemetry check" }),
      });
      expect(passRes.status).toBe(200);
      const passBody = (await passRes.json()) as any;
      expect(passBody.control.mode).toBe("passthrough");
      expect(passBody.control.nucleusCompressionEnabled).toBe(false);
      expect(passBody.control.pcmGovernanceEnabled).toBe(true);

      const nodeRes = await fetch(`${baseUrl}/api/nucleus/pipeline-control`, {
        method: "PUT",
        headers: { Authorization: authHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ targetId: "sovereign-pi-1", mode: "off", reason: "Replacing noisy probe" }),
      });
      expect(nodeRes.status).toBe(200);
      const nodeBody = (await nodeRes.json()) as any;
      expect(nodeBody.control.targetId).toBe("sovereign-pi-1");
      expect(nodeBody.control.mode).toBe("off");

      const ownerId = `platform:${ownerUserId}`;
      const effPi1 = await getEffectivePipelineMode(ownerId, "sovereign-pi-1");
      const effPi2 = await getEffectivePipelineMode(ownerId, "hak5-pi-2");
      expect(effPi1?.mode).toBe("off");
      expect(effPi1?.source).toBe("node_override");
      expect(effPi2?.mode).toBe("passthrough");
      expect(effPi2?.source).toBe("fleet_master");

      const delRes = await fetch(`${baseUrl}/api/nucleus/pipeline-control/sovereign-pi-1`, {
        method: "DELETE",
        headers: { Authorization: authHeader },
      });
      expect(delRes.status).toBe(200);
      const delBody = (await delRes.json()) as any;
      expect(delBody.inheritedMode).toBe("passthrough");

      const after = await fetch(`${baseUrl}/api/nucleus/pipeline-control`, {
        headers: { Authorization: authHeader },
      });
      expect(after.status).toBe(200);
      const afterBody = (await after.json()) as any;
      expect(afterBody.chainValid).toBe(true);
      expect(afterBody.overrides).toHaveLength(0);
      expect(afterBody.history.length).toBeGreaterThanOrEqual(3);
    });
  });
});
