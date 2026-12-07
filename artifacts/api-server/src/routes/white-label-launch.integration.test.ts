import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID, createHash } from "node:crypto";
import { pool } from "@workspace/db";
import customerRouter, { whiteLabelCustomersReady } from "./white-label-customers.js";

const clerk = vi.hoisted(() => ({ auth: vi.fn(), user: vi.fn() }));
vi.mock("@clerk/express", () => ({
  getAuth: clerk.auth,
  clerkClient: { users: { getUser: clerk.user } },
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
// Never qualify SQL mutation tests against the development/customer database.
const withDisposableDb = process.env.EPHEMERAL_DATABASE_TESTS === "1" ? describe : describe.skip;
withDisposableDb("white-label self-service launch with real PostgreSQL", () => {
  const prefix = `wl-launch-${randomUUID().slice(0, 8)}`;
  const owner = `${prefix}-owner`;
  const other = `${prefix}-other`;
  const slug = `${prefix}-a`;
  let server: http.Server;
  let url: string;
  let requestNumber = 0;
  function call(path: string, actor: string | null = owner, method = "GET", body?: object) {
    return fetch(`${url}/api${path}`, {
      method, headers: { ...(actor ? { "x-test-user": actor } : {}), "Content-Type": "application/json",
        "X-Forwarded-For": `192.0.2.${++requestNumber}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }
  const brand = { slug, name: "Launch Fixture", tagline: "Private operations",
    primaryColor: "#123456", secondaryColor: "#DDEEFF", backgroundColor: "#112233" };
  beforeEach(() => {
    clerk.auth.mockImplementation((req: express.Request) => ({ userId: req.headers["x-test-user"] ?? null }));
    clerk.user.mockImplementation(async (id: string) => ({
      primaryEmailAddressId: "primary", emailAddresses: [{
        id: "primary", emailAddress: `${id}@example.invalid`,
        verification: { status: id.endsWith("-unverified") ? "unverified" : "verified" },
      }],
    }));
  });
  beforeAll(async () => {
    await whiteLabelCustomersReady;
    const app = express();
    app.set("trust proxy", 1); // Isolated fixture only; each call has an independent test client IP.
    app.use(express.json());
    app.use("/api", customerRouter);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    for (const table of ["white_label_customer_audit", "white_label_workspace_members", "white_label_customer_api_keys"]) {
      await pool.query(`DELETE FROM ${table} WHERE partner_slug LIKE $1`, [`${prefix}-%`]);
    }
    await pool.query("DELETE FROM white_label_partners WHERE slug LIKE $1", [`${prefix}-%`]);
  });
  it("refuses anonymous/unverified identity and caller-selected ownership or entitlements", async () => {
    expect((await call("/white-label-customers/self-service", null, "POST", brand)).status).toBe(401);
    expect((await call("/white-label-customers/self-service", `${owner}-unverified`, "POST", brand)).status).toBe(401);
    for (const illegal of [{ superUserEmail: "someone@example.invalid" }, { licensedModules: ["all"] }, { pi_nodes: ["unowned"] }, { role: "admin" }]) {
      expect((await call("/white-label-customers/self-service", owner, "POST", { ...brand, ...illegal })).status).toBe(400);
    }
  });
  it("persists creation, binds the verified caller and exposes no newly granted licenses or nodes", async () => {
    const response = await call("/white-label-customers/self-service", owner, "POST", brand);
    expect(response.status).toBe(201);
    const result = await response.json();
    expect(result.workspace).toMatchObject({ ...brand, status: "onboarding", role: "superuser", licensedModules: [] });
    const membership = await pool.query("SELECT clerk_user_id,email,role,status FROM white_label_workspace_members WHERE partner_slug=$1", [slug]);
    expect(membership.rows).toEqual([{ clerk_user_id: owner, email: `${owner}@example.invalid`, role: "superuser", status: "active" }]);
    const partner = await pool.query("SELECT pi_nodes,desktop_nodes FROM white_label_partners WHERE slug=$1", [slug]);
    expect(partner.rows[0]).toEqual({ pi_nodes: [], desktop_nodes: [] });
    expect((await call(`/white-label-customers/${slug}/workspace`)).status).toBe(200);
    expect((await call(`/white-label-customers/${slug}/workspace`, other)).status).toBe(403);
    expect((await call("/white-label-customers/self-service", owner, "POST", brand)).status).toBe(409);
  });
  it("rejects malformed brands and never overwrites another customer's slug", async () => {
    expect((await call("/white-label-customers/self-service", other, "POST", brand)).status).toBe(409);
    for (const illegal of [{ name: "" }, { primaryColor: "url(javascript:bad)" }, { slug: "../tenant" }]) {
      expect((await call("/white-label-customers/self-service", owner, "POST", { ...brand, ...illegal })).status).toBe(400);
    }
    expect((await call(`/white-label-customers/${slug}/workspace`, owner, "PATCH", { licensedModules: ["all"] })).status).toBe(400);
  });
  it("requires exact active superuser authority and explicit human confirmation", async () => {
    expect((await call(`/white-label-customers/${slug}/launch`, other, "POST", { confirmLaunch: true })).status).toBe(403);
    for (const body of [{}, { confirmLaunch: false }, { confirmLaunch: true, nativeAcceptance: true }]) {
      expect((await call(`/white-label-customers/${slug}/launch`, owner, "POST", body)).status).toBe(400);
    }
    const viewer = `${prefix}-viewer`;
    await pool.query("INSERT INTO white_label_workspace_members(partner_slug,clerk_user_id,email,role,status) VALUES($1,$2,$3,'viewer','active')",
      [slug, viewer, `${viewer}@example.invalid`]);
    expect((await call(`/white-label-customers/${slug}/workspace`, viewer)).status).toBe(200);
    expect((await call(`/white-label-customers/${slug}/launch`, viewer, "POST", { confirmLaunch: true })).status).toBe(403);
    expect((await call(`/white-label-customers/${slug}/workspace`, viewer, "PATCH", { name: "Not authorized" })).status).toBe(403);
  });
  it("commits a bound launch receipt, reloads it and detects configuration drift", async () => {
    const response = await call(`/white-label-customers/${slug}/launch`, owner, "POST", { confirmLaunch: true });
    expect(response.status).toBe(200);
    const launched = await response.json();
    expect(launched.workspace.status).toBe("active");
    expect(launched.launchUrl).toBe(`/sovereign-wl-composer/workspace.html?workspace=${slug}`);
    expect(launched.receipt.details).toMatchObject({ operatorConfirmed: true, scope: "application-workspace-only",
      nativeAcceptance: false, licensedProductAccessGranted: false });
    expect(JSON.parse(launched.receipt.details.configurationCanonicalJson)).toEqual(launched.receipt.details.configurationSnapshot);
    expect(createHash("sha256").update(launched.receipt.details.configurationCanonicalJson).digest("hex"))
      .toBe(launched.receipt.details.configurationDigest);
    const read = await (await call(`/white-label-customers/${slug}/workspace`)).json();
    expect(read.launchApprovalMatchesCurrentConfiguration).toBe(true);
    expect(read.governance.some((event: { action: string }) => event.action === "workspace_launch_approved")).toBe(true);
    expect(JSON.stringify(read.governance)).not.toContain("@example.invalid");
    const edited = await call(`/white-label-customers/${slug}/workspace`, owner, "PATCH", { name: "Changed Brand", primaryColor: "#654321" });
    expect(edited.status).toBe(200);
    expect((await edited.json()).workspace.status).toBe("onboarding");
    const drift = await (await call(`/white-label-customers/${slug}/workspace`)).json();
    expect(drift.workspace.name).toBe("Changed Brand");
    expect(drift.launchApprovalMatchesCurrentConfiguration).toBe(false);
    const again = await call(`/white-label-customers/${slug}/launch`, owner, "POST", { confirmLaunch: true });
    expect(again.status).toBe(200);
    expect((await (await call(`/white-label-customers/${slug}/workspace`)).json()).launchApprovalMatchesCurrentConfiguration).toBe(true);
  });
  it("saves append-only governance notes and reloads actor-bound audit history without changing approval", async () => {
    const path = `/white-label-customers/${slug}/governance-notes`;
    expect((await call(path, null, "POST", { note: "Denied" })).status).toBe(401);
    expect((await call(path, other, "POST", { note: "Denied" })).status).toBe(403);
    expect((await call(path, `${prefix}-viewer`, "POST", { note: "Denied" })).status).toBe(403);
    for (const body of [{ note: " " }, { note: "x".repeat(2001) }, { note: 123 }, { note: "Valid", actor: "forged" }]) {
      expect((await call(path, owner, "POST", body)).status).toBe(400);
    }
    const saved = await call(path, owner, "POST", { note: "  Reviewed the current configuration.  " });
    expect(saved.status).toBe(201);
    const { receipt } = await saved.json();
    expect(receipt).toMatchObject({ action: "governance_note_added", target: slug,
      details: { note: "Reviewed the current configuration.", scope: "administrative-note", approvalGranted: false } });
    expect(Number.isFinite(Date.parse(receipt.createdAt))).toBe(true);
    const auditResponse = await call(`/white-label-customers/${slug}/audit?limit=1`);
    expect(auditResponse.headers.get("cache-control")).toContain("no-store");
    const audit = await auditResponse.json();
    expect(audit.events[0]).toMatchObject({ id: receipt.id, actor: `${owner}@example.invalid`, details: receipt.details });
    expect(audit.nextBeforeId).toBe(receipt.id);
    const older = await (await call(`/white-label-customers/${slug}/audit?beforeId=${receipt.id}`)).json();
    expect(older.events.some((event: { id: number }) => event.id === receipt.id)).toBe(false);
    expect(older.events.some((event: { action: string }) => event.action === "workspace_self_created")).toBe(true);
    expect((await call(`/white-label-customers/${slug}/audit`, other)).status).toBe(403);
    expect((await call(`/white-label-customers/${slug}/audit`, `${prefix}-viewer`)).status).toBe(403);
    const reload = await (await call(`/white-label-customers/${slug}/workspace`)).json();
    expect(reload.launchApprovalMatchesCurrentConfiguration).toBe(true);
    const rows = await pool.query("SELECT actor_email,details FROM white_label_customer_audit WHERE id=$1 AND partner_slug=$2", [receipt.id, slug]);
    expect(rows.rows[0]).toMatchObject({ actor_email: `${owner}@example.invalid`, details: receipt.details });
    expect((await call(path, owner, "POST", { note: "界".repeat(2000) })).status).toBe(201);
  });
  it("exports an App Store brand file only from saved, approved details and only to superusers", async () => {
    const path = `/white-label-customers/${slug}/app-store-brand`;
    const savePath = `/white-label-customers/${slug}/app-store-details`;
    const details = { appId: "com.example.launch-fixture", hostedUrl: "https://launch.example/guardianposse-grid/" };
    expect((await call(path, null, "POST", {})).status).toBe(401);
    expect((await call(path, other, "POST", {})).status).toBe(403);
    const viewer = await call(path, `${prefix}-viewer`, "POST", {});
    expect(viewer.status).toBe(403);
    expect((await viewer.json()).reasons[0]).toMatch(/Only a workspace superuser/);
    // Export never accepts caller-supplied values.
    expect((await call(path, owner, "POST", details)).status).toBe(400);
    // Approved workspace but nothing saved yet.
    const unsaved = await call(path, owner, "POST", {});
    expect(unsaved.status).toBe(409);
    expect((await unsaved.json()).error).toBe("app_store_details_not_saved");
    // Saving is superuser-only and validated with the client's own reasons.
    expect((await call(savePath, `${prefix}-viewer`, "PUT", details)).status).toBe(403);
    expect((await call(savePath, owner, "PUT", { ...details, extra: 1 })).status).toBe(400);
    const invalid = await call(savePath, owner, "PUT", { ...details, hostedUrl: "http://launch.example/" });
    expect(invalid.status).toBe(422);
    expect((await invalid.json()).reasons).toContain("hostedUrl must use https://.");
    const before = await (await call(`/white-label-customers/${slug}/workspace`)).json();
    const saved = await call(savePath, owner, "PUT", details);
    expect(saved.status).toBe(200);
    const savedBody = await saved.json();
    expect(savedBody.appStore).toEqual({ ...details, assistantName: "Jacob" });
    expect(savedBody.workspace.status).toBe("onboarding");
    const reread = await (await call(`/white-label-customers/${slug}/workspace`)).json();
    expect(reread.appStore).toEqual({ ...details, assistantName: "Jacob" });
    expect(reread.currentConfigurationDigest).not.toBe(before.currentConfigurationDigest);
    expect(reread.launchApprovalMatchesCurrentConfiguration).toBe(false);
    expect((await call(path, owner, "POST", {})).status).toBe(409);
    // Approval must name the digest that now covers the App Store details.
    expect((await call(`/white-label-customers/${slug}/launch`, owner, "POST", { confirmLaunch: true })).status).toBe(409);
    expect((await call(`/white-label-customers/${slug}/launch`, owner, "POST",
      { confirmLaunch: true, configurationDigest: reread.currentConfigurationDigest })).status).toBe(200);
    const exported = await call(path, owner, "POST", {});
    expect(exported.status).toBe(200);
    const result = await exported.json();
    expect(result.brand).toEqual({ id: slug, productName: "Changed Brand Jacob", companyName: "Changed Brand",
      assistantName: "Jacob", ...details, accentColor: "#654321", signInOrigins: [] });
    expect(result.fileName).toBe(`${slug}.json`);
    expect(result.approvalDigest).toBe(reread.currentConfigurationDigest);
    expect(result.limitations.join(" ")).toMatch(/not Apple TestFlight or App Review acceptance/);
    const audit = await pool.query("SELECT details FROM white_label_customer_audit WHERE id=$1", [result.receipt.id]);
    expect(audit.rows[0].details).toMatchObject({ brandSha256: result.brandSha256, appleAcceptance: false, scope: "app-store-brand-file" });
    // Changing a saved App Store detail returns the workspace to onboarding and blocks export until approved again.
    const changed = await call(savePath, owner, "PUT", { ...details, assistantName: "Navigator" });
    expect(changed.status).toBe(200);
    expect((await changed.json()).workspace.status).toBe("onboarding");
    const blocked = await call(path, owner, "POST", {});
    expect(blocked.status).toBe(409);
    expect((await blocked.json()).reasons[0]).toMatch(/has not been approved|changed after the last launch approval/);
    const fresh = await (await call(`/white-label-customers/${slug}/workspace`)).json();
    expect((await call(`/white-label-customers/${slug}/launch`, owner, "POST",
      { confirmLaunch: true, configurationDigest: fresh.currentConfigurationDigest })).status).toBe(200);
    const renewed = await (await call(path, owner, "POST", {})).json();
    expect(renewed.brand.assistantName).toBe("Navigator");
  });
  it("binds deployment approval to the saved scope and enforces selected licenses on direct operations", async () => {
    const scoped = `${prefix}-profile`;
    const root = `/white-label-customers/${scoped}`;
    const path = `${root}/deployment-profile`;
    const nucleus = { profileId: "nucleus", products: ["nucleus"], targets: ["data-center"] };
    const home = { profileId: "home", products: ["home-monitoring"], targets: ["pi-1", "computer"] };
    const run = (actor: string | null = owner, text = "Compression fidelity. ".repeat(64)) => call(`${path}/nucleus`, actor, "POST", { text });
    expect((await call("/white-label-customers/self-service", owner, "POST", { ...brand, slug: scoped })).status).toBe(201);
    expect((await call(path, null)).status).toBe(401);
    expect((await call(path, other)).status).toBe(403);
    expect((await call(path, owner, "PATCH", { ...nucleus, licensedModules: ["nucleus"] })).status).toBe(400);
    expect((await call(path, owner, "PATCH", { ...home, targets: [...home.targets, "pi-2"] })).status).toBe(400);
    expect((await call(path, other, "PATCH", nucleus)).status).toBe(403);
    const saved = await call(path, owner, "PATCH", nucleus);
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ configuration: nucleus, approved: false,
      products: [{ id: "nucleus", entitled: false, canOpen: false }] });
    expect((await call(`${root}/communications`)).status).toBe(403);
    expect((await run()).status).toBe(403);
    const reload = async () => (await call(`${root}/workspace`)).json();
    expect((await reload()).deployment.configuration).toEqual(nucleus);
    expect((await call(`${root}/launch`, owner, "POST", { confirmLaunch: true })).status).toBe(409);
    const originalDigest = (await reload()).currentConfigurationDigest;
    expect((await call(`${root}/launch`, owner, "POST", { confirmLaunch: true, configurationDigest: originalDigest })).status).toBe(200);
    expect((await run()).status).toBe(403);
    await pool.query("UPDATE white_label_partners SET licensed_modules=$2::jsonb WHERE slug=$1",
      [scoped, JSON.stringify(["nucleus", "communications"])]);
    expect((await run()).status).toBe(403);
    const entitledDigest = (await reload()).currentConfigurationDigest;
    expect((await call(`${root}/launch`, owner, "POST", { confirmLaunch: true, configurationDigest: entitledDigest })).status).toBe(200);
    expect((await run(other)).status).toBe(403);
    expect((await call(`${root}/communications`)).status).toBe(403);
    const result = await run();
    expect(result.status).toBe(200);
    const measurement = await result.json();
    expect(measurement).toMatchObject({ codec: "NC2", sha256: createHash("sha256").update("Compression fidelity. ".repeat(64)).digest("hex") });
    expect(measurement.compressedBytes).toBeLessThan(measurement.originalBytes);
    const raw = await run(owner, "é");
    expect(raw.status).toBe(200);
    expect(await raw.json()).toMatchObject({ originalBytes: 2, compressedBytes: 2, savingsPercent: 0 });
    expect((await call(path, owner, "PATCH", home)).status).toBe(200);
    expect((await run()).status).toBe(403);
    expect((await call(`${root}/launch`, owner, "POST", { confirmLaunch: true, configurationDigest: entitledDigest })).status).toBe(409);
    const current = await reload();
    expect(current.deployment).toMatchObject({ approved: false, configuration: { ...home, targets: ["computer", "pi-1"] } });
    expect(current.governance.filter((e: { action: string }) => e.action === "workspace_launch_approved")).toHaveLength(2);
    expect((await call(`${root}/launch`, owner, "POST", { confirmLaunch: true, configurationDigest: current.currentConfigurationDigest })).status).toBe(200);
    expect((await run()).status).toBe(403);
  });
  it("fails closed after membership is disabled and preserves prior governance records", async () => {
    await pool.query("UPDATE white_label_workspace_members SET status='disabled' WHERE partner_slug=$1 AND clerk_user_id=$2", [slug, owner]);
    expect((await call(`/white-label-customers/${slug}/launch`, owner, "POST", { confirmLaunch: true })).status).toBe(403);
    expect((await call(`/white-label-customers/${slug}/workspace`, owner, "PATCH", { name: "Denied" })).status).toBe(403);
    expect((await call(`/white-label-customers/${slug}/governance-notes`, owner, "POST", { note: "Denied" })).status).toBe(403);
    expect((await call(`/white-label-customers/${slug}/audit`, owner)).status).toBe(403);
    expect((await call(`/white-label-customers/${slug}/app-store-details`, owner, "PUT",
      { appId: "com.example.denied", hostedUrl: "https://denied.example/" })).status).toBe(403);
    const receipts = await pool.query("SELECT count(*) AS n FROM white_label_customer_audit WHERE partner_slug=$1 AND action='workspace_launch_approved'", [slug]);
    // Two approvals in the launch test and two in the App Store details test.
    expect(Number(receipts.rows[0].n)).toBe(4);
  });
  it("serializes conflicting creations and enforces per-identity workspace limits", async () => {
    const race = { ...brand, slug: `${prefix}-race` };
    const responses = await Promise.all([call("/white-label-customers/self-service", other, "POST", race), call("/white-label-customers/self-service", other, "POST", race)]);
    expect(responses.map(response => response.status).sort()).toEqual([201, 409]);
    for (let i = 0; i < 4; i++) {
      expect((await call("/white-label-customers/self-service", other, "POST", { ...brand, slug: `${prefix}-quota-${i}` })).status).toBe(201);
    }
    const full = await call("/white-label-customers/self-service", other, "POST", { ...brand, slug: `${prefix}-quota-over` });
    expect(full.status).toBe(409);
    expect((await full.json()).error).toBe("workspace_limit_reached");
  });
});
