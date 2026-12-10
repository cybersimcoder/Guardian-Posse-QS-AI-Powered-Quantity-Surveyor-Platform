import express from "express";
import { createServer, request, type Server } from "node:http";
import { createHash } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRemoteObserverRouter, REMOTE_OBSERVER_PATH, remoteObserverOwner, remoteObserverTls } from "./spiderclaw-remote-observer.js";
import { createHubObservationStore } from "../services/spiderclawHubObservation.js";
import { authorizeRemoteObserver, redeemRemoteObserverChallenge } from "../services/spiderclawRemoteObserver.js";

const auth = vi.hoisted(() => ({
  platform: vi.fn(), exchange: vi.fn(), cloud: vi.fn(),
}));
const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("../middleware/security.js", () => ({ verifyPlatformToken: auth.platform, verifyToken: auth.exchange }));
vi.mock("../lib/cloudSession.js", () => ({ getCloudSession: auth.cloud }));

const hash = (v: string) => createHash("sha256").update(v).digest("hex");
type Row = {
  challenge: string; proof: string; owner: string; hubId: string; api: string; expires: number;
  consumed?: string; credential?: string; readerExpires?: number; revoked?: string;
};
describe("synthetic remote observer tenant isolation (no live VPN)", () => {
  let server: Server, origin: string;
  const scope = { owner: "clerk:user_fixture", hubId: "fixture-hub", api: "" };
  const store = createHubObservationStore();
  let enabled = true, tls = true, signedIn = scope.owner;
  const rows = new Map<string, Row>();
  beforeAll(async () => {
    const app = express();
    const config = () => enabled ? { ...scope } : null;
    app.use(createRemoteObserverRouter(false, config, () => signedIn, () => tls, () => true, store));
    app.use(express.json({ limit: "4kb" }));
    app.use(createRemoteObserverRouter(true, config, () => signedIn, () => tls, () => true, store));
    server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw Error("listener missing");
    origin = `http://127.0.0.1:${address.port}`;
    // TLS is injected only in this synthetic HTTP fixture. Production uses the
    // socket's actual encrypted flag, not forwarded headers.
    scope.api = `https://127.0.0.1:${address.port}/api`;
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  });
  beforeEach(() => {
    enabled = true; tls = true; signedIn = scope.owner; rows.clear(); query.mockReset();
    query.mockImplementation(async (sql: string, p: string[] = []) => {
      if (sql.startsWith("CREATE")) return { rows: [] };
      if (sql.startsWith("INSERT")) {
        rows.set(p[0], { challenge: p[0], proof: p[1], owner: p[2], hubId: p[3], api: p[4], expires: Date.parse(p[5]) });
        return { rows: [] };
      }
      if (sql.includes("SET consumed_at")) {
        expect(sql).toContain("challenge_hash=$1 AND proof_hash=$2 AND owner_subject=$3 AND hub_id=$4 AND api=$5");
        expect(sql).toContain("consumed_at IS NULL AND revoked_at IS NULL AND challenge_expires_at>$6");
        const row = rows.get(p[0]);
        if (!row || row.proof !== p[1] || row.owner !== p[2] || row.hubId !== p[3] || row.api !== p[4] ||
            row.consumed || row.revoked || row.expires <= Date.parse(p[5])) return { rows: [] };
        row.consumed = p[5]; row.credential = p[6]; row.readerExpires = Date.parse(p[7]);
        return { rows: [{ challenge_hash: row.challenge }] };
      }
      if (sql.includes("WHERE owner_subject=$1")) {
        expect(sql).toContain("hub_id=$2 AND api=$3 AND revoked_at IS NULL");
        for (const row of rows.values()) if (row.owner === p[0] && row.hubId === p[1] && row.api === p[2]) row.revoked = p[3];
        return { rows: [] };
      }
      expect(sql).toContain("credential_hash=$1 AND owner_subject=$2 AND hub_id=$3 AND api=$4");
      expect(sql).toContain("consumed_at IS NOT NULL AND revoked_at IS NULL AND reader_expires_at>$5");
      const row = [...rows.values()].find(row => row.credential === p[0] && row.owner === p[1] &&
        row.hubId === p[2] && row.api === p[3] && row.consumed && !row.revoked && row.readerExpires! > Date.parse(p[4]));
      if (!row) return { rows: [] };
      if (sql.startsWith("UPDATE")) row.revoked = p[4];
      return { rows: [{ challenge_hash: row.challenge }] };
    });
  });
  const controlHeaders = () => ({
    Origin: new URL(scope.api).origin, "X-SpiderClaw-Pairing": "remote-reader-v1", "Content-Type": "application/json",
  });
  const wrongHost = (action: string, body?: unknown) => new Promise<number>((resolve, reject) => {
    const data = body ? JSON.stringify(body) : "";
    const req = request(`${origin}${REMOTE_OBSERVER_PATH}/${action}`, {
      method: body ? "POST" : "GET",
      headers: { ...controlHeaders(), Host: "hostile.invalid", "Content-Length": Buffer.byteLength(data) },
    }, res => { res.resume(); resolve(res.statusCode ?? 0); });
    req.on("error", reject); req.end(data);
  });
  const control = (action: string, body?: unknown, extra: Record<string, string> = {}) => fetch(
    `${origin}${REMOTE_OBSERVER_PATH}/${action}`, {
      method: action === "owner-readers" ? "DELETE" : "POST", headers: { ...controlHeaders(), ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const challenge = async (proof = "P".repeat(43)) => {
    const response = await control("challenge", { proofSha256: hash(proof), consent: "remote-sanitized-observation-only-v1" });
    expect(response.status).toBe(201);
    return { ...await response.json(), proof } as { challenge: string; proof: string; expiresAt: string };
  };
  const pair = async () => {
    const { challenge: c, proof } = await challenge();
    const response = await control("redeem", { challenge: c, proof });
    expect(response.status).toBe(201);
    return await response.json() as { credential: string };
  };
  const read = (token: string, extra: Record<string, string> = {}, suffix = "") => fetch(
    `${origin}${REMOTE_OBSERVER_PATH}/reader${suffix}`, { headers: { Authorization: `Bearer ${token}`, ...extra } });

  it("requires explicit installation activation, owner, TLS, exact Host and Origin before writing", async () => {
    const body = { proofSha256: hash("P".repeat(43)), consent: "remote-sanitized-observation-only-v1" };
    enabled = false; expect((await control("challenge", body)).status).toBe(503); enabled = true;
    tls = false; expect((await control("challenge", body, { "X-Forwarded-Proto": "https" })).status).toBe(403); tls = true;
    signedIn = "clerk:user_other"; expect((await control("challenge", body)).status).toBe(403); signedIn = scope.owner;
    expect((await control("challenge", body, { Origin: "https://hostile.invalid" })).status).toBe(403);
    expect(await wrongHost("challenge", body)).toBe(403);
    expect(query).not.toHaveBeenCalled();
    expect(remoteObserverTls({ socket: {}, headers: { "x-forwarded-proto": "https" } } as never)).toBe(false);
  });

  it("rejects owner selectors, wrong consent and protocol-free submissions", async () => {
    for (const body of [
      { proofSha256: hash("P"), consent: "remote-sanitized-observation-only-v1", owner: scope.owner },
      { proofSha256: "bad", consent: "remote-sanitized-observation-only-v1" },
      { proofSha256: hash("P"), consent: "commands" },
    ]) expect((await control("challenge", body)).status).toBe(400);
    expect((await control("challenge", {}, { "X-SpiderClaw-Pairing": "" })).status).toBe(403);
    expect(query).not.toHaveBeenCalled();
  });

  it("retains hashes only and admits just one concurrent redemption; proof and tenant swaps fail", async () => {
    const c = await challenge();
    expect(Date.parse(c.expiresAt) - Date.now()).toBeLessThanOrEqual(120_000);
    expect(JSON.stringify([...rows.values()])).not.toContain(c.challenge);
    expect(JSON.stringify([...rows.values()])).not.toContain(c.proof);
    expect(await redeemRemoteObserverChallenge({ ...scope, owner: "clerk:user_other" }, c.challenge, c.proof)).toBeNull();
    expect(await redeemRemoteObserverChallenge({ ...scope, hubId: "other-hub" }, c.challenge, c.proof)).toBeNull();
    expect(await redeemRemoteObserverChallenge({ ...scope, api: "https://elsewhere.invalid/api" }, c.challenge, c.proof)).toBeNull();
    expect(await redeemRemoteObserverChallenge(scope, c.challenge, "Q".repeat(43))).toBeNull();
    const results = await Promise.all([
      redeemRemoteObserverChallenge(scope, c.challenge, c.proof),
      redeemRemoteObserverChallenge(scope, c.challenge, c.proof),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const credential = results.find(Boolean)!.credential;
    expect(credential).not.toBe(c.proof);
    expect(JSON.stringify([...rows.values()])).not.toContain(credential);
    expect(await authorizeRemoteObserver({ ...scope, owner: "clerk:user_other" }, credential)).toBe(false);
    expect(await authorizeRemoteObserver({ ...scope, api: "https://elsewhere.invalid/api" }, credential)).toBe(false);
    expect(await authorizeRemoteObserver({ ...scope, hubId: "replacement" }, credential)).toBe(false);
  });

  it("exports only a fresh unsigned snapshot from the existing Hub store without collecting or initializing", async () => {
    const { credential } = await pair();
    store.record(scope.hubId, "ok", new Date().toISOString());
    query.mockClear();
    const response = await read(credential);
    expect(response.status).toBe(200);
    const snapshot = await response.json();
    expect(snapshot).toMatchObject({
      api: scope.api, hubId: scope.hubId, signedReceipt: false, deviceScope: "approved-remote-hub-only",
      observation: { status: "observed", signals: { health: "passed" } },
    });
    expect(Object.keys(snapshot.observation).sort()).toEqual(["checkedAt", "signals", "status"]);
    expect(query.mock.calls.every(([sql]) => String(sql).startsWith("SELECT"))).toBe(true);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    store.record(scope.hubId, "ok", new Date(Date.now() - 61000).toISOString());
    expect((await (await read(credential)).json()).observation).toBeNull();
  });

  it("rejects browser cookies, cross-origin requests, query selectors and session credentials as reader authority", async () => {
    const { credential } = await pair();
    for (const extra of [{ Cookie: "session=fixture" }, { Origin: new URL(scope.api).origin }]) {
      expect((await read(credential, extra)).status).toBe(403);
    }
    expect(await wrongHost("reader")).toBe(403);
    expect((await read(credential, {}, "?owner=other")).status).toBe(403);
    expect((await read("Q".repeat(43))).status).toBe(401);
    expect((await read("session.fixture.token")).status).toBe(401);
  });

  it("rejects expiry, revokes without deleting history, and cancels pending challenges through owner recovery", async () => {
    const expired = await challenge();
    rows.get(hash(expired.challenge))!.expires = Date.now() - 1;
    expect((await control("redeem", { challenge: expired.challenge, proof: expired.proof })).status).toBe(403);
    const { credential } = await pair();
    expect(await authorizeRemoteObserver(scope, credential, false, Date.now() + 3_601_000)).toBe(false);
    expect((await fetch(`${origin}${REMOTE_OBSERVER_PATH}/reader`, {
      method: "DELETE", headers: { Authorization: `Bearer ${credential}` },
    })).status).toBe(204);
    expect((await read(credential)).status).toBe(401);
    const pending = await challenge();
    const active = await pair();
    signedIn = "clerk:user_other";
    expect((await control("owner-readers")).status).toBe(403);
    signedIn = scope.owner;
    expect((await control("owner-readers")).status).toBe(204);
    expect((await read(active.credential)).status).toBe(401);
    expect((await control("redeem", { challenge: pending.challenge, proof: pending.proof })).status).toBe(403);
    expect(rows.size).toBe(4);
  });

  it("fails closed during persistence failures", async () => {
    query.mockRejectedValue(Error("unavailable"));
    expect((await read("A".repeat(43))).status).toBe(503);
    expect((await control("challenge", { proofSha256: hash("P"), consent: "remote-sanitized-observation-only-v1" })).status).toBe(503);
  });
});

describe("remote owner identity uses only existing verified stable sessions", () => {
  beforeEach(() => {
    auth.platform.mockReset().mockReturnValue(null);
    auth.exchange.mockReset().mockReturnValue(null);
    auth.cloud.mockReset().mockReturnValue({ userId: null });
  });
  const req = { get: (name: string) => name === "Authorization" ? "Bearer fixture" : undefined } as never;
  it("does not infer ownership from emails or local installation operator sessions", () => {
    auth.exchange.mockReturnValue({ email: "owner@example.invalid", isAdmin: true });
    expect(remoteObserverOwner(req)).toBeNull();
    auth.platform.mockReturnValue({ userId: "fixture", localOperator: true });
    expect(remoteObserverOwner(req)).toBeNull();
    auth.platform.mockReturnValue({ userId: "fixture", macOwner: true });
    expect(remoteObserverOwner(req)).toBeNull();
  });
  it("namespaces accounts and denies conflicting cookie and bearer principals", () => {
    auth.platform.mockReturnValue({ userId: "fixture" });
    expect(remoteObserverOwner(req)).toBe("platform:fixture");
    auth.cloud.mockReturnValue({ userId: "fixture" });
    expect(remoteObserverOwner(req)).toBeNull();
    auth.platform.mockReturnValue(null);
    auth.exchange.mockReturnValue({ verifiedClerkUserId: "user_fixture" });
    auth.cloud.mockReturnValue({ userId: "user_fixture" });
    expect(remoteObserverOwner(req)).toBe("clerk:user_fixture");
    auth.cloud.mockReturnValue({ userId: "user_other" });
    expect(remoteObserverOwner(req)).toBeNull();
  });
});

describe("explicit existing same-host TLS gateway admission", () => {
  afterEach(() => vi.unstubAllEnvs());
  const req = (address: string, headers: Record<string, string>) => ({
    socket: { remoteAddress: address }, headers: { host: "hub.invalid", ...headers },
  }) as never;
  it("does not infer trust from generic proxy headers or a remote plaintext socket", () => {
    vi.stubEnv("SPIDERCLAW_REMOTE_OBSERVER_INGRESS", "");
    expect(remoteObserverTls(req("127.0.0.1", { "x-forwarded-proto": "https" }))).toBe(false);
    vi.stubEnv("SPIDERCLAW_REMOTE_OBSERVER_INGRESS", "loopback-tls-proxy-v1");
    expect(remoteObserverTls(req("10.10.10.2", { "x-forwarded-proto": "https" }))).toBe(false);
    for (const headers of [
      {}, { "x-forwarded-proto": "http" }, { "x-forwarded-proto": "https, http" },
      { "x-forwarded-proto": "https", "x-forwarded-host": "other.invalid" },
      { "x-forwarded-proto": "https", forwarded: "proto=https" },
    ]) expect(remoteObserverTls(req("127.0.0.1", headers))).toBe(false);
    expect(remoteObserverTls(req("127.0.0.1", { "x-forwarded-proto": "https" }))).toBe(true);
    expect(remoteObserverTls(req("::1", { "x-forwarded-proto": "https", "x-forwarded-host": "hub.invalid" }))).toBe(true);
    expect(remoteObserverTls({ socket: { encrypted: true }, headers: {} } as never)).toBe(true);
  });
});
