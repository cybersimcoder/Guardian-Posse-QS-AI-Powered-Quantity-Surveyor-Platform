import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { createRequire } from "node:module";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { buildSync } from "esbuild";
import { createHubObservationStore, hubObservationStore } from "../services/spiderclawHubObservation.js";
import { createHubObservationRouter, directLoopback, HUB_OBSERVATION_PATH } from "./spiderclaw-hub-observation.js";
import * as feed from "./spiderclaw-hub-observation.js";
import { createHubHealthRouter } from "./hubHealth.js";

const token = "a".repeat(43);
const fixedNow = Date.now();
const iso = (offset = 0) => new Date(fixedNow + offset).toISOString();
const configuration = () => ({
  token, expiresAt: iso(3600000), hubId: "hub-test", credentialHubId: "hub-test",
  transportCredentials: [] as (string | undefined)[],
});
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map(close => close()));
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
async function serve(app: express.Express) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  cleanups.push(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
async function fixture() {
  const store = createHubObservationStore(), config = configuration();
  let native = true;
  const app = express();
  app.use(createHubObservationRouter(store, () => native, () => config, () => fixedNow));
  const base = await serve(app);
  const read = (headers = {}, suffix = "", method = "GET") => fetch(base + HUB_OBSERVATION_PATH + suffix, {
    method, headers: { Authorization: `Bearer ${token}`, ...headers },
  });
  return { store, config, read, base, disableNative: () => { native = false; } };
}

describe("same-device read-only projection", () => {
  it("returns only fresh allowlisted unsigned observations; never collects", async () => {
    const { store, read } = await fixture();
    expect((await (await read()).json()).observation).toBeNull();
    store.record("hub-test", "ok", iso());
    const response = await read(), payload = await response.json();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(JSON.stringify(payload).length).toBeLessThan(4096);
    expect(payload).toEqual({
      source: "spiderclaw", signedReceipt: false,
      sourceDetail: "existing-local-hub-health-service-probes",
      deviceScope: "same-device-hub-only", maxAgeMs: 60000,
      observation: { checkedAt: iso(), status: "observed",
        signals: { dns: "not-checked", connection: "not-checked", tls: "not-checked", health: "passed" } },
    });
    for (const [status, expected, health] of [["error", "failed", "failed"], ["degraded", "unknown", "unknown"]] as const) {
      store.record("hub-test", status, iso());
      const result = (await (await read()).json()).observation;
      expect([result.status, result.signals.health]).toEqual([expected, health]);
    }
    for (const time of [iso(-60000), iso(1), "invalid"]) {
      store.record("hub-test", "ok", time);
      expect((await (await read()).json()).observation).toBeNull();
    }
    store.record("other-hub", "ok", iso());
    expect((await (await read()).json()).observation).toBeNull();
  });
  it("denies absent, wrong, expired and reused credentials, foreign scopes and proxy traffic", async () => {
    const { config, read, disableNative } = await fixture();
    for (const authorization of ["", `Bearer ${"n".repeat(43)}`, "Bearer node-credential", "Bearer relay-credential"]) {
      expect((await read({ Authorization: authorization })).status).toBe(401);
    }
    config.expiresAt = iso();
    expect((await read()).status).toBe(401);
    config.expiresAt = iso(1000);
    for (const headers of [{ Origin: "http://localhost" }, { Cookie: "session=test" },
      { "X-Forwarded-For": "127.0.0.1" }, { Forwarded: "for=127.0.0.1" }]) {
      expect((await read(headers)).status).toBe(403);
    }
    for (const suffix of ["?hubId=other", "?owner=other", "?projectId=1"]) {
      expect((await read({}, suffix)).status).toBe(403);
    }
    config.credentialHubId = "foreign";
    expect((await read()).status).toBe(403);
    config.credentialHubId = config.hubId;
    config.transportCredentials.push(token);
    expect((await read()).status).toBe(503);
    config.transportCredentials = [];
    config.token = "";
    expect((await read()).status).toBe(503);
    config.token = token;
    disableNative();
    expect((await read()).status).toBe(503);
  });
  it("rejects non-loopback peers regardless of forwarded claims and exposes no write methods", async () => {
    expect(directLoopback({ socket: { remoteAddress: "192.0.2.1" }, headers: { host: "127.0.0.1" } } as never)).toBe(false);
    expect(directLoopback({ socket: { remoteAddress: "127.0.0.1" }, headers: { host: "foreign-hub.invalid" } } as never)).toBe(false);
    const { read } = await fixture();
    for (const method of ["POST", "PUT", "DELETE", "HEAD"]) expect((await read({}, "", method)).status).toBe(405);
  });
  it("is mounted before browser auth and unrelated broad guards", () => {
    const source = readFileSync(resolve("src/app.ts"), "utf8");
    expect(source.indexOf("app.use(spiderclawHubObservationRouter)")).toBeLessThan(source.indexOf("app.use((req: Request"));
  });
});

it("the actual compiled native reader reads a disposable compatible Hub using the existing health pipeline", async () => {
  // Compile the actual maintained native module, not a test-only reader.
  // Self-contained on clean CI checkouts, without an installed Electron app.
  const dir = mkdtempSync(join(tmpdir(), "jacob-hub-reader-"));
  cleanups.push(async () => { rmSync(dir, { recursive: true, force: true }); });
  const outfile = join(dir, "spiderclaw-observation.cjs");
  buildSync({ entryPoints: [resolve("../../desktop/lsoa-agent/src-main/spiderclaw-observation.ts")],
    outfile, platform: "node", format: "cjs", target: "node20", bundle: true });
  const require = createRequire(import.meta.url);
  const { readSpiderClawObservation } = require(outfile);
  const app = express();
  const config = configuration();
  vi.spyOn(feed, "localObservationHost").mockReturnValue(true);
  vi.stubEnv("GP_LOCAL_HUB_ID", config.hubId);
  let probeCalls = 0;
  const ok = async () => { probeCalls++; return { status: "ok", latency_ms: 1 }; };
  app.use(createHubObservationRouter(undefined, () => true, () => config));
  app.use("/api", createHubHealthRouter({ postgres: ok, ollama: ok, tcp: ok }));
  const base = await serve(app);
  expect((await readSpiderClawObservation(base + "/api", token)).kind).toBe("no-recent-check");
  expect(probeCalls).toBe(0);
  expect((await fetch(base + "/api/hub/health")).status).toBe(200);
  expect(probeCalls).toBe(5);
  expect(await readSpiderClawObservation(base + "/api", token)).toMatchObject({
    kind: "observation", status: "observed",
    signals: { dns: "not-checked", connection: "not-checked", tls: "not-checked", health: "passed" },
  });
  expect(probeCalls).toBe(5);
  hubObservationStore.record(config.hubId, "ok", new Date(Date.now() - 60001).toISOString());
  expect((await readSpiderClawObservation(base + "/api", token)).kind).toBe("no-recent-check");
  expect(probeCalls).toBe(5);
  config.expiresAt = new Date(Date.now() - 1000).toISOString();
  expect((await readSpiderClawObservation(base + "/api", token)).kind).toBe("access-denied");
  config.expiresAt = iso(3600000);
  config.credentialHubId = "foreign";
  expect((await readSpiderClawObservation(base + "/api", token)).kind).toBe("access-denied");
  expect((await readSpiderClawObservation(base + "/api", "b".repeat(43))).kind).toBe("access-denied");
  const emptyHub = await serve(express());
  expect((await readSpiderClawObservation(emptyHub + "/api", token)).kind).toBe("unavailable");
});
