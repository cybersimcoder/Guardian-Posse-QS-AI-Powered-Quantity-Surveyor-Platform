import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { isLocalPiInventoryPath, projectPiInventory, type PiInventoryRow } from "./spiderclaw-pi-inventory.js";
import { SpiderClawV2 } from "./spiderclaw-v2.js";
import { createSpiderClawJacobRouter, createSpiderClawPiInventoryRouter } from "../routes/spiderclaw-v2.js";
import { generatePlatformToken } from "../middleware/security.js";
import { JacobFindingsReceiver } from "../../../../desktop/lsoa-agent/src-main/spiderclaw-jacob.js";

const hub = "fixture-mac-hub";
const owner = "fixture-owner@example.test";
const scope = "platform:fixture-operator";
const fixture = (now: number): PiInventoryRow[] => [
  { node_id: "pi1-sovereign", key_id: "pi1-key", role: "sovereign", receipt_hash: "1".repeat(64),
    issued_at: new Date(now - 5_000), received_at: new Date(now - 4_000), verified_at: new Date(now - 4_000) },
  { node_id: "pi2-pentesting", key_id: "pi2-key", role: "pentest", receipt_hash: "2".repeat(64),
    issued_at: new Date(now - 180_000), received_at: new Date(now - 2_000), verified_at: new Date(now - 2_000) },
];
const roots: string[] = [];
beforeEach(() => vi.stubEnv("PI_TELEMETRY_SCOPE_MODE", "fixture-owner-scoped"));
afterEach(() => { vi.unstubAllEnvs(); for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

async function withFixture(run: (ctx: { base: string; root: string; service: SpiderClawV2; advance: (ms: number) => void;
  setHub: (value: string | null) => void; read: ReturnType<typeof vi.fn> }) => Promise<void>,
  tamper = false) {
  const root = mkdtempSync(path.join(os.tmpdir(), "spiderclaw-pi-fixture-"));
  roots.push(root);
  let now = Date.now();
  let hubId: string | null = hub;
  const service = new SpiderClawV2({ root, directory: path.join(root, "state"), now: () => now, key: randomBytes(32).toString("hex") });
  const read = vi.fn(async (_scope: string, hub: string) => projectPiInventory(fixture(now), hub, now, 150_000));
  const app = express();
  app.use(express.json());
  if (tamper) app.use("/api/vgs/spiderclaw-v2/jacob/exchange", (_req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (body.payload) {
        body.payload.workspaceScope = "f".repeat(64);
        // A different workspace plus its own valid checksum still isn't approved.
        body.payloadDigest = createHash("sha256").update(JSON.stringify(body.payload)).digest("hex");
      }
      return json(body);
    };
    next();
  });
  app.use("/api", createSpiderClawJacobRouter(() => service, () => hubId));
  app.use(`/api${route}`, createSpiderClawPiInventoryRouter(() => service, { hubId: () => hubId, read }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(r => server.once("listening", r));
  try {
    await run({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}/api`, root, service, advance: ms => { now += ms; },
      setHub: value => { hubId = value; }, read });
  } finally { await new Promise<void>(r => server.close(() => r())); }
}

const route = "/vgs/spiderclaw-v2/pi-inventory";
const headers = (subject = "fixture-operator") => ({
  "Content-Type": "application/json", Authorization: `Bearer ${generatePlatformToken(subject, owner, "Fixture", "operator")}`,
});
const post = (base: string, suffix: string, body: object, extra = {}) =>
  fetch(`${base}${route}${suffix}`, { method: "POST", headers: { ...headers(), ...extra }, body: JSON.stringify(body) });
async function prepare(base: string, receiver: JacobFindingsReceiver) {
  const preview = await post(base, "/preview", { approved: true });
  expect(preview.status).toBe(201);
  expect(preview.headers.get("Cache-Control")).toMatch(/no-store/);
  const view = await preview.json();
  const input = { approved: true, publicKey: receiver.identity().publicKey };
  expect((await post(base, `/${view.id}/recipient`, input, headers("other-workspace"))).status).toBe(404);
  const response = await post(base, `/${view.id}/recipient`, input);
  expect(response.status).toBe(201);
  expect((await post(base, `/${view.id}/recipient`, input)).status).toBe(409);
  return { view, offer: await response.json() };
}

describe("passive SpiderClaw Pi inventory", () => {
  it("mounts the narrowly scoped platform router before the legacy catch-all", () => {
    const source = readFileSync(new URL("../routes/index.ts", import.meta.url), "utf8");
    const mount = source.indexOf('router.use("/vgs/spiderclaw-v2/pi-inventory", spiderclawPiInventoryRouter)');
    expect(mount).toBeGreaterThan(-1);
    expect(mount).toBeLessThan(source.indexOf("router.use(protectedRouter)"));
    const app = readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    expect(app.match(/isLocalPiInventoryPath\(req.method, req.originalUrl\)/g)).toHaveLength(2);
    for (const prefix of ["/api", "/api-server/api"]) {
      expect(isLocalPiInventoryPath("POST", `${prefix}${route}/preview`)).toBe(true);
      expect(isLocalPiInventoryPath("GET", `${prefix}${route}/preview`)).toBe(false);
      expect(isLocalPiInventoryPath("GET", `${prefix}${route}/00000000-0000-4000-8000-000000000001/status`)).toBe(true);
      expect(isLocalPiInventoryPath("POST", `${prefix}/vgs/spiderclaw-v2/jobs`)).toBe(false);
    }
  });
  it("does not read without explicit consent, authentication or a local Hub", () => withFixture(async ({ base, read, setHub }) => {
    expect((await fetch(`${base}${route}/preview`, { method: "POST" })).status).toBe(401);
    expect((await post(base, "/preview", { approved: false })).status).toBe(400);
    expect((await post(base, "/preview", { approved: true, ownerId: scope })).status).toBe(400);
    setHub(null);
    expect((await post(base, "/preview", { approved: true })).status).toBe(503);
    expect(read).not.toHaveBeenCalled();
  }));

  it("acknowledges exact inventory in native Jacob: Pi 1 fresh, Pi 2 signed but stale", () => withFixture(async ({ base, root, read }) => {
    const receiver = new JacobFindingsReceiver();
    const { view, offer } = await prepare(base, receiver);
    expect(read).toHaveBeenCalledExactlyOnceWith(scope, hub);
    expect(offer.status).toBe("prepared-locally-not-delivered");
    const inbox = path.join(root, "inbox");
    await expect(new JacobFindingsReceiver().receive(base, offer.handoffCode, inbox, true)).rejects.toThrow(/recipient/);
    await expect(receiver.receive(base, view.id, inbox, true)).rejects.toThrow(/approval code/);
    const result = await receiver.receive(base, offer.handoffCode, inbox, true);
    expect(result).toMatchObject({ status: "recipient-acknowledged", authority: "advisory-only", workspaceScope: view.workspaceScope, inventory: view.inventory });
    const [pi1, pi2] = view.inventory.observations;
    expect(pi1).toMatchObject({ nodeId: "pi1-sovereign", identity: "verified-enrolled", observation: { keyId: "pi1-key" } });
    expect(Date.parse(pi1.observation.freshUntil)).toBeGreaterThan(Date.parse(view.inventory.capturedAt));
    expect(pi2).toMatchObject({ nodeId: "pi2-pentesting", identity: "verified-enrolled", observation: { keyId: "pi2-key" } });
    expect(Date.parse(pi2.observation.freshUntil)).toBeLessThan(Date.parse(view.inventory.capturedAt));
    const status = await fetch(`${base}${route}/${view.id}/status`, { headers: headers() });
    expect(await status.json()).toMatchObject({ status: "recipient-acknowledged" });
    await expect(receiver.receive(base, offer.handoffCode, inbox, true)).rejects.toThrow(/closed|invalid/);
    const stored = readdirSync(inbox);
    expect(stored).toHaveLength(1);
    expect(readFileSync(path.join(inbox, stored[0]), "utf8")).not.toMatch(/fixture-owner|platform:fixture|ip_address|payloadRole/);
  }));

  it("rejects expired handoffs and wrong Hub scope", () => withFixture(async ({ base, root, advance, setHub }) => {
    const receiver = new JacobFindingsReceiver();
    const { offer } = await prepare(base, receiver);
    setHub("wrong-hub");
    await expect(receiver.receive(base, offer.handoffCode, root, true)).rejects.toThrow(/Hub proof/);
    setHub(hub);
    advance(120_001);
    // Use a matching request clock to test handoff expiry independently of nonce freshness.
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 120_001);
    try { await expect(receiver.receive(base, offer.handoffCode, root, true)).rejects.toThrow(/expired/); }
    finally { clock.mockRestore(); }
  }));

  it("rejects a tampered reply even when its checksum was recomputed", () => withFixture(async ({ base, root }) => {
    const receiver = new JacobFindingsReceiver();
    const { offer } = await prepare(base, receiver);
    await expect(receiver.receive(base, offer.handoffCode, root, true)).rejects.toThrow(/could not be verified/);
    expect(readdirSync(root)).toEqual(["state"]);
  }, true));

  it("fails closed on retained state tampering", () => withFixture(async ({ base, root }) => {
    const receiver = new JacobFindingsReceiver();
    const { offer } = await prepare(base, receiver);
    const file = path.join(root, "state", "state.json");
    writeFileSync(file, readFileSync(file, "utf8").replace("pi1-key", "replaced-key"));
    await expect(receiver.receive(base, offer.handoffCode, root, true)).rejects.toThrow(/signature mismatch/);
  }));

  it("never promotes a mismatched role, ambiguous enrollment or missing receipt", () => {
    const now = Date.now();
    const [pi1, pi2] = fixture(now);
    const project = (rows: PiInventoryRow[]) => projectPiInventory(rows, hub, now, 150_000).observations;
    expect(project([{ ...pi1, role: pi2.role }, pi2])[0]).toMatchObject({ identity: "not-verified", observation: null });
    expect(project([pi1, { ...pi1, key_id: "another-key" }, pi2])[0].identity).toBe("not-verified");
    expect(project([{ ...pi2, receipt_hash: null }])).toMatchObject([
      { identity: "not-verified", observation: null }, { identity: "enrolled-no-verified-receipt", observation: null },
    ]);
  });
});
