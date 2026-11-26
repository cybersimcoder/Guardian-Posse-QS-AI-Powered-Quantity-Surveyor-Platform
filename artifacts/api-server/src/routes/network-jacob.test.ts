import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { createHash, randomBytes, randomUUID, sign, generateKeyPairSync } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createNetworkNucleusEvidence } from "../services/networkNucleusEvidence.js";
import { createNetworkNucleusRouter } from "./network-nucleus.js";
import { createSpiderClawJacobRouter } from "./spiderclaw-v2.js";
import { SpiderClawV2 } from "../lib/spiderclaw-v2.js";
import { generatePlatformToken } from "../middleware/security.js";
import { JacobFindingsReceiver } from "../../../../desktop/lsoa-agent/src-main/spiderclaw-jacob.js";
import { checkNetworkOffer, localNetworkApi } from "../../../../desktop/lsoa-agent/src-main/spiderclaw-network-summary.js";
import { jacobPreimage } from "../lib/spiderclaw-jacob.js";

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
const owner = "fixture@example.test", scope = "platform:one", hub = "fixture-hub";
async function fixture(run: (f: any) => Promise<void>, tamper = false) {
  const root = await mkdtemp(path.join(tmpdir(), "network-jacob-")); roots.push(root);
  let now = Date.now(), hubId: string | null = hub, native = true;
  const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
  const rows = new Map<string, any[]>();
  const deps = { root: path.join(root, "evidence"), secret: () => "synthetic-local-custody-only",
    collect: async () => ({ schema: "gp.hub-pi1.operations-observation.v1", role: "hub", status: "OBSERVATION_ONLY",
      capturedAt: new Date(now).toISOString(), network: { observation: "OBSERVED", defaultInterface: "en0", ipv4: "192.0.2.33" },
      wiredInterfaces: { observation: "OBSERVED", interfaces: [{ device: "en0", ipv4: "192.0.2.33" }] } }),
    persist: async (o: string, m: any) => { rows.set(o, [...rows.get(o) ?? [], structuredClone(m)]); return m; },
    history: async (o: string) => rows.get(o) ?? [],
  };
  const evidence = createNetworkNucleusEvidence(deps);
  const record = await evidence.capture(scope);
  const options = { directory: path.join(root, "bridge"), root, key: randomBytes(32).toString("hex"), now: () => now };
  let bridge = new SpiderClawV2(options);
  const receiver = new JacobFindingsReceiver();
  const app = express(); app.use(express.json());
  if (tamper) app.use("/api/vgs/spiderclaw-v2/jacob/exchange", (_req, res, next) => {
    const json = res.json.bind(res);
    res.json = data => {
      if (data.payload) {
        data.payload.summary.findings.defaultInterface = "en9";
        data.payloadDigest = createHash("sha256").update(JSON.stringify(data.payload)).digest("hex");
      }
      return json(data);
    }; next();
  });
  app.use("/api", createNetworkNucleusRouter(evidence, () => native, () => true, () => bridge, () => hubId));
  app.use("/api", createSpiderClawJacobRouter(() => bridge, () => hubId));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  const post = (suffix: string, body: object, subject = "one", extra = {}) => fetch(`${base}/platform/network-nucleus${suffix}`, {
    method: "POST", headers: { "Content-Type": "application/json",
      Authorization: `Bearer ${generatePlatformToken(subject, owner, "Fixture", "operator")}`, ...extra }, body: JSON.stringify(body),
  });
  const prepare = async () => {
    const res = await post(`/${record.id}/jacob`, { approved: true, publicKey: receiver.identity().publicKey });
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toContain("no-store");
    return res.json();
  };
  try { await run({ root, base, record, receiver, post, prepare, evidence, deps, rows,
    bridge: () => bridge, restart: () => { bridge = new SpiderClawV2(options); },
    advance: (ms: number) => { now += ms; }, setHub: (id: string | null) => { hubId = id; },
    setNative: (v: boolean) => { native = v; } }); }
  finally { clock.mockRestore(); await new Promise<void>(resolve => server.close(() => resolve())); }
}
async function receive(f: any, h: any, r = f.receiver) {
  return r.receive(f.base, h.handoffCode, path.join(f.root, "received"), true, h.payload.workspaceScope);
}
describe("network summary through the existing local SpiderClaw recipient exchange", () => {
  it("restores owner evidence, projects bounded facts, acknowledges and survives Hub restart but not recipient restart", () => fixture(async f => {
    const h = await f.prepare();
    expect(JSON.stringify(h)).not.toContain("192.0.2.33");
    expect(h.payload.summary.findings).toEqual({ defaultRoute: "observed", defaultInterface: "en0", wiredInterfacesObserved: 1 });
    expect(h.payload.summary.verification).toContain("source-unsigned");
    const result = await receive(f, h);
    expect(result.network).toEqual(h.payload);
    expect((await f.receiver.networkStatus()).status).toBe("connected");
    const files = await readdir(path.join(f.root, "received"));
    expect(JSON.parse(await readFile(path.join(f.root, "received", files[0]), "utf8")).payload).toEqual(h.payload);
    expect((await f.evidence.get(scope, f.record.id)).report.network.ipv4).toBe("192.0.2.33");
    f.restart();
    expect((await f.receiver.networkStatus()).status).toBe("connected");
    await expect(receive(f, h)).rejects.toThrow(/closed|replay/);
    expect(await new JacobFindingsReceiver().networkStatus()).toEqual({ status: "disconnected" });
  }));
  it("requires consent, current owner scope, native host, no cookies and configured local Hub", () => fixture(async f => {
    const input = { approved: true, publicKey: f.receiver.identity().publicKey };
    expect((await f.post(`/${f.record.id}/jacob`, { ...input, approved: false })).status).toBe(400);
    expect((await f.post(`/${f.record.id}/jacob`, { ...input, raw: "forbidden" })).status).toBe(400);
    expect((await f.post(`/${f.record.id}/jacob`, input, "other")).status).toBe(404);
    expect((await f.post(`/${f.record.id}/jacob`, input, "one", { Cookie: "not-allowed" })).status).toBe(401);
    f.setNative(false);
    expect((await f.post(`/${f.record.id}/jacob`, input)).status).toBe(409);
    f.setNative(true); f.setHub(null);
    expect((await f.post(`/${f.record.id}/jacob`, input)).status).toBe(503);
    expect((await fetch(`${f.base}/platform/network-nucleus/${f.record.id}/jacob`, { method: "POST" })).status).toBe(401);
  }));
  it("rejects wrong recipients, wrong scope, stale reports and disconnected Hubs", () => fixture(async f => {
    const h = await f.prepare();
    await expect(receive(f, h, new JacobFindingsReceiver())).rejects.toThrow(/proof/);
    await expect(f.receiver.receive(f.base, h.handoffCode, path.join(f.root, "received"), true, "f".repeat(64))).rejects.toThrow(/workspace/);
    await expect(f.receiver.receive(f.base, h.handoffCode, f.root, false, h.payload.workspaceScope)).rejects.toThrow(/approval/i);
    f.setHub("other-hub"); await expect(receive(f, h)).rejects.toThrow(/proof/);
    f.setHub(hub); f.advance(120_001);
    await expect(receive(f, h)).rejects.toThrow(/expired/);
    expect((await f.post(`/${f.record.id}/jacob`, { approved: true, publicKey: f.receiver.identity().publicKey })).status).toBe(409);
  }));
  it("rejects recomputed tampered offers even with a matching recipient", () => fixture(async f => {
    await expect(receive(f, await f.prepare())).rejects.toThrow(/approval/i);
    expect(await f.receiver.networkStatus()).toEqual({ status: "disconnected" });
  }, true));
  it("withdraws consent durably, isolates workspace revocation, and clears current state", () => fixture(async f => {
    const h = await f.prepare(); await receive(f, h);
    const url = `/jacob/${h.payload.handoffId}/revoke`;
    expect((await f.post(url, { approved: true }, "other")).status).toBe(404);
    expect((await f.post(url, { approved: true })).status).toBe(200);
    f.restart();
    await expect(f.receiver.networkStatus()).rejects.toThrow(/consent/);
    expect(await f.receiver.networkStatus()).toEqual({ status: "disconnected" });
    const identity = f.receiver.identity().fingerprint;
    f.receiver.disconnect();
    expect(f.receiver.identity().fingerprint).not.toBe(identity);
    await expect(receive(f, h)).rejects.toThrow();
  }));
  it("fails closed on modified retained bytes and missing source records without collecting", () => fixture(async f => {
    const file = path.join(f.deps.root, createHash("sha256").update(scope).digest("hex"), `${f.record.id}.nc2.enc`);
    await writeFile(file, "modified");
    expect((await f.post(`/${f.record.id}/jacob`, { approved: true, publicKey: f.receiver.identity().publicKey })).status).toBe(409);
    expect((await f.post(`/${randomUUID()}/jacob`, { approved: true, publicKey: f.receiver.identity().publicKey })).status).toBe(404);
  }));
  it("accepts unknown findings only as explicit gaps and rejects raw fields and remote destinations", () => fixture(async f => {
    const h = await f.prepare();
    const p = structuredClone(h.payload);
    p.summary.findings = { defaultRoute: "unavailable", defaultInterface: null, wiredInterfacesObserved: null };
    const offer = () => ({ status: "offered-not-acknowledged", payload: p,
      payloadDigest: createHash("sha256").update(JSON.stringify(p)).digest("hex") });
    let o = offer();
    expect(checkNetworkOffer(o, p.handoffId, o.payloadDigest, p.recipientFingerprint, p.workspaceScope, Date.now())).toEqual(p);
    p.summary.findings.rawTraffic = "forbidden"; o = offer();
    expect(() => checkNetworkOffer(o, p.handoffId, o.payloadDigest, p.recipientFingerprint, p.workspaceScope, Date.now())).toThrow();
    for (const url of ["https://example.com/api", "http://192.0.2.1/api", "http://localhost/api", "http://127.0.0.1/api?x=1"])
      expect(() => localNetworkApi(url)).toThrow();
  }));
  it("rejects replayed signed requests and rechecks expiry for an acknowledged report", () => fixture(async f => {
    const keys = generateKeyPairSync("ed25519");
    const response = await f.post(`/${f.record.id}/jacob`, { approved: true,
      publicKey: keys.publicKey.export({ format: "pem", type: "spki" }).toString() });
    const h = await response.json();
    const input = { handoffId: h.payload.handoffId, nonce: randomUUID(), timestamp: Date.now(), operation: "receive" as const,
      payloadDigest: h.handoffCode.split(".")[1] };
    const request = { ...input, signature: sign(null, Buffer.from(jacobPreimage(input)), keys.privateKey).toString("base64") };
    expect(f.bridge().exchangeJacob(request, hub).status).toBe("offered-not-acknowledged");
    expect(() => f.bridge().exchangeJacob(request, hub)).toThrow(/proof/);
    const next = await f.prepare(); await receive(f, next);
    f.advance(120_001);
    expect(await f.receiver.networkStatus()).toEqual({ status: "expired" });
  }));
  it("cannot restore native state when disconnect happens while an offer is in flight", () => fixture(async f => {
    const h = await f.prepare(), originalFetch = globalThis.fetch;
    const transport = vi.spyOn(globalThis, "fetch").mockImplementation(async (...args) => {
      const res = await originalFetch(...args);
      if (String(args[0]).endsWith("/jacob/exchange") && JSON.parse(String(args[1]?.body)).operation === "receive")
        f.receiver.disconnect();
      return res;
    });
    try {
      await expect(receive(f, h)).rejects.toThrow(/Connection changed/);
      expect(await f.receiver.networkStatus()).toEqual({ status: "disconnected" });
    } finally { transport.mockRestore(); }
  }));
  it("does not show a current report after a lost acknowledgement response or silently retry it", () => fixture(async f => {
    const h = await f.prepare(), originalFetch = globalThis.fetch;
    const transport = vi.spyOn(globalThis, "fetch").mockImplementation(async (...args) => {
      const res = await originalFetch(...args);
      if (String(args[0]).endsWith("/jacob/exchange") && JSON.parse(String(args[1]?.body)).operation === "acknowledge")
        throw new Error("synthetic lost acknowledgement reply");
      return res;
    });
    try { await expect(receive(f, h)).rejects.toThrow(/lost acknowledgement/); }
    finally { transport.mockRestore(); }
    expect(await f.receiver.networkStatus()).toEqual({ status: "disconnected" });
    await expect(receive(f, h)).rejects.toThrow(/closed/);
    expect(await readdir(path.join(f.root, "received"))).toHaveLength(1);
  }));
});
