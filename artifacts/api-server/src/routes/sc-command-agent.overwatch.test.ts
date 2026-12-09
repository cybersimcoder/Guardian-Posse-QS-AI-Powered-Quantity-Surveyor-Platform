import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import { randomBytes } from "node:crypto";
import { get } from "node:http";

const CATALOG = {
  schemaVersion: "gp-overwatch-catalog/v1",
  version: 1,
  integrations: ["desktop", "spiderclaw"],
  skills: [
    { id: "host.processes", category: "host", access: "read_only", description: "Observe the host process table.", platforms: ["darwin", "linux"], executionStatus: "available" },
    { id: "host.listeners", category: "host", access: "read_only", description: "Observe TCP listeners.", platforms: ["darwin", "linux"], executionStatus: "available" },
    { id: "host.security-posture", category: "host", access: "read_only", description: "Read macOS security posture.", platforms: ["darwin"], executionStatus: "available" },
    { id: "defense.stop-process", category: "defense", access: "execution", description: "No executor.", platforms: [], executionStatus: "unavailable" },
    { id: "defense.isolate-host", category: "defense", access: "execution", description: "No executor.", platforms: [], executionStatus: "unavailable" },
  ],
  checksumAlgorithm: "sha256",
  checksum: "a".repeat(64),
} as const;

const {
  query,
  execFile,
  spawn,
  executeReadOnlySkill,
  getResponseReadiness,
} = vi.hoisted(() => ({
  query: vi.fn(async () => ({ rows: [] })),
  execFile: vi.fn(),
  spawn: vi.fn(),
  executeReadOnlySkill: vi.fn(async (skillId: string) => ({ skillId, status: "observed" })),
  getResponseReadiness: vi.fn(() => ({ status: "NOT_READY", ready: false })),
}));

vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("node:child_process", () => ({ execFile, spawn }));
vi.mock("../middleware/security.js", () => ({
  getUserEmail: (req: express.Request) => (req as express.Request & { verifiedEmail?: string }).verifiedEmail ?? null,
  requireAdmin: (req: express.Request, res: express.Response, next: express.NextFunction) =>
    (req as express.Request & { verifiedIsAdmin?: boolean }).verifiedIsAdmin
      ? next()
      : res.status(403).json({ error: "Admin access required." }),
  requireAuth: (_req: express.Request, _res: express.Response, next: express.NextFunction) => next(),
  verifyToken: vi.fn(),
}));
vi.mock("../middleware/clerkOrLegacyAdmin.js", () => ({
  requireClerkAdminOrLegacyAuth: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!["Bearer signed-fixture", "Bearer signed-non-admin"].includes(String(req.headers.authorization))) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const claims = req as express.Request & { verifiedEmail?: string; verifiedIsAdmin?: boolean };
    claims.verifiedEmail = req.headers.authorization === "Bearer signed-fixture"
      ? "admin@example.com"
      : "user@example.com";
    claims.verifiedIsAdmin = req.headers.authorization === "Bearer signed-fixture";
    next();
  },
}));
vi.mock("../services/cyberOverwatchCatalog.js", () => ({
  getCatalog: () => CATALOG,
  getPublicCatalogEnvelope: () => ({
    catalog: CATALOG,
    knowledgeContext: {
      provenance: {
        packageName: "@workspace/cyber-overwatch",
        schemaVersion: CATALOG.schemaVersion,
        version: CATALOG.version,
        checksumAlgorithm: CATALOG.checksumAlgorithm,
        checksum: CATALOG.checksum,
        checksumIsSignature: false,
      },
      publicDescriptions: CATALOG.skills,
      cloudC2: { status: "unknown", reason: "No verified signed node record was supplied." },
    },
  }),
  executeReadOnlySkill,
  getResponseReadiness,
}));
vi.mock("../services/internalAgentActivityRecorder.js", () => ({
  recordInternalActivityInvocation: vi.fn(async () => undefined),
  recordInternalAgentActivity: vi.fn(async () => undefined),
}));
vi.mock("../lib/inferenceAudit.js", () => ({ logInference: vi.fn().mockResolvedValue({ status: "RECORDED" }) }));
vi.mock("../lib/spiderclawInferencePolicy.js", () => ({ authorizeSpiderclawInference: vi.fn().mockResolvedValue("synthetic:authorization") }));

const { default: router } = await import("./sc-command-agent.js");

describe("SpiderClaw shared Cyber Overwatch API", () => {
  const previousFlag = process.env.SPIDERCLAW_LOCAL_COMMANDS;
  let server: ReturnType<express.Express["listen"]>;
  let origin: string;

  beforeEach(async () => {
    query.mockReset();
    execFile.mockClear();
    spawn.mockClear();
    executeReadOnlySkill.mockClear();
    getResponseReadiness.mockClear();
    process.env.SPIDERCLAW_LOCAL_COMMANDS = "1";
    const app = express();
    app.use(express.json());
    app.get("/fixture/api/healthz", (_req, res) => res.json({ status: "ok" }));
    app.use("/spiderclaw", router);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    expect(execFile).not.toHaveBeenCalled();
    expect(spawn).not.toHaveBeenCalled();
    if (previousFlag === undefined) delete process.env.SPIDERCLAW_LOCAL_COMMANDS;
    else process.env.SPIDERCLAW_LOCAL_COMMANDS = previousFlag;
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => error ? reject(error) : resolve()),
    );
  });

  async function observe(body: unknown, authorization?: string) {
    return fetch(`${origin}/spiderclaw/overwatch/observe`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authorization ? { Authorization: authorization } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  it("keeps Hub health on the local admin route and rejects caller-selected targets", async () => {
    const check = (body: unknown, authorization?: string) => fetch(`${origin}/spiderclaw/overwatch/hub-health`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(authorization ? { Authorization: authorization } : {}) },
      body: JSON.stringify(body),
    });
    expect((await check({})).status).toBe(401);
    expect((await check({}, "Bearer signed-non-admin")).status).toBe(403);
    expect((await check({ url: `${origin}/api` }, "Bearer signed-fixture")).status).toBe(400);
    vi.stubEnv("SPIDERCLAW_HUB_API_BASE", `${origin}/not-api`);
    try {
      const response = await check({}, "Bearer signed-fixture");
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toMatchObject({ observation: { status: "blocked" }, signedReceipt: false });
      vi.stubEnv("SPIDERCLAW_HUB_API_BASE", `${origin}/fixture/api`);
      const ready = await check({}, "Bearer signed-fixture");
      expect(await ready.json()).toMatchObject({
        observation: { status: "observed", signals: { health: "passed" } }, signedReceipt: false,
      });
      const token = randomBytes(32).toString("base64url");
      vi.stubEnv("SPIDERCLAW_OBSERVATION_READ_TOKEN", token);
      const url = `${origin}/spiderclaw/overwatch/latest-hub-check`;
      const headers = { Authorization: `Bearer ${token}` };
      expect((await fetch(url)).status).toBe(401);
      const wrongHost = await new Promise<number | undefined>((resolve, reject) => {
        get(url, { headers: { ...headers, Host: "example.test" } }, (response) => {
          response.resume();
          resolve(response.statusCode);
        }).on("error", reject);
      });
      expect(wrongHost).toBe(403);
      expect((await fetch(`${url}?target=other`, { headers })).status).toBe(400);
      const summary = await fetch(url, { headers });
      expect(summary.headers.get("cache-control")).toBe("no-store");
      expect(await summary.json()).toMatchObject({
        source: "spiderclaw", signedReceipt: false,
        observation: { status: "observed", signals: { health: "passed" } },
      });
      expect((await check({}, `Bearer ${token}`)).status).toBe(401);
      const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_001);
      try {
        expect(await (await fetch(url, { headers })).json()).toMatchObject({ observation: null });
      } finally {
        clock.mockRestore();
      }
      vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "0");
      expect((await fetch(url, { headers })).status).toBe(503);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("pairs one local observation reader without a shared key and fails closed otherwise", async () => {
    let stored: string | null = null;
    query.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.includes("CREATE TABLE")) return { rows: [], rowCount: 0 };
      if (sql.includes("INSERT INTO spiderclaw_observer_pairing")) {
        if (stored) return { rows: [], rowCount: 0 };
        stored = String(values?.[0]);
        return { rows: [{ id: 1 }], rowCount: 1 };
      }
      if (sql.includes("SELECT credential_hash")) return { rows: stored ? [{ credential_hash: stored }] : [], rowCount: stored ? 1 : 0 };
      if (sql.includes("DELETE FROM spiderclaw_observer_pairing")) {
        if (stored && stored === values?.[0]) { stored = null; return { rows: [{ id: 1 }], rowCount: 1 }; }
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 0 };
    });
    vi.stubEnv("SPIDERCLAW_OBSERVATION_READ_TOKEN", "");
    try {
      const pair = `${origin}/spiderclaw/overwatch/observer/pair`;
      const jacob = { "X-SpiderClaw-Pairing": "jacob" };
      expect((await fetch(pair, { method: "POST" })).status).toBe(403);
      expect((await fetch(pair, { method: "POST", headers: { ...jacob, Origin: "http://evil.test" } })).status).toBe(403);
      const first = await fetch(pair, { method: "POST", headers: jacob });
      expect(first.status).toBe(201);
      const { credential } = await first.json() as { credential: string };
      expect(credential).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect((await fetch(pair, { method: "POST", headers: jacob })).status).toBe(409);
      const latest = `${origin}/spiderclaw/overwatch/latest-hub-check`;
      expect((await fetch(latest, { headers: { Authorization: `Bearer ${credential}` } })).status).toBe(200);
      const wrong = randomBytes(32).toString("base64url");
      expect((await fetch(latest, { headers: { Authorization: `Bearer ${wrong}` } })).status).toBe(401);
      expect((await fetch(pair, { method: "DELETE", headers: { ...jacob, Authorization: `Bearer ${wrong}` } })).status).toBe(401);
      expect((await fetch(pair, { method: "DELETE", headers: { ...jacob, Authorization: `Bearer ${credential}` } })).status).toBe(204);
      expect((await fetch(latest, { headers: { Authorization: `Bearer ${credential}` } })).status).toBe(401);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("serves bounded static public descriptions and the exact package catalog for native GUI parity", async () => {
    const publicResponse = await fetch(`${origin}/spiderclaw/overwatch/catalog`);
    expect(publicResponse.status).toBe(200);
    const publicBody = await publicResponse.json();
    expect(publicBody.catalog).toEqual(CATALOG);
    expect(publicBody.knowledgeContext.provenance.checksumIsSignature).toBe(false);
    expect(publicBody.knowledgeContext.cloudC2.status).toBe("unknown");
    expect(JSON.stringify(publicBody)).not.toMatch(/hostObservation|credential|api.?key|secret/i);

    const nativeResponse = await fetch(`${origin}/spiderclaw/native/overwatch/catalog`);
    expect(nativeResponse.status).toBe(200);
    expect(await nativeResponse.json()).toEqual(CATALOG);
  });

  it("denies anonymous observation requests before dispatch", async () => {
    expect((await observe({ skillId: "host.processes" })).status).toBe(401);
    expect(executeReadOnlySkill).not.toHaveBeenCalled();
  });

  it("requires the admin authorization layer after authentication", async () => {
    expect((await observe({ skillId: "host.processes" }, "Bearer signed-non-admin")).status).toBe(403);
    expect(executeReadOnlySkill).not.toHaveBeenCalled();
  });

  it("requires explicit local activation and never dispatches while disabled", async () => {
    delete process.env.SPIDERCLAW_LOCAL_COMMANDS;
    expect((await observe({ skillId: "host.processes" }, "Bearer signed-fixture")).status).toBe(503);
    expect(executeReadOnlySkill).not.toHaveBeenCalled();
  });

  it("rejects unknown and defense skills without invoking the executor", async () => {
    expect((await observe({ skillId: "host.run-command" }, "Bearer signed-fixture")).status).toBe(400);
    expect((await observe({ skillId: "defense.stop-process" }, "Bearer signed-fixture")).status).toBe(403);
    expect((await observe({ skillId: "defense.isolate-host" }, "Bearer signed-fixture")).status).toBe(403);
    expect(executeReadOnlySkill).not.toHaveBeenCalled();
  });

  it("rejects extra fields so callers cannot provide commands or argv", async () => {
    const response = await observe(
      { skillId: "host.processes", command: "touch /tmp/should-not-run", argv: ["touch"] },
      "Bearer signed-fixture",
    );
    expect(response.status).toBe(400);
    expect(executeReadOnlySkill).not.toHaveBeenCalled();
  });

  it("checks current project ownership before reaching any executor", async () => {
    query.mockResolvedValue({ rows: [{ owner_email: "different@example.com" }] });
    const response = await observe(
      { skillId: "host.processes", projectId: 12 },
      "Bearer signed-fixture",
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "project_owner_required" });
    expect(executeReadOnlySkill).not.toHaveBeenCalled();
  });

  it("does not execute observations on a non-Darwin API host", async () => {
    if (process.platform === "darwin") return;
    const response = await observe({ skillId: "host.processes" }, "Bearer signed-fixture");
    expect(response.status).toBe(503);
    expect(executeReadOnlySkill).not.toHaveBeenCalled();
  });

  it.skipIf(process.platform !== "darwin")("dispatches only an allowed skill ID on local Darwin", async () => {
    executeReadOnlySkill.mockResolvedValue({ skillId: "host.processes", status: "observed" });
    const response = await observe({ skillId: "host.processes" }, "Bearer signed-fixture");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.source).toMatchObject({ catalogVersion: 1, checksumIsSignature: false });
    expect(body.readiness).toMatchObject({ status: "NOT_READY", ready: false });
    expect(executeReadOnlySkill).toHaveBeenCalledExactlyOnceWith("host.processes");
  });
});