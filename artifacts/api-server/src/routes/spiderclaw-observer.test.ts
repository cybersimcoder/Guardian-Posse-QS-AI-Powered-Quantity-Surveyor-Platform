import express from "express";
import { createServer, request, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createSpiderClawObserverRouter, OBSERVER_PAIR_PATH } from "./spiderclaw-observer.js";
import { createHubObservationRouter, HUB_OBSERVATION_PATH } from "./spiderclaw-hub-observation.js";
import { createHubObservationStore } from "../services/spiderclawHubObservation.js";
import { readPairedObserver } from "../services/spiderclawObserverPairing.js";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query } }));

describe("keyless Jacob pairing with the existing native observation feed", () => {
  let server: Server, origin: string;
  let stored: { credential_hash: string; hub_id: string | null; expires_at: string } | undefined;
  let active = true, managed = false, time = Date.now(), hubId = "fixture-hub";
  const store = createHubObservationStore();
  const headers = { "X-SpiderClaw-Pairing": "jacob" };
  beforeAll(async () => {
    const app = express();
    // Actual full paths and production ordering: no browser auth decoration,
    // body parsing, collection endpoint, or alternate weaker reader.
    app.use(createHubObservationRouter(store, () => active, () => ({
      token: undefined, expiresAt: undefined, hubId, credentialHubId: undefined, transportCredentials: [],
    }), () => time, readPairedObserver));
    app.use(createSpiderClawObserverRouter(() => active, () => hubId, () => managed));
    app.use(express.json());
    server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw Error("fixture listener unavailable");
    origin = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve())); });
  beforeEach(() => {
    active = true; managed = false; stored = undefined; time = Date.now(); hubId = "fixture-hub"; query.mockReset();
    query.mockImplementation(async (sql: string, args: string[] = []) => {
      if (sql.startsWith("WITH paired AS")) {
        if (stored) return { rows: [] };
        stored = { credential_hash: args[0], hub_id: args[1], expires_at: args[2] };
        return { rows: [{ id: 1 }] };
      }
      if (sql.startsWith("DELETE")) {
        if (!stored || args[0] !== stored.credential_hash || args[1] !== stored.hub_id) return { rows: [] };
        stored = undefined; return { rows: [{ id: 1 }] };
      }
      if (sql.startsWith("SELECT")) return { rows: stored ? [{ ...stored }] : [] };
      return { rows: [] };
    });
  });
  const pair = () => fetch(origin + OBSERVER_PAIR_PATH, { method: "POST", headers });
  const read = (credential: string) => fetch(origin + HUB_OBSERVATION_PATH, { headers: { Authorization: `Bearer ${credential}` } });

  it("rejects inactive hosts, origins, cookies, proxy headers, wrong Host and parameters before persistence", async () => {
    active = false; expect((await pair()).status).toBe(503); active = true;
    expect((await fetch(origin + OBSERVER_PAIR_PATH, { method: "POST" })).status).toBe(403);
    for (const extra of [{ Origin: "https://browser.example" }, { Cookie: "fixture=1" }, { "X-Forwarded-For": "127.0.0.1" }]) {
      expect((await fetch(origin + OBSERVER_PAIR_PATH, { method: "POST", headers: { ...headers, ...extra } })).status).toBe(403);
    }
    // Native fetch normalizes Host; raw HTTP proves the hostile header arrived.
    const wrongHost = await new Promise<number>((resolve, reject) => {
      const req = request(origin + OBSERVER_PAIR_PATH, { method: "POST", headers: { ...headers, Host: "external.example" } },
        response => { response.resume(); resolve(response.statusCode ?? 0); });
      req.on("error", reject); req.end();
    });
    expect(wrongHost).toBe(403);
    expect((await fetch(origin + OBSERVER_PAIR_PATH + "?owner=other", { method: "POST", headers })).status).toBe(400);
    expect((await fetch(origin + OBSERVER_PAIR_PATH, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: "{}" })).status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
  it("pairs once with a hashed, finite-expiry, exact-Hub credential and revokes only that reader", async () => {
    const response = await pair(); expect(response.status).toBe(201);
    const { credential, expiresAt } = await response.json() as { credential: string; expiresAt: string };
    expect(credential).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(stored?.credential_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored?.credential_hash).not.toBe(credential);
    expect(stored?.hub_id).toBe(hubId);
    expect(Date.parse(expiresAt)).toBeGreaterThan(time);
    expect((await pair()).status).toBe(409);
    expect((await read("Z".repeat(43))).status).toBe(401);
    expect((await fetch(origin + OBSERVER_PAIR_PATH, { method: "DELETE", headers: { ...headers, Authorization: `Bearer ${"Z".repeat(43)}` } })).status).toBe(401);
    expect((await fetch(origin + OBSERVER_PAIR_PATH, { method: "DELETE", headers: { ...headers, Authorization: `Bearer ${credential}` } })).status).toBe(204);
    expect((await read(credential)).status).toBe(503);
  });
  it("uses the existing store without collecting, adding schema or exposing host details on a read", async () => {
    const { credential } = await (await pair()).json() as { credential: string };
    store.record(hubId, "ok", new Date(time).toISOString());
    query.mockClear();
    const response = await read(credential);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      source: "spiderclaw", signedReceipt: false, deviceScope: "same-device-hub-only",
      observation: { status: "observed", signals: { dns: "not-checked", health: "passed" } },
    });
    expect(query.mock.calls.every(([sql]) => String(sql).startsWith("SELECT"))).toBe(true);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await fetch(origin + HUB_OBSERVATION_PATH, { headers: { Authorization: `Bearer ${credential}`, Cookie: "fixture=1" } })).status).toBe(403);
    time += 61000;
    expect((await (await read(credential)).json()).observation).toBeNull();
  });
  it("rejects expired, different-Hub and unbound legacy rows rather than adopting them", async () => {
    const { credential } = await (await pair()).json() as { credential: string };
    hubId = "other-hub"; expect((await read(credential)).status).toBe(503);
    hubId = "fixture-hub"; stored!.hub_id = null; expect((await read(credential)).status).toBe(503);
    stored!.hub_id = hubId; time += 61 * 60 * 1000;
    expect((await read(credential)).status).toBe(401);
  });
  it("does not replace managed reader configuration and fails closed when persistence is unavailable", async () => {
    managed = true; expect((await pair()).status).toBe(409); expect(query).not.toHaveBeenCalled();
    managed = false; query.mockRejectedValue(Error("fixture unavailable"));
    expect((await pair()).status).toBe(503);
  });
  it("mounts pairing before browser decoration and does not install a second feed in the command router", () => {
    const app = readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    expect(app.indexOf("app.use(spiderclawObserverPairingRouter)")).toBeLessThan(app.indexOf('app.set("trust proxy"'));
    expect(readFileSync(new URL("./sc-command-agent.ts", import.meta.url), "utf8")).not.toContain("createSpiderClawObserverRouter");
  });
});
