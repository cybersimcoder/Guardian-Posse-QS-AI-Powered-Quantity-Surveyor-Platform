import express from "express";
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";

const { query } = vi.hoisted(() => ({
  query: vi.fn(async () => ({ rows: [] })),
}));

vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("node:child_process", () => ({ execFile: vi.fn(), spawn: vi.fn() }));
vi.mock("../middleware/security.js", () => ({
  getUserEmail: vi.fn(() => null),
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  verifyToken: vi.fn(),
}));
vi.mock("../middleware/clerkOrLegacyAdmin.js", () => ({
  requireClerkAdminOrLegacyAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../services/internalAgentActivityRecorder.js", () => ({
  recordInternalActivityInvocation: vi.fn(async () => undefined),
  recordInternalAgentActivity: vi.fn(async () => undefined),
}));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: vi.fn() }));

const require = createRequire(import.meta.url);
const sharedCatalogPackage = require("@workspace/cyber-overwatch") as typeof import("@workspace/cyber-overwatch");
const { default: router } = await import("./sc-command-agent.js");

describe("SpiderClaw Overwatch static catalog release parity", () => {
  let server: ReturnType<express.Express["listen"]>;
  let origin: string;

  beforeAll(async () => {
    const app = express();
    app.use("/spiderclaw", router);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()),
    );
  });

  it("matches the package catalog on the public endpoint without exposing observations or secrets", async () => {
    const response = await fetch(`${origin}/spiderclaw/overwatch/catalog`);
    expect(response.status).toBe(200);
    const envelope = await response.json();
    expect(envelope.catalog).toEqual(sharedCatalogPackage.CATALOG);
    expect(sharedCatalogPackage.verifyCatalogIntegrity(envelope.catalog)).toBe(true);
    expect(envelope.catalog).toMatchObject({
      schemaVersion: "gp-overwatch-catalog/v1",
      version: 1,
      checksumAlgorithm: "sha256",
    });
    expect(envelope.catalog.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(envelope.catalog.skills.map((skill: { id: string }) => skill.id)).toEqual([
      "host.processes",
      "host.listeners",
      "host.security-posture",
      "defense.stop-process",
      "defense.isolate-host",
    ]);
    expect(envelope.knowledgeContext.provenance.checksumIsSignature).toBe(false);
    expect(envelope.knowledgeContext.cloudC2.status).toBe("unknown");
    expect(JSON.stringify(envelope)).not.toMatch(/hostObservation|credential|api.?key|secret/i);
  });

  it("returns the exact package CATALOG object on the native GUI parity endpoint", async () => {
    const response = await fetch(`${origin}/spiderclaw/native/overwatch/catalog`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(sharedCatalogPackage.CATALOG);
  });
});