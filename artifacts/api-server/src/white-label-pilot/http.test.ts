import { generateKeyPairSync, sign } from "node:crypto";
import { request as httpRequest, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { authoritySchema, evidenceBytes, evidenceHead, genesis, sha256, type Authority, type Projection } from "./authority";
import { createPilotApp } from "./http";

const owner = { subject: "user_owner", email: "owner@example.test" };
const replacement = { subject: "user_new", email: "new@example.test" };
const support = { subject: "user_support", email: "support@example.test" };
const host = "pilot.example.test";
const deploymentId = "10000000-0000-4000-8000-000000000001";
const hubKey = generateKeyPairSync("ed25519");
const wrongKey = generateKeyPairSync("ed25519");
const initialTime = Date.parse("2026-11-21T12:00:00Z");
let clock: number, authority: Authority, records: Projection[], audit: string[], server: Server, base: string;
const unsigned = { id: "record-1", workspace: "test-workspace", hubId: "hub-1", keyId: "key-1",
  kind: "governance-observation", outcome: "reported", observedAt: "2026-11-21T06:59:00-05:00" } as const;
const bytes = evidenceBytes(deploymentId, unsigned);
const signed = (key = hubKey.privateKey) => ({ ...unsigned, signature: sign(null, Buffer.from(bytes), key).toString("base64url") });
const path = (part: string) => `/api/white-label-pilot/${part}`;

beforeEach(async () => {
  clock = initialTime; records = []; audit = [];
  authority = authoritySchema.parse({
    host, deploymentId, workspace: unsigned.workspace, owner, suspended: false,
    hub: { id: unsigned.hubId, keyId: unsigned.keyId, publicKey: hubKey.publicKey.export({ type: "spki", format: "pem" }),
      expiresAt: "2026-11-21T13:00:00Z", approvedDigests: [sha256(bytes)] },
    support: null, checkpoint: { count: 0, head: genesis },
  });
  const current = (a: Authority) => {
    if (records.length < a.checkpoint.count || evidenceHead(records, a.checkpoint.count) !== a.checkpoint.head) throw new Error("rollback");
    return records;
  };
  const app = createPilotApp({
    host, now: () => clock, readAuthority: () => structuredClone(authority), authenticate: (_req, _res, next) => next(),
    resolveIdentity: async req => ({ owner, replacement, support,
      other: { subject: "user_other", email: owner.email } })[(req.get("authorization") ?? "") as "owner"] ?? null,
    store: {
      snapshot: async a => ({ name: "Fixture Workspace", records: current(a) }),
      append: async (a, row, authorized) => {
        if (!authorized()) throw new Error("authority changed");
        if (current(a).some(item => item.id === row.id)) return false;
        records.push(row); return true;
      },
      auditSupport: async (_a, ticket) => { audit.push(ticket); },
    },
  });
  server = await new Promise<Server>(resolve => { const listener = app.listen(0, "127.0.0.1", () => resolve(listener)); });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("listener");
  base = `http://127.0.0.1:${address.port}`;
});
afterEach(async () => { await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve())); });

function request(part: string, actor?: string, payload?: unknown, extra: Record<string, string> = {}) {
  return new Promise<{ status: number; headers: Headers; json(): Promise<any> }>((resolve, reject) => {
    const req = httpRequest(base + (part.startsWith("/") ? part : path(part)), {
      method: payload === undefined ? "GET" : "POST",
      headers: { host, ...(actor ? { authorization: actor } : {}),
        ...(payload === undefined ? {} : { "content-type": "application/json" }), ...extra },
    }, res => {
      const chunks: Buffer[] = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("error", reject);
      res.on("end", () => {
        const headers = new Headers();
        for (const [key, value] of Object.entries(res.headers)) {
          if (value) headers.set(key, Array.isArray(value) ? value.join(", ") : value);
        }
        resolve({ status: res.statusCode!, headers, json: async () => JSON.parse(Buffer.concat(chunks).toString()) });
      });
    });
    req.on("error", reject);
    req.end(payload === undefined ? undefined : JSON.stringify(payload));
  });
}
function checkpoint() { authority.checkpoint = { count: records.length, head: evidenceHead(records, records.length) }; }

describe("dedicated staging pilot HTTP boundary (synthetic identities and keys)", () => {
  it("refuses private key material in the public enrollment field", () => {
    const publicKey = hubKey.privateKey.export({ type: "pkcs8", format: "pem" });
    expect(authoritySchema.safeParse({ ...authority, hub: { ...authority.hub, publicKey } }).success).toBe(false);
  });
  it("requires the exact host and owner; does not mount shared or command routes", async () => {
    expect((await request("workspace", "owner", undefined, { host: "wrong.example.test", "x-forwarded-host": host })).status).toBe(421);
    expect((await request("workspace", "owner", undefined, { origin: "https://wrong.example.test" })).status).toBe(421);
    for (const actor of [undefined, "other", "support"]) expect((await request("workspace", actor)).status).toBe(403);
    for (const route of ["/api/white-label-customers/me", "/api/white-label-workspaces/test-workspace/telemetry", "/api/pi/commands"]) {
      expect((await request(route, "owner")).status).toBe(404);
    }
    const response = await request("workspace", "owner");
    expect(response.headers.get("cache-control")).toMatch(/no-store/);
    expect(await response.json()).toMatchObject({ workspace: { slug: unsigned.workspace }, stage: "staging", evidence: [] });
  });
  it("accepts only the preapproved signed projection, and publishes it only after checkpointing", async () => {
    expect((await request("evidence", undefined, signed(wrongKey.privateKey))).status).toBe(403);
    expect((await request("evidence", undefined, { ...signed(), workspace: "other" })).status).toBe(403);
    expect((await request("evidence", undefined, { ...signed(), hubId: "wrong-hub" })).status).toBe(403);
    expect((await request("evidence", undefined, { ...signed(), outcome: "incomplete" })).status).toBe(403);
    expect((await request("evidence", undefined, { ...signed(), rawLog: "not eligible" })).status).toBe(400);
    expect((await request("evidence", undefined, signed())).status).toBe(201);
    expect((await request("evidence", undefined, signed())).status).toBe(409);
    expect((await (await request("workspace", "owner")).json()).evidence).toEqual([]);
    checkpoint();
    const reply = await (await request("workspace", "owner")).json();
    expect(reply.evidence).toEqual([{ id: unsigned.id, kind: unsigned.kind, outcome: unsigned.outcome,
      observedAt: unsigned.observedAt, hubId: unsigned.hubId, digest: sha256(bytes),
      verification: "hub-signature-at-ingest", receivedAt: new Date(clock).toISOString() }]);
  });
  it("denies stale or revoked Hub credentials and preserves owner revocation across restored snapshots", async () => {
    clock += 300_000;
    expect((await request("evidence", undefined, signed())).status).toBe(403);
    clock = initialTime;
    expect((await request("evidence", undefined, signed())).status).toBe(201);
    checkpoint();
    const backup = structuredClone(records);
    authority.suspended = true;
    expect((await request("workspace", "owner")).status).toBe(403);
    expect((await request("evidence", undefined, signed())).status).toBe(403);
    authority.owner = replacement; authority.suspended = false;
    authority.hub!.keyId = "key-2";
    records = backup;
    expect((await request("workspace", "owner")).status).toBe(403);
    expect((await request("workspace", "replacement")).status).toBe(200);
    expect((await request("evidence", undefined, signed())).status).toBe(403);
    records = [];
    expect((await request("workspace", "replacement")).status).toBe(503);
  });
  it("audits only active support access and never grants support evidence access", async () => {
    expect((await request("support", "support")).status).toBe(403);
    authority.support = { identity: support, ticket: "fixture-ticket", startsAt: new Date(clock).toISOString(),
      expiresAt: new Date(clock + 60_000).toISOString() };
    expect(await (await request("support", "support")).json()).toEqual({
      ticket: "fixture-ticket", databaseBinding: "available", expiresAt: authority.support.expiresAt,
    });
    expect((await request("workspace", "support")).status).toBe(403);
    clock += 60_000;
    expect((await request("support", "support")).status).toBe(403);
    expect(audit).toEqual(["fixture-ticket"]);
  });
});
