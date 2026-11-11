import express from "express";
import http from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SUPER_ADMINS } from "@workspace/admin-emails";
import { generateToken } from "../middleware/security.js";
vi.mock("../services/catalogRuntimeReadiness.js", () => ({
  catalogRuntimeReadiness: async (ownerEmail: string, ownerSource: string) => ({
    schema: "gp.catalog-runtime-readiness.v1", ownerEmail, ownerSource,
    observedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 60_000).toISOString(),
    authorityAvailable: false, codebookMode: "unavailable", acceptanceState: "unavailable",
    installedRuntimeState: "not_reported", installedObservedAt: null,
    transportConnected: false, lastSuccessfulCheckin: null,
    receiptBoundAcknowledgements: 0, verigateEvidenceState: "missing", sourceGaps: [],
    productionAccepted: false,
  }),
}));

// security.ts captures its signing configuration at import time. These tests
// must not depend on (or use) the developer's real application signing key.
vi.hoisted(() => {
  vi.stubEnv("SESSION_SECRET", "nucleus-proxy-test-fixture-key-not-for-production");
});

const calls: Array<{ operation: string; actor: string }> = [];

vi.mock("../services/pcm4CodebookRegistry.js", () => ({
  pcm4CodebookRegistry: {
    status: () => ({ schema: "private", codebooks: [{ artifactDigest: "secret" }] }),
    registerCandidate: ({ actor }: { actor: string }) => {
      calls.push({ operation: "candidate", actor });
      return { artifactDigest: "candidate-digest" };
    },
    approve: (_digest: string, actor: string) => {
      calls.push({ operation: "approve", actor });
      return {};
    },
    activate: (_digest: string, actor: string) => {
      calls.push({ operation: "activate", actor });
      return {};
    },
    revoke: (_digest: string, actor: string) => {
      calls.push({ operation: "revoke", actor });
      return { artifactDigest: "digest" };
    },
    promote: (_digest: string, actor: string) => {
      calls.push({ operation: "promote", actor });
      return {};
    },
    suspendProduction: () => undefined,
  },
}));

vi.mock("../services/pcm4CodebookAcceptance.js", () => ({
  pcm4CodebookAcceptanceRegistry: {
    status: () => ({
      records: [{
        passed: true,
        attestedAt: "2025-01-01T00:00:00.000Z",
        revokedAt: null,
        attestationSignerFingerprint: "trusted",
        attestedBy: "reviewer@example.test",
      }],
      promotionEligible: true,
      trustedReviewerFingerprint: "trusted",
    }),
    run: ({ actor }: { actor: string }) => {
      calls.push({ operation: "acceptance-run", actor });
      return {};
    },
    attest: (_digest: string, _signature: string, actor: string) => {
      calls.push({ operation: "attest", actor });
      return {};
    },
    revoke: (_digest: string, actor: string) => {
      calls.push({ operation: "acceptance-revoke", actor });
      return { artifactDigest: "digest" };
    },
    exportRecord: () => ({}),
  },
}));

const app = express();
app.use(express.json());
let server: http.Server;
let baseUrl: string;
let superAdminToken: string;
let operatorToken: string;

beforeAll(async () => {
  superAdminToken = generateToken(SUPER_ADMINS[0], true);
  operatorToken = generateToken("operator@example.test", true);
  const { default: router } = await import("./nucleus-proxy.js");
  app.use(router);
  await new Promise<void>(resolve => {
    server = app.listen(0, () => {
      const address = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
  vi.unstubAllEnvs();
});

async function request(path: string, init?: RequestInit) {
  return fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
}

const mutatingRoutes = [
  ["/nucleus/codebooks/candidates", { artifact: {}, signature: "sig" }],
  ["/nucleus/codebooks/digest/approve", {}],
  ["/nucleus/codebooks/digest/activate", {}],
  ["/nucleus/codebooks/digest/revoke", { reason: "test" }],
  ["/nucleus/codebooks/digest/promote", {}],
  ["/nucleus/codebooks/digest/acceptance-runs", { workloadId: "w", cases: [] }],
  ["/nucleus/codebooks/acceptance-runs/digest/attest", { signature: "sig" }],
  ["/nucleus/codebooks/acceptance-runs/digest/revoke", { reason: "test" }],
] as const;

describe("PCM4 codebook lifecycle route authorization", () => {
  it("keeps live catalogue evidence private, derives the owner and forbids cache reuse", async () => {
    expect((await request("/nucleus/catalog-readiness")).status).toBe(401);
    expect((await request("/nucleus/catalog-readiness", {
      headers: { authorization: `Bearer ${operatorToken}` },
    })).status).toBe(403);
    expect((await request("/nucleus/catalog-readiness", {
      headers: { authorization: "Bearer forged", "x-user-email": SUPER_ADMINS[0] },
    })).status).toBe(401);
    const response = await request("/nucleus/catalog-readiness?ownerEmail=attacker@example.test", {
      headers: { authorization: `Bearer ${superAdminToken}`, "x-user-email": "attacker@example.test" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({
      ownerEmail: SUPER_ADMINS[0].toLowerCase(), ownerSource: "clerk", productionAccepted: false,
    });
  });
  it.each(mutatingRoutes)("rejects anonymous requests to %s", async (path, body) => {
    expect((await request(path, { method: "POST", body: JSON.stringify(body) })).status).toBe(401);
  });

  it.each(mutatingRoutes)("rejects a signed-in non-super-admin to %s", async (path, body) => {
    const response = await request(path, {
      method: "POST",
      headers: { authorization: `Bearer ${operatorToken}` },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(403);
  });

  it.each(mutatingRoutes)("rejects a forged bearer claim to %s", async (path, body) => {
    const response = await request(path, {
      method: "POST",
      headers: { authorization: "Bearer not-a-signed-session", "x-user-email": SUPER_ADMINS[0] },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(401);
  });

  it("derives every lifecycle actor from the verified identity, not a request claim", async () => {
    calls.length = 0;
    for (const [path, body] of mutatingRoutes) {
      await request(path, {
        method: "POST",
        headers: {
          authorization: `Bearer ${superAdminToken}`,
          "x-user-email": "attacker@example.test",
        },
        body: JSON.stringify(body),
      });
    }
    expect(calls).toHaveLength(mutatingRoutes.length);
    expect(calls.every(call => call.actor === SUPER_ADMINS[0])).toBe(true);
  });
});

describe("public Nucleus status disclosure policy", () => {
  it("returns health/mode only and protects PCM4 governance status", async () => {
    const response = await request("/nucleus/status");
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).not.toHaveProperty("pcm4");
    expect(body.encoder).not.toHaveProperty("url");
    expect(body.encoder).not.toHaveProperty("nodeId");
    expect(body.encoder).not.toHaveProperty("blocksEncoded");
    expect(body.encoder).not.toHaveProperty("telemetryMirror");
    expect(body.decoder).not.toHaveProperty("telemetryMirror");
    expect(body).not.toHaveProperty("chainDepth");
  });

  it("requires a super-admin for detailed Codebook status", async () => {
    expect((await request("/nucleus/codebooks/status")).status).toBe(401);
    expect((await request("/nucleus/codebooks/status", {
      headers: { authorization: `Bearer ${operatorToken}` },
    })).status).toBe(403);
    expect((await request("/nucleus/codebooks/status", {
      headers: { authorization: `Bearer ${superAdminToken}` },
    })).status).toBe(200);
  });
});