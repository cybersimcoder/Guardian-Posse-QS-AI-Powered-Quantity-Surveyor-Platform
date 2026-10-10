import express from "express";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import componentPackageCatalogue from "../data/component-package-catalogue.json";
import { resolveSovereignReleaseBinding } from "../lib/sovereignPackage.js";
import {
  INSTALLATION_RECEIPT_DOMAIN,
  INSTALLATION_RECEIPT_FORMAT,
  installationReceiptFingerprint,
  installationReceiptSigningPayload,
} from "../services/whiteLabelInstallationReceipts.js";

// Route/transaction qualification uses an explicitly unsigned synthetic release.
// Actual delivered-file resolution remains in sovereignPackage.nativeDelivery.
const { syntheticReleaseBinding } = vi.hoisted(() => ({
  syntheticReleaseBinding: {
    packageId: "spiderclaw", componentId: "spiderclaw", version: "1.0.0",
    manifestDigest: "c".repeat(64), artifactDigest: "b".repeat(64),
    manifestSignatureVerified: false,
    sourceDescriptor: {
      manifestPath: "synthetic-unit-fixture", componentId: "spiderclaw", version: "1.0.0",
      artifacts: [{
        kind: "synthetic-unit-fixture", path: "synthetic-unit-fixture",
        sha256: "a".repeat(64), signatureStatus: "unsigned",
        signatureKeyId: null, signatureVerified: false,
      }],
    },
  },
}));
vi.mock("../lib/sovereignPackage.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../lib/sovereignPackage.js")>(),
  resolveSovereignReleaseBinding: vi.fn((packageId: string, componentId: string, version: string) => {
    if (packageId !== "spiderclaw" || componentId !== "spiderclaw" || version !== "1.0.0") {
      throw new Error("Unknown synthetic unit release");
    }
    return syntheticReleaseBinding;
  }),
}));

const {
  getUser, poolQuery, poolConnect, workspaceRole, enrolledTargetRows, optionsTargetRows,
  releaseRows, mappingInserts, evaluateRelease,
} = vi.hoisted(() => {
  const workspaceRole = { value: "member" };
  const enrolledTargetRows: Array<Record<string, unknown>> = [];
  const optionsTargetRows: Array<Record<string, unknown>> = [];
  const releaseRows: Array<Record<string, unknown>> = [];
  const mappingInserts: Array<unknown[]> = [];
  const evaluateRelease = vi.fn(async () => ({ status: "BLOCKED", reasons: ["Native target signing remains blocked."] }));
  const getUser = vi.fn(async (userId: string) => ({
    primaryEmailAddressId: "primary",
    emailAddresses: [{
      id: "primary",
      emailAddress: `${userId}@example.test`,
      verification: { status: "verified" },
    }],
  }));
  const poolQuery = vi.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.includes("SELECT slug,name,status,pi_nodes")) {
      const slug = params[0];
      return {
        rows: slug === "tenant-a" || slug === "tenant-b"
          ? [{ slug, name: `Workspace ${slug}`, status: "active", pi_nodes: ["pi-node-01"] }]
          : [],
      };
    }
    if (sql.includes("SELECT role") && sql.includes("white_label_workspace_members")) {
      return params[0] === "tenant-a" && params[1] === "user-a"
        ? { rows: [{
          role: workspaceRole.value,
          clerk_user_id: workspaceRole.value === "superuser" ? params[1] : null,
        }] }
        : { rows: [] };
    }
    if (sql.includes("SELECT k.key_id,k.node_id AS enrolled_node_id")) return { rows: enrolledTargetRows };
    if (sql.includes("SELECT COALESCE(k.public_node_id,k.node_id) AS public_node_id")) return { rows: optionsTargetRows };
    if (sql.includes("FROM sovereign_dogfood_releases")) return { rows: releaseRows };
    if (sql.includes("INSERT INTO white_label_installation_targets")) {
      mappingInserts.push(params);
      return { rows: [{ mapping_id: params[0] }] };
    }
    if (sql.includes("FROM white_label_installation_targets m") && sql.includes("JOIN pi_telemetry_node_keys k")
        && sql.includes("m.node_id=$2")) {
      return {
        rows: [{
          mappingId: "mapping-a",
          workspaceSlug: "tenant-a",
          nodeId: "pi-node-01",
          ownerId: "clerk:user-a",
          keyId: "enrolled-key-01",
          keyFingerprint: "f".repeat(64),
          role: "Field Node",
          platform: "linux",
          architecture: "aarch64",
          productId: "sovereign-pi",
          cataloguePackageId: "nucleus-sdk",
          catalogueVersion: "1.0.0",
          catalogueDigest: "a".repeat(64),
          releaseId: "release-01",
          componentId: "spiderclaw",
          componentVersion: "1.0.0",
          artifactDigest: "b".repeat(64),
          manifestDigest: "c".repeat(64),
          current_key_status: "active",
          current_key_revoked_at: null,
          current_key_owner_id: "clerk:user-b",
          current_public_key_pem: "public key material is not read on this access-mismatch branch",
          current_node_owner_id: "clerk:user-b",
          current_role: "Field Node",
          current_product_ids: ["sovereign-pi"],
          current_retired: false,
          mapper_is_active_superuser: true,
        }],
      };
    }
    return { rows: [] };
  });
  const poolConnect = vi.fn();
  return {
    getUser, poolQuery, poolConnect, workspaceRole, enrolledTargetRows, optionsTargetRows,
    releaseRows, mappingInserts, evaluateRelease,
  };
});

vi.mock("@clerk/express", () => ({
  getAuth: (req: { headers: Record<string, string | string[] | undefined> }) => ({
    userId: req.headers["x-test-clerk-user"] ?? null,
  }),
  clerkClient: { users: { getUser } },
}));
vi.mock("@workspace/db", () => ({ pool: { query: poolQuery, connect: poolConnect } }));
vi.mock("./white-label-registry.js", () => ({ whiteLabelRegistryReady: Promise.resolve() }));
vi.mock("./white-label-customers.js", () => ({ whiteLabelCustomersReady: Promise.resolve() }));
vi.mock("./pi-telemetry.js", () => ({ ensurePiTelemetryTables: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../services/sovereignDogfoodingGate.js", () => ({
  canonicalJson: (value: unknown) => JSON.stringify(value),
  evaluateRelease,
  ensureDogfoodingSchema: vi.fn().mockResolvedValue(undefined),
}));

const { default: router } = await import("./white-label-installation-receipts.js");
const releaseBinding = resolveSovereignReleaseBinding("spiderclaw", "spiderclaw", "1.0.0");
const catalogueDigest = createHash("sha256").update(JSON.stringify(componentPackageCatalogue)).digest("hex");
const raceKeyPair = generateKeyPairSync("ed25519");
const racePublicKeyPem = raceKeyPair.publicKey.export({ type: "spki", format: "pem" }).toString();

function signedRaceReceipt(receiptId = "receipt-race-0001", sequence = 1) {
  const issuedAt = new Date().toISOString();
  const unsigned = {
    format: INSTALLATION_RECEIPT_FORMAT,
    receiptId,
    sequence,
    algorithm: "Ed25519" as const,
    keyId: "pi-key-public-01",
    issuedAt,
    installedAt: issuedAt,
    target: {
      workspaceSlug: "tenant-a",
      nodeId: "pi-node-01",
      role: "Field Node",
      platform: "macos",
      architecture: "aarch64",
      productId: "sovereign-pi",
      catalogueId: componentPackageCatalogue.schema,
      cataloguePackageId: "nucleus-sdk",
      catalogueVersion: "1.0.0",
      catalogueDigest,
      releaseId: "release-race-01",
      componentId: "spiderclaw",
      componentVersion: "1.0.0",
      artifactDigest: releaseBinding.artifactDigest,
      manifestDigest: releaseBinding.manifestDigest,
    },
    installedArtifactDigests: [releaseBinding.sourceDescriptor.artifacts[0]!.sha256],
    sourceReferences: [`urn:customer:install-job:${receiptId}`],
  };
  const payload = installationReceiptSigningPayload(unsigned);
  return {
    ...unsigned,
    signature: sign(
      null,
      Buffer.from(`${INSTALLATION_RECEIPT_DOMAIN}${payload}`, "utf8"),
      raceKeyPair.privateKey,
    ).toString("base64"),
  };
}

describe("customer installation-receipt authorization", () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use(router);
    server = await new Promise<Server>((resolve) => {
      const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  beforeEach(() => {
    workspaceRole.value = "member";
    enrolledTargetRows.splice(0);
    optionsTargetRows.splice(0);
    releaseRows.splice(0);
    mappingInserts.splice(0);
    poolConnect.mockReset();
  });

  it("requires a verified Clerk identity before reading a workspace", async () => {
    poolQuery.mockClear();
    const response = await fetch(`${baseUrl}/white-label-workspaces/tenant-a/installation-receipts`);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "authentication_required" });
    expect(poolQuery).not.toHaveBeenCalledWith(expect.stringContaining("white_label_installation_targets"), expect.anything());
  });

  it("does not allow a member of one workspace to read another workspace feed", async () => {
    poolQuery.mockClear();
    const response = await fetch(`${baseUrl}/white-label-workspaces/tenant-b/installation-receipts`, {
      headers: { "x-test-clerk-user": "user-a" },
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "workspace_access_required" });
    expect(poolQuery.mock.calls.some(([sql]) => String(sql).includes("FROM white_label_installation_targets m"))).toBe(false);
  });

  it("returns an explicit empty feed only for the verified active workspace member", async () => {
    poolQuery.mockClear();
    const response = await fetch(`${baseUrl}/white-label-workspaces/tenant-a/installation-receipts`, {
      headers: { "x-test-clerk-user": "user-a" },
    });
    expect(response.status).toBe(200);
    const body = await response.json() as { feedStatus: string; targets: unknown[]; receipts: unknown[] };
    expect(body.feedStatus).toBe("mapping-required");
    expect(body.targets).toEqual([]);
    expect(body.receipts).toEqual([]);
    expect(poolQuery.mock.calls.some(([sql]) => String(sql).includes("FROM white_label_installation_receipts r"))).toBe(true);
  });

  it("keeps target-option and mapping authority restricted to active workspace superusers", async () => {
    poolQuery.mockClear();
    const response = await fetch(`${baseUrl}/white-label-workspaces/tenant-a/installation-target-options`, {
      headers: { "x-test-clerk-user": "user-a" },
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "workspace_superuser_required" });
    expect(poolQuery.mock.calls.some(([sql]) => String(sql).includes("FROM sovereign_dogfood_releases"))).toBe(false);
  });

  it("offers server-owned fixture release bindings with explicit unqualified reasons", async () => {
    workspaceRole.value = "superuser";
    optionsTargetRows.push({
      public_node_id: "pi-node-01",
      public_key_id: "pi-key-public-01",
      role: "Field Node",
      product_ids: ["sovereign-pi"],
      retired: false,
      capability_matches: 1,
    });
    releaseRows.push({
      release_id: "release-unqualified-01",
      package_id: "spiderclaw",
      component_id: "spiderclaw",
      version: "1.0.0",
      artifact_digest: releaseBinding.artifactDigest,
      manifest_digest: releaseBinding.manifestDigest,
    });

    const response = await fetch(`${baseUrl}/white-label-workspaces/tenant-a/installation-target-options`, {
      headers: { "x-test-clerk-user": "user-a" },
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.targets).toMatchObject([{ nodeId: "pi-node-01", keyId: "pi-key-public-01", productId: "sovereign-pi" }]);
    expect(body.releases).toMatchObject([{
      releaseId: "release-unqualified-01",
      bindingStatus: "current",
      qualificationStatus: "BLOCKED",
      qualificationReasons: ["Native target signing remains blocked."],
      mappingEligible: true,
    }]);
    expect(body.choices.length).toBeGreaterThan(0);
    expect(body.choices.some((choice: { catalogueTargetSupport: string }) =>
      choice.catalogueTargetSupport === "unsupported")).toBe(true);
  });

  it("persists public receipt IDs separately from owner-scoped internal enrollment IDs", async () => {
    workspaceRole.value = "superuser";
    enrolledTargetRows.push({
      key_id: "scoped-key:internal-uuid",
      enrolled_node_id: "scoped-pi:internal-hash",
      public_node_id: "pi-node-01",
      public_key_id: "pi-key-public-01",
      owner_id: "clerk:user-a",
      node_owner_id: "clerk:user-a",
      public_key_pem: racePublicKeyPem,
      algorithm: "Ed25519",
      key_status: "active",
      role: "Field Node",
      product_ids: ["sovereign-pi"],
      retired: false,
      capability_matches: 1,
    });
    releaseRows.push({
      release_id: "release-map-01",
      package_id: "spiderclaw",
      component_id: "spiderclaw",
      version: "1.0.0",
      artifact_digest: releaseBinding.artifactDigest,
      manifest_digest: releaseBinding.manifestDigest,
    });

    const response = await fetch(`${baseUrl}/white-label-workspaces/tenant-a/installation-targets`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-clerk-user": "user-a" },
      body: JSON.stringify({
        nodeId: "pi-node-01",
        keyId: "pi-key-public-01",
        platform: "linux",
        architecture: "aarch64",
        cataloguePackageId: "nucleus-sdk",
        componentId: "spiderclaw",
        componentVersion: "1.0.0",
        releaseId: "release-map-01",
      }),
    });

    expect(response.status).toBe(201);
    const inserted = mappingInserts[0];
    expect(inserted?.[2]).toBe("pi-node-01");
    expect(inserted?.[3]).toBe("scoped-pi:internal-hash");
    expect(inserted?.[4]).toBe("scoped-key:internal-uuid");
    expect(inserted?.[6]).toBe("pi-key-public-01");
    expect((await response.json()).target).toMatchObject({
      nodeId: "pi-node-01",
      issuer: { keyId: "pi-key-public-01" },
    });
  });

  it("rejects a mapped target whose enrolled owner scope belongs to another Clerk identity", async () => {
    poolQuery.mockClear();
    poolConnect.mockReset().mockImplementation(async () => ({
      query: async (sql: string) => {
        if (sql.includes("FROM white_label_partners") && sql.includes("FOR UPDATE")) {
          return { rows: [{ status: "active", pi_nodes: ["pi-node-01"] }] };
        }
        if (sql.includes("FROM white_label_workspace_members")) return { rows: [{ id: 1 }] };
        if (sql.includes("FROM white_label_installation_targets m") && sql.includes("FOR UPDATE")) {
          return { rows: [{
            mappingId: "mapping-a",
            workspaceSlug: "tenant-a",
            nodeId: "pi-node-01",
            enrolled_node_id: "scoped-pi:internal",
            enrolled_key_id: "scoped-key:internal",
            ownerId: "clerk:user-b",
            keyId: "enrolled-key-01",
            keyFingerprint: "f".repeat(64),
            role: "Field Node",
            platform: "linux",
            architecture: "aarch64",
            productId: "sovereign-pi",
            catalogueId: "gp.component-package-catalogue.v1",
            cataloguePackageId: "nucleus-sdk",
            catalogueVersion: "1.0.0",
            catalogueDigest: "a".repeat(64),
            catalogue_target_status: "unsupported",
            releaseId: "release-01",
            componentId: "spiderclaw",
            componentVersion: "1.0.0",
            artifactDigest: "b".repeat(64),
            manifestDigest: "c".repeat(64),
            mapped_by_clerk_user_id: "user-a",
          }] };
        }
        return { rows: [] };
      },
      release: vi.fn(),
    }));
    const response = await fetch(`${baseUrl}/white-label-workspaces/tenant-a/installation-receipts`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-clerk-user": "user-a" },
      body: JSON.stringify({
        format: "gp.white-label-installation-receipt/v1",
        keyId: "enrolled-key-01",
        target: { nodeId: "pi-node-01" },
      }),
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "receipt_target_owner_scope_mismatch" });
  });

  it("revalidates and locks distinct public/internal identities through acceptance and idempotent retries", async () => {
    poolQuery.mockClear();
    let blockInsert = false;
    const fingerprint = installationReceiptFingerprint(racePublicKeyPem);
    const receiptRows: Array<{ receipt_id: string; receipt_hash: string; sequence: number }> = [];
    const txSql: Array<{ sql: string; values: unknown[] }> = [];
    let keyRevoked = false;
    let keyRowLocked = false;
    let resolveInsertReached!: () => void;
    let resolveInsertGate!: () => void;
    let resolveKeyUnlocked!: () => void;
    const insertReached = new Promise<void>((resolve) => { resolveInsertReached = resolve; });
    const insertGate = new Promise<void>((resolve) => { resolveInsertGate = resolve; });
    let keyUnlocked = new Promise<void>((resolve) => { resolveKeyUnlocked = resolve; });
    const mapping = {
      mappingId: "mapping-race-01",
      workspaceSlug: "tenant-a",
      nodeId: "pi-node-01",
      enrolled_node_id: "scoped-pi:internal-abc",
      enrolled_key_id: "scoped-key:internal-uuid",
      ownerId: "clerk:user-a",
      keyId: "pi-key-public-01",
      keyFingerprint: fingerprint,
      role: "Field Node",
      platform: "macos",
      architecture: "aarch64",
      productId: "sovereign-pi",
      catalogueId: componentPackageCatalogue.schema,
      cataloguePackageId: "nucleus-sdk",
      catalogueVersion: "1.0.0",
      catalogueDigest,
      catalogue_target_status: "supported" as const,
      releaseId: "release-race-01",
      componentId: "spiderclaw",
      componentVersion: "1.0.0",
      artifactDigest: releaseBinding.artifactDigest,
      manifestDigest: releaseBinding.manifestDigest,
      mapped_by_clerk_user_id: "user-a",
    };
    poolConnect.mockReset().mockImplementation(async () => ({
      query: async (sql: string, values: unknown[] = []) => {
        txSql.push({ sql, values });
        if (sql === "BEGIN" || sql === "ROLLBACK" || sql === "COMMIT") {
          if (sql === "COMMIT" || sql === "ROLLBACK") {
            if (keyRowLocked) {
              keyRowLocked = false;
              resolveKeyUnlocked();
              keyUnlocked = new Promise<void>((resolve) => { resolveKeyUnlocked = resolve; });
            }
          }
          return { rows: [] };
        }
        if (sql.includes("FROM white_label_partners") && sql.includes("FOR UPDATE")) {
          return { rows: [{ status: "active", pi_nodes: ["pi-node-01"] }] };
        }
        if (sql.includes("FROM white_label_workspace_members") && sql.includes("role='superuser'")) {
          return { rows: [{ id: 1 }] };
        }
        if (sql.includes("FROM white_label_workspace_members")) return { rows: [{ id: 1 }] };
        if (sql.includes("FROM white_label_installation_targets m") && sql.includes("FOR UPDATE")) {
          expect(values).toEqual(["tenant-a", "pi-node-01", "pi-key-public-01"]);
          return { rows: [mapping] };
        }
        if (sql.includes("FROM pi_telemetry_node_keys") && sql.includes("FOR UPDATE")) {
          expect(values).toEqual(["scoped-key:internal-uuid", "scoped-pi:internal-abc", "clerk:user-a"]);
          keyRowLocked = true;
          return { rows: [{
            key_id: "scoped-key:internal-uuid",
            node_id: "scoped-pi:internal-abc",
            owner_id: "clerk:user-a",
            public_node_id: "pi-node-01",
            public_key_id: "pi-key-public-01",
            public_key_pem: racePublicKeyPem,
            algorithm: "Ed25519",
            status: keyRevoked ? "revoked" : "active",
            revoked_at: keyRevoked ? new Date() : null,
          }] };
        }
        if (sql.includes("FROM pi_telemetry_nodes") && sql.includes("FOR UPDATE")) {
          expect(values).toEqual(["scoped-pi:internal-abc", "clerk:user-a"]);
          return { rows: [{ node_id: "scoped-pi:internal-abc", owner_id: "clerk:user-a" }] };
        }
        if (sql.includes("FROM pi_fleet_capability_configs") && sql.includes("FOR UPDATE")) {
          expect(values).toEqual(["clerk:user-a", ["scoped-pi:internal-abc", "pi-node-01"]]);
          return { rows: [{
            node_id: "pi-node-01",
            role: "Field Node",
            product_ids: ["sovereign-pi"],
            retired: false,
          }] };
        }
        if (sql.includes("FROM sovereign_dogfood_releases") && sql.includes("FOR SHARE")) {
          return { rows: [{
            package_id: "spiderclaw",
            component_id: "spiderclaw",
            version: "1.0.0",
            artifact_digest: releaseBinding.artifactDigest,
            manifest_digest: releaseBinding.manifestDigest,
          }] };
        }
        if (sql.includes("FROM white_label_installation_receipts") && sql.includes("receipt_id=$3")) {
          const row = receiptRows.find((entry) => entry.receipt_id === values[2]);
          return { rows: row ? [{ id: 1, receipt_hash: row.receipt_hash }] : [] };
        }
        if (sql.includes("MAX(sequence)")) {
          return { rows: [{ sequence: receiptRows.reduce((max, row) => Math.max(max, row.sequence), 0) }] };
        }
        if (sql.includes("INSERT INTO white_label_installation_receipts")) {
          if (blockInsert) {
            resolveInsertReached();
            await insertGate;
          }
          receiptRows.push({
            receipt_id: String(values[2]),
            receipt_hash: String(values[3]),
            sequence: Number(values[5]),
          });
          return { rows: [] };
        }
        throw new Error(`unexpected receipt transaction query: ${sql}`);
      },
      release: vi.fn(),
    }));

    const requestReceipt = (receipt: ReturnType<typeof signedRaceReceipt>) =>
      fetch(`${baseUrl}/white-label-workspaces/tenant-a/installation-receipts`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-test-clerk-user": "user-a" },
        body: JSON.stringify(receipt),
      });
    const firstReceipt = signedRaceReceipt();
    const firstAcceptance = await requestReceipt(firstReceipt);
    expect(firstAcceptance.status).toBe(201);
    expect(await firstAcceptance.json()).toMatchObject({ status: "unqualified", nativeReadiness: "NOT_RELEASE_READY" });
    const beforeActiveRetry = txSql.length;
    const activeRetry = await requestReceipt(firstReceipt);
    expect(activeRetry.status).toBe(200);
    expect(await activeRetry.json()).toMatchObject({
      accepted: true,
      idempotent: true,
      receiptId: firstReceipt.receiptId,
      nativeReadiness: "NOT_RELEASE_READY",
    });
    const activeRetrySql = txSql.slice(beforeActiveRetry).map(({ sql }) => sql);
    expect(activeRetrySql.some((sql) => sql.includes("FROM white_label_partners") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(activeRetrySql.some((sql) => sql.includes("FROM white_label_workspace_members") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(activeRetrySql.some((sql) => sql.includes("FROM pi_telemetry_node_keys") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(activeRetrySql.some((sql) => sql.includes("FROM pi_telemetry_nodes") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(activeRetrySql.some((sql) => sql.includes("FROM pi_fleet_capability_configs") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(activeRetrySql.some((sql) => sql.includes("FROM sovereign_dogfood_releases") && sql.includes("FOR SHARE"))).toBe(true);

    const receipt = signedRaceReceipt("receipt-race-0002", 2);
    blockInsert = true;
    const acceptance = requestReceipt(receipt);
    await insertReached;
    let revokeWaiting = false;
    const revocation = (async () => {
      revokeWaiting = true;
      if (keyRowLocked) await keyUnlocked;
      keyRevoked = true;
    })();
    expect(revokeWaiting).toBe(true);
    resolveInsertGate();
    const accepted = await acceptance;
    await revocation;
    expect(accepted.status).toBe(201);
    expect(keyRevoked).toBe(true);
    expect(txSql.some(({ sql }) => sql.includes("FROM white_label_partners") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(txSql.some(({ sql }) => sql.includes("FROM white_label_workspace_members") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(txSql.some(({ sql }) => sql.includes("FROM pi_telemetry_node_keys") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(txSql.some(({ sql }) => sql.includes("FROM pi_telemetry_nodes") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(txSql.some(({ sql }) => sql.includes("FROM pi_fleet_capability_configs") && sql.includes("FOR UPDATE"))).toBe(true);
    expect(txSql.some(({ sql }) => sql.includes("FROM sovereign_dogfood_releases") && sql.includes("FOR SHARE"))).toBe(true);

    resolveInsertGate();
    const retry = await requestReceipt(receipt);
    expect(retry.status).toBe(409);
    expect(await retry.json()).toMatchObject({ error: "installation_target_mapping_no_longer_authorized" });
    expect(receiptRows).toHaveLength(2);
  });
});