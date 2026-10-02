import express from "express";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import type { OTComplyReadObservation } from "../services/otcomplyReadObservation.js";
import type {
  OTComplyReadObservationBinding,
  OTComplyReadObservationRouteDependencies,
} from "./otcomply-read-observation.js";

process.env.SESSION_SECRET = "otcomply-read-observation-route-test-secret";
const { generateToken } = await import("../middleware/security.js");
const { createOTComplyReadObservationRouter } = await import("./otcomply-read-observation.js");

const API_PATH = "/api/evidence/otcomply/read-observation";

function observation(projectId: number, clientId: string, actorEmail = "admin@example.test"): OTComplyReadObservation {
  return {
    schemaVersion: "otcomply-read-observation/v1",
    projectId,
    clientId,
    actorEmail,
    observedAt: "2025-02-03T04:05:06.000Z",
    health: { httpStatus: 200, bodyKind: "json", responseBytes: 16, state: "reachable" },
    clientDocuments: { httpStatus: 401, bodyKind: "json", responseBytes: 34, access: "unauthorized" },
    openapi: { httpStatus: 401, bodyKind: "json", responseBytes: 34, featureSchema: "unknown" },
    observationDigest: "d".repeat(64),
    digestMeaning: "canonical metadata checksum; not a signature",
    boundary: {
      evidenceTransfer: "not_requested",
      providerReceipt: "not_observed",
      providerReview: "unknown",
      approval: "unknown",
    },
  };
}

function makeDependencies(initialBinding: OTComplyReadObservationBinding | null = {
  projectId: 7,
  clientId: "project-seven-client",
}) {
  const state = {
    binding: initialBinding,
    stored: new Map<string, OTComplyReadObservation>(),
    resolutions: 0,
  };
  const deps: OTComplyReadObservationRouteDependencies = {
    resolveBinding: vi.fn(async (projectId: number) => {
      state.resolutions += 1;
      return state.binding?.projectId === projectId ? { ...state.binding } : null;
    }),
    getLatest: vi.fn(async (projectId: number, clientId: string) => {
      return state.stored.get(`${projectId}:${clientId}`) ?? null;
    }),
    ensureStore: vi.fn(async () => undefined),
    probe: vi.fn(async input => observation(input.projectId, input.clientId, input.actorEmail)),
    persist: vi.fn(async (value: OTComplyReadObservation) => {
      if (state.binding?.projectId !== value.projectId || state.binding.clientId !== value.clientId) return false;
      state.stored.set(`${value.projectId}:${value.clientId}`, value);
      return true;
    }),
  };
  return { state, deps };
}

async function startServer(dependencies: OTComplyReadObservationRouteDependencies) {
  const app = express();
  app.use(express.json());
  app.use("/api", createOTComplyReadObservationRouter(dependencies));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    baseUrl,
    close: () => new Promise<void>((resolve, reject) =>
      server.close(error => error ? reject(error) : resolve())),
  };
}

describe("OTComply read observation routes", () => {
  let server: Awaited<ReturnType<typeof startServer>> | undefined;

  beforeEach(async () => {
    await server?.close();
    server = undefined;
  });

  afterAll(async () => {
    await server?.close();
  });

  it("requires a verified admin for cross-project observation reads and checks", async () => {
    const { deps } = makeDependencies();
    server = await startServer(deps);
    const headers = { authorization: `Bearer ${generateToken("staff@example.test", false)}` };

    const read = await fetch(`${server.baseUrl}${API_PATH}?projectId=7`, { headers });
    const check = await fetch(`${server.baseUrl}${API_PATH}/check`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ projectId: 7 }),
    });

    expect(read.status).toBe(403);
    expect(check.status).toBe(403);
    expect(deps.resolveBinding).not.toHaveBeenCalled();
    expect(deps.probe).not.toHaveBeenCalled();
  });

  it("reads only a last observation bound to the current project/client and performs no external probe", async () => {
    const { state, deps } = makeDependencies();
    state.stored.set("7:old-client-from-prior-binding", observation(7, "old-client-from-prior-binding"));
    server = await startServer(deps);

    const response = await fetch(`${server.baseUrl}${API_PATH}?projectId=7`, {
      headers: { authorization: `Bearer ${generateToken("admin@example.test", true)}` },
    });
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result).toMatchObject({
      projectId: 7,
      clientId: "project-seven-client",
      observation: null,
      outboundBoundary: { receipt: "not_observed", providerReview: "unknown", approval: "unknown" },
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(deps.probe).not.toHaveBeenCalled();
    expect(deps.getLatest).toHaveBeenCalledWith(7, "project-seven-client");
  });

  it("checks only the durable bound destination, persists its sanitized metadata, and reports the non-receipt boundary", async () => {
    const { state, deps } = makeDependencies();
    server = await startServer(deps);

    const response = await fetch(`${server.baseUrl}${API_PATH}/check`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${generateToken("admin@example.test", true)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ projectId: 7 }),
    });
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(deps.probe).toHaveBeenCalledWith({
      projectId: 7,
      clientId: "project-seven-client",
      actorEmail: "admin@example.test",
    });
    expect(state.stored.get("7:project-seven-client")).toMatchObject({
      clientDocuments: { httpStatus: 401, access: "unauthorized" },
      health: { httpStatus: 200, state: "reachable" },
    });
    expect(result.observation).toMatchObject({
      health: { state: "reachable" },
      clientDocuments: { access: "unauthorized", httpStatus: 401 },
      openapi: { featureSchema: "unknown" },
      boundary: {
        evidenceTransfer: "not_requested",
        providerReceipt: "not_observed",
        providerReview: "unknown",
        approval: "unknown",
      },
    });
    expect(result.outboundBoundary).toEqual({
      receipt: "not_observed",
      providerReview: "unknown",
      approval: "unknown",
    });
    expect(JSON.stringify(result)).not.toContain("Authorization");
  });

  it("rejects caller-selected clients, missing projects, and unbound projects without probing", async () => {
    const { deps } = makeDependencies({ projectId: 7, clientId: null });
    server = await startServer(deps);
    const headers = {
      authorization: `Bearer ${generateToken("admin@example.test", true)}`,
      "content-type": "application/json",
    };
    const callerClient = await fetch(`${server.baseUrl}${API_PATH}/check`, {
      method: "POST",
      headers,
      body: JSON.stringify({ projectId: 7, clientId: "attacker-selected-client" }),
    });
    const callerReadClient = await fetch(`${server.baseUrl}${API_PATH}?projectId=7&clientId=attacker-selected-client`, {
      headers: { authorization: headers.authorization },
    });
    const unbound = await fetch(`${server.baseUrl}${API_PATH}/check`, {
      method: "POST",
      headers,
      body: JSON.stringify({ projectId: 7 }),
    });
    const missing = await fetch(`${server.baseUrl}${API_PATH}?projectId=999`, {
      headers: { authorization: headers.authorization },
    });

    expect(callerClient.status).toBe(400);
    expect((await callerClient.json()).error).toBe("client_id_not_accepted");
    expect(callerReadClient.status).toBe(400);
    expect((await callerReadClient.json()).error).toBe("client_id_not_accepted");
    expect(unbound.status).toBe(409);
    expect(missing.status).toBe(404);
    expect(deps.probe).not.toHaveBeenCalled();
  });

  it("does not persist a result if the project binding changed while upstream reads were running", async () => {
    const { state, deps } = makeDependencies();
    let resolves = 0;
    deps.resolveBinding = vi.fn(async projectId => {
      resolves += 1;
      state.resolutions = resolves;
      return projectId === 7
        ? { projectId: 7, clientId: resolves === 1 ? "client-before-check" : "client-after-check" }
        : null;
    });
    server = await startServer(deps);

    const response = await fetch(`${server.baseUrl}${API_PATH}/check`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${generateToken("admin@example.test", true)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ projectId: 7 }),
    });

    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("project_binding_changed");
    expect(deps.probe).toHaveBeenCalledWith({
      projectId: 7,
      clientId: "client-before-check",
      actorEmail: "admin@example.test",
    });
    expect(deps.persist).not.toHaveBeenCalled();
  });

  it("rejects missing and invalid project scopes before storage or provider activity", async () => {
    const { deps } = makeDependencies();
    server = await startServer(deps);
    const headers = {
      authorization: `Bearer ${generateToken("admin@example.test", true)}`,
      "content-type": "application/json",
    };
    const noScope = await fetch(`${server.baseUrl}${API_PATH}/check`, {
      method: "POST",
      headers,
      body: JSON.stringify({}),
    });
    const invalidScope = await fetch(`${server.baseUrl}${API_PATH}/check`, {
      method: "POST",
      headers,
      body: JSON.stringify({ projectId: "not-an-id" }),
    });

    expect(noScope.status).toBe(400);
    expect(invalidScope.status).toBe(400);
    expect(deps.ensureStore).not.toHaveBeenCalled();
    expect(deps.probe).not.toHaveBeenCalled();
  });
});