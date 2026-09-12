import http from "node:http";
import type { AddressInfo } from "node:net";
import crypto from "node:crypto";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn() },
}));

import { pool } from "@workspace/db";
import { lapPublicRouter } from "./lap.js";

const queryMock = vi.mocked(pool.query);
let server: http.Server;
let baseUrl = "";
let storedSessionToken = "";

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api", lapPublicRouter);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(() => {
  storedSessionToken = "";
  queryMock.mockReset();
  queryMock.mockImplementation(async (query: string, values: unknown[] = []) => {
    if (query.includes("INSERT INTO lap_sessions")) {
      storedSessionToken = String(values[1]);
      return { rows: [] };
    }
    if (query.includes("SELECT session_token")) {
      return {
        rows: storedSessionToken
          ? [{ session_token: storedSessionToken, last_heartbeat: new Date() }]
          : [],
      };
    }
    if (query.includes("UPDATE lap_sessions SET last_heartbeat")) {
      return {
        rows: [{
          id: 1,
          started_at: new Date(Date.now() - 1_000),
          events_emitted: 0,
          intents_submitted: 0,
        }],
      };
    }
    return { rows: [] };
  });
});

afterAll(() => new Promise<void>((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve());
}));

async function register() {
  const response = await fetch(`${baseUrl}/api/lap/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "LAP-Version": "1.0.0" },
    body: JSON.stringify({ agentName: "mac-hub-agent", capabilities: ["scan"] }),
  });
  return response.json() as Promise<{ agentId: string; sessionToken: string }>;
}

async function heartbeat(agentId: string, sessionToken?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "LAP-Version": "1.0.0",
    "LAP-Agent-Id": agentId,
  };
  if (sessionToken) headers["X-LAP-Session"] = sessionToken;
  return fetch(`${baseUrl}/api/lap/heartbeat`, { method: "POST", headers });
}

describe("LAP production session authentication", () => {
  it("stores new session tokens as SHA-256 digests and requires the issued token", async () => {
    const registration = await register();

    expect(storedSessionToken).toBe(
      `sha256:${crypto.createHash("sha256").update(registration.sessionToken).digest("hex")}`,
    );
    expect(storedSessionToken).not.toContain(registration.sessionToken);
    expect((await heartbeat(registration.agentId)).status).toBe(401);
    expect((await heartbeat(registration.agentId, "tok_wrong")).status).toBe(401);
    expect((await heartbeat(registration.agentId, registration.sessionToken)).status).toBe(200);
  });
});