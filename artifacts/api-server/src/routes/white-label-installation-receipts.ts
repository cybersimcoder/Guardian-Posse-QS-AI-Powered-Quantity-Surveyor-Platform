import { createHash, randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { pool } from "@workspace/db";
import componentPackageCatalogue from "../data/component-package-catalogue.json";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";
import { whiteLabelCustomersReady } from "./white-label-customers.js";
import { whiteLabelRegistryReady } from "./white-label-registry.js";
import { resolveSovereignReleaseBinding, sovereignPackageManifest } from "../lib/sovereignPackage.js";
import {
  evaluateInstallationRelease,
  installationClaimStatus,
  installationReceiptReplayDecision,
  installationReceiptFingerprint,
  verifyInstallationReceipt,
  type InstallationReceiptEnvelope,
  type InstallationTargetBinding,
} from "../services/whiteLabelInstallationReceipts.js";
import { ensureDogfoodingSchema } from "../services/sovereignDogfoodingGate.js";

const router = Router();
const MAX_RECEIPT_BYTES = 32 * 1024;
const receiptLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: "installation_receipt_rate_limited" }),
});
const catalogue = componentPackageCatalogue as {
  schema: string;
  delivery: string;
  packages: Array<{
    id: string;
    version: string;
    targets: Array<{ platform: string; architecture: string; format: string; readinessLabel: string }>;
  }>;
};
const catalogueDigest = createHash("sha256")
  .update(JSON.stringify(catalogue))
  .digest("hex");

type ClerkIdentity = { userId: string; email: string };
type WorkspaceAccess = {
  identity: ClerkIdentity;
  role: string;
  membershipClerkUserId: string | null;
  workspace: { slug: string; name: string; status: string; piNodes: string[] };
};

type DbTargetRow = InstallationTargetBinding & {
  catalogue_target_status: "supported" | "unsupported";
  enrolled_node_id: string;
  enrolled_key_id: string | null;
};

type DbReceiptRow = {
  receipt_id: string;
  mapping_id: string;
  receipt_hash: string;
  key_id: string;
  sequence: string | number;
  issued_at: Date | string;
  installed_at: Date | string;
  received_at: Date | string;
  canonical_payload: Record<string, unknown>;
  signature: string;
  source_references: string[];
  installed_artifact_digests: string[];
};

type CurrentMappingAuthority = {
  current_key_id: string | null;
  current_node_id: string | null;
  current_public_node_id: string | null;
  current_public_key_id: string | null;
  current_key_algorithm: string | null;
  current_key_status: string | null;
  current_key_revoked_at: Date | string | null;
  current_key_owner_id: string | null;
  current_public_key_pem: string | null;
  current_node_owner_id: string | null;
  current_role: string | null;
  current_product_ids: unknown;
  current_retired: boolean | null;
  current_capability_matches: number;
  mapper_is_active_superuser: boolean;
};

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function logError(req: Request, error: unknown, message: string): void {
  const logger = (req as Request & { log?: { error: (context: object, message: string) => void } }).log;
  if (logger) logger.error({ err: error }, message);
}

function strings(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string");
  return [];
}

function currentCatalogueBinding(target: DbTargetRow): {
  status: "current" | "drifted";
  targetSupport: "supported" | "unsupported";
} {
  const packageEntry = catalogue.packages.find((entry) => entry.id === target.cataloguePackageId);
  const digestMatches = target.catalogueId === catalogue.schema
    && target.catalogueDigest === catalogueDigest
    && packageEntry?.version === target.catalogueVersion;
  if (!digestMatches || !packageEntry) return { status: "drifted", targetSupport: "unsupported" };
  const currentTarget = packageEntry.targets.some((item) =>
    item.platform === target.platform && item.architecture === target.architecture,
  );
  const targetSupport = currentTarget ? "supported" : "unsupported";
  return {
    status: target.catalogue_target_status === targetSupport ? "current" : "drifted",
    targetSupport: target.catalogue_target_status === targetSupport ? targetSupport : "unsupported",
  };
}

function currentMappingAuthority(
  target: DbTargetRow & CurrentMappingAuthority,
  registryAssigned: boolean,
): { status: "active" | "unsupported"; reasons: string[] } {
  const reasons: string[] = [];
  if (!registryAssigned) reasons.push("Target is no longer assigned in the white-label partner registry.");
  if (target.current_key_status !== "active" || target.current_key_revoked_at) {
    reasons.push("The mapped enrolled Ed25519 key is no longer active.");
  }
  if (target.current_key_algorithm !== "Ed25519"
      || target.current_key_id !== target.enrolled_key_id
      || target.current_node_id !== target.enrolled_node_id
      || (target.current_public_node_id ?? target.current_node_id) !== target.nodeId
      || (target.current_public_key_id ?? target.current_key_id) !== target.keyId) {
    reasons.push("The mapped public and internal enrolled target/key identities no longer agree.");
  }
  if (target.current_key_owner_id !== target.ownerId || target.current_node_owner_id !== target.ownerId) {
    reasons.push("The mapped key, node, and owner scopes no longer agree.");
  }
  if (!target.current_public_key_pem) reasons.push("The mapped enrollment public key is unavailable.");
  else {
    try {
      if (installationReceiptFingerprint(target.current_public_key_pem) !== target.keyFingerprint) {
        reasons.push("The active enrolled key no longer matches the independently pinned fingerprint.");
      }
    } catch {
      reasons.push("The active enrolled public key cannot be validated.");
    }
  }
  const products = strings(target.current_product_ids);
  if (target.current_capability_matches !== 1 || target.current_retired || target.current_role !== target.role
      || products.length !== 1 || products[0] !== target.productId) {
    reasons.push("The active fleet capability role/product assignment no longer matches this target mapping.");
  }
  if (!target.mapper_is_active_superuser) {
    reasons.push("The Clerk workspace superuser who created this mapping is no longer active.");
  }
  return { status: reasons.length ? "unsupported" : "active", reasons };
}

type DbClient = Awaited<ReturnType<typeof pool.connect>>;
type LockedReceiptTarget =
  | { ok: false; status: 403 | 404 | 409; error: string; reasons?: string[] }
  | {
      ok: true;
      mapping: DbTargetRow;
      enrolledPublicKeyPem: string;
      allowedArtifactDigests: string[];
      authority: { status: "active"; reasons: string[] };
      catalogueState: ReturnType<typeof currentCatalogueBinding>;
    };

async function lockAndRevalidateReceiptTarget(input: {
  client: DbClient;
  slug: string;
  identity: ClerkIdentity;
  nodeId: string;
  keyId: string;
}): Promise<LockedReceiptTarget> {
  const { client, slug, identity, nodeId, keyId } = input;
  const partnerResult = await client.query<{ status: string; pi_nodes: unknown }>(
    "SELECT status,pi_nodes FROM white_label_partners WHERE slug=$1 FOR UPDATE",
    [slug],
  );
  const partner = partnerResult.rows[0];
  if (!partner || !["active", "onboarding"].includes(partner.status)) {
    return { ok: false, status: 404, error: "workspace_not_found" };
  }
  const memberResult = await client.query<{ id: number }>(
    `SELECT id FROM white_label_workspace_members
     WHERE partner_slug=$1 AND status='active'
       AND (clerk_user_id=$2 OR (clerk_user_id IS NULL AND LOWER(email)=$3))
     ORDER BY CASE WHEN clerk_user_id=$2 THEN 0 ELSE 1 END
     LIMIT 1 FOR UPDATE`,
    [slug, identity.userId, identity.email],
  );
  if (!memberResult.rows[0]) {
    return { ok: false, status: 403, error: "workspace_access_required" };
  }
  const mappingResult = await client.query<DbTargetRow & { mapped_by_clerk_user_id: string }>(
    `SELECT m.mapping_id AS "mappingId",m.workspace_slug AS "workspaceSlug",m.node_id AS "nodeId",
            m.enrolled_node_id,m.enrolled_key_id,m.owner_id AS "ownerId",m.key_id AS "keyId",
            m.key_fingerprint AS "keyFingerprint",m.role,m.platform,m.architecture,m.product_id AS "productId",
            m.catalogue_id AS "catalogueId",m.catalogue_package_id AS "cataloguePackageId",
            m.catalogue_version AS "catalogueVersion",m.catalogue_digest AS "catalogueDigest",
            m.catalogue_target_status,m.release_id AS "releaseId",m.component_id AS "componentId",
            m.component_version AS "componentVersion",m.artifact_digest AS "artifactDigest",
            m.manifest_digest AS "manifestDigest",m.mapped_by_clerk_user_id
     FROM white_label_installation_targets m
     WHERE m.workspace_slug=$1 AND m.node_id=$2 AND m.key_id=$3
     FOR UPDATE`,
    [slug, nodeId, keyId],
  );
  const mapping = mappingResult.rows[0];
  if (!mapping) {
    return { ok: false, status: 403, error: "receipt_target_not_mapped_to_authorized_workspace" };
  }

  const keyResult = mapping.enrolled_key_id
    ? await client.query<{
      key_id: string; node_id: string; owner_id: string | null; public_node_id: string | null;
      public_key_id: string | null; public_key_pem: string; algorithm: string; status: string; revoked_at: Date | string | null;
    }>(
      `SELECT key_id,node_id,owner_id,public_node_id,public_key_id,public_key_pem,algorithm,status,revoked_at
       FROM pi_telemetry_node_keys WHERE key_id=$1 AND node_id=$2 AND owner_id=$3 FOR UPDATE`,
      [mapping.enrolled_key_id, mapping.enrolled_node_id, mapping.ownerId],
    )
    : { rows: [] };
  const enrolledKey = keyResult.rows[0];
  const nodeResult = await client.query<{ node_id: string; owner_id: string | null }>(
    "SELECT node_id,owner_id FROM pi_telemetry_nodes WHERE node_id=$1 AND owner_id=$2 FOR UPDATE",
    [mapping.enrolled_node_id, mapping.ownerId],
  );
  const currentNode = nodeResult.rows[0];
  const capabilityResult = await client.query<{
    node_id: string; role: string; product_ids: unknown; retired: boolean;
  }>(
    `SELECT node_id,role,product_ids,retired FROM pi_fleet_capability_configs
     WHERE owner_id=$1 AND node_id=ANY($2::text[]) ORDER BY node_id FOR UPDATE`,
    [mapping.ownerId, [...new Set([mapping.enrolled_node_id, mapping.nodeId])]],
  );
  const mapperResult = await client.query<{ id: number }>(
    `SELECT id FROM white_label_workspace_members
     WHERE partner_slug=$1 AND clerk_user_id=$2 AND role='superuser' AND status='active'
     FOR UPDATE`,
    [slug, mapping.mapped_by_clerk_user_id],
  );
  const releaseResult = await client.query<{
    package_id: string; component_id: string; version: string;
    artifact_digest: string; manifest_digest: string;
  }>(
    `SELECT package_id,component_id,version,artifact_digest,manifest_digest
     FROM sovereign_dogfood_releases WHERE release_id=$1 FOR SHARE`,
    [mapping.releaseId],
  );
  const capability = capabilityResult.rows.length === 1 ? capabilityResult.rows[0] : null;
  const authorityRow: DbTargetRow & CurrentMappingAuthority = {
    ...mapping,
    current_key_id: enrolledKey?.key_id ?? null,
    current_node_id: enrolledKey?.node_id ?? null,
    current_public_node_id: enrolledKey?.public_node_id ?? null,
    current_public_key_id: enrolledKey?.public_key_id ?? null,
    current_key_algorithm: enrolledKey?.algorithm ?? null,
    current_key_status: enrolledKey?.status ?? null,
    current_key_revoked_at: enrolledKey?.revoked_at ?? null,
    current_key_owner_id: enrolledKey?.owner_id ?? null,
    current_public_key_pem: enrolledKey?.public_key_pem ?? null,
    current_node_owner_id: currentNode?.owner_id ?? null,
    current_role: capability?.role ?? null,
    current_product_ids: capability?.product_ids ?? null,
    current_retired: capability?.retired ?? null,
    current_capability_matches: capabilityResult.rows.length,
    mapper_is_active_superuser: mapperResult.rows.length === 1,
  };
  const authority = currentMappingAuthority(authorityRow, strings(partner.pi_nodes).includes(mapping.nodeId));
  if (!mapping.ownerId.startsWith("clerk:") || !enrolledKey || enrolledKey.owner_id !== mapping.ownerId
      || currentNode?.owner_id !== mapping.ownerId) {
    return { ok: false, status: 403, error: "receipt_target_owner_scope_mismatch" };
  }
  if (authority.status !== "active") {
    return {
      ok: false,
      status: 409,
      error: "installation_target_mapping_no_longer_authorized",
      reasons: authority.reasons,
    };
  }
  const catalogueState = currentCatalogueBinding(mapping);
  if (catalogueState.status !== "current") {
    return { ok: false, status: 409, error: "mapped_catalogue_binding_drift" };
  }
  const release = releaseResult.rows[0];
  if (!release || release.component_id !== mapping.componentId || release.version !== mapping.componentVersion) {
    return { ok: false, status: 409, error: "mapped_release_record_drift" };
  }
  let releaseBinding: ReturnType<typeof resolveSovereignReleaseBinding>;
  try {
    releaseBinding = resolveSovereignReleaseBinding(release.package_id, mapping.componentId, mapping.componentVersion);
    if (release.artifact_digest !== mapping.artifactDigest || release.manifest_digest !== mapping.manifestDigest
        || release.artifact_digest !== releaseBinding.artifactDigest || release.manifest_digest !== releaseBinding.manifestDigest) {
      return { ok: false, status: 409, error: "mapped_release_binding_drift" };
    }
  } catch {
    return { ok: false, status: 409, error: "mapped_release_binding_drift" };
  }
  return {
    ok: true,
    mapping,
    enrolledPublicKeyPem: enrolledKey.public_key_pem,
    allowedArtifactDigests: releaseBinding.sourceDescriptor.artifacts.map((artifact) => artifact.sha256),
    authority: { status: "active", reasons: authority.reasons },
    catalogueState,
  };
}

async function clerkIdentity(req: Request): Promise<ClerkIdentity | null> {
  let userId: string | null = null;
  try {
    const auth = getAuth(req);
    const claimId = auth.sessionClaims?.userId;
    userId = auth.userId || (typeof claimId === "string" ? claimId : null);
  } catch {
    return null;
  }
  if (!userId) return null;
  try {
    const user = await clerkClient.users.getUser(userId);
    const primary = user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId)
      ?? user.emailAddresses[0];
    if (primary?.verification?.status !== "verified" || !primary.emailAddress) return null;
    return { userId, email: primary.emailAddress.trim().toLowerCase() };
  } catch {
    return null;
  }
}

async function authorizeWorkspace(
  req: Request,
  res: Response,
  slug: string,
): Promise<WorkspaceAccess | null> {
  res.setHeader("Cache-Control", "private, no-store");
  const identity = await clerkIdentity(req);
  if (!identity) {
    res.status(401).json({ error: "authentication_required" });
    return null;
  }
  await whiteLabelRegistryReady;
  await whiteLabelCustomersReady;
  const workspaceResult = await pool.query<{
    slug: string; name: string; status: string; pi_nodes: unknown;
  }>(
    `SELECT slug,name,status,pi_nodes
     FROM white_label_partners
     WHERE slug=$1 AND status IN ('active','onboarding')`,
    [slug],
  );
  const workspace = workspaceResult.rows[0];
  if (!workspace) {
    res.status(404).json({ error: "workspace_not_found" });
    return null;
  }
  const membership = await pool.query<{ role: string; clerk_user_id: string | null }>(
    `SELECT role,clerk_user_id
     FROM white_label_workspace_members
     WHERE partner_slug=$1 AND status='active'
       AND (clerk_user_id=$2 OR (clerk_user_id IS NULL AND LOWER(email)=$3))
     ORDER BY CASE WHEN clerk_user_id=$2 THEN 0 ELSE 1 END
     LIMIT 1`,
    [slug, identity.userId, identity.email],
  );
  if (!membership.rows[0]) {
    res.status(403).json({ error: "workspace_access_required" });
    return null;
  }
  return {
    identity,
    role: membership.rows[0].role,
    membershipClerkUserId: membership.rows[0].clerk_user_id,
    workspace: { slug: workspace.slug, name: workspace.name, status: workspace.status, piNodes: strings(workspace.pi_nodes) },
  };
}

let receiptSchema: Promise<void> | undefined;
export function ensureWhiteLabelInstallationReceiptSchema(): Promise<void> {
  receiptSchema ??= Promise.all([
    whiteLabelRegistryReady,
    whiteLabelCustomersReady,
    ensurePiTelemetryTables(),
  ]).then(async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pi_fleet_capability_configs (
        owner_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        label TEXT NOT NULL,
        role TEXT NOT NULL,
        product_ids JSONB NOT NULL,
        revision BIGINT NOT NULL CHECK (revision > 0),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        retired BOOLEAN NOT NULL DEFAULT FALSE,
        PRIMARY KEY (owner_id,node_id),
        CHECK (jsonb_typeof(product_ids)='array')
      );
      CREATE TABLE IF NOT EXISTS white_label_installation_targets (
        mapping_id TEXT PRIMARY KEY,
        workspace_slug TEXT NOT NULL,
        node_id TEXT NOT NULL,
        enrolled_node_id TEXT NOT NULL,
        enrolled_key_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        key_id TEXT NOT NULL,
        key_fingerprint TEXT NOT NULL,
        role TEXT NOT NULL,
        platform TEXT NOT NULL,
        architecture TEXT NOT NULL,
        product_id TEXT NOT NULL,
        catalogue_id TEXT NOT NULL,
        catalogue_package_id TEXT NOT NULL,
        catalogue_version TEXT NOT NULL,
        catalogue_digest TEXT NOT NULL,
        catalogue_target_status TEXT NOT NULL DEFAULT 'unsupported'
          CHECK (catalogue_target_status IN ('supported','unsupported')),
        release_id TEXT NOT NULL,
        component_id TEXT NOT NULL,
        component_version TEXT NOT NULL,
        artifact_digest TEXT NOT NULL,
        manifest_digest TEXT NOT NULL,
        mapped_by_clerk_user_id TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(workspace_slug,node_id,key_id)
      );
      ALTER TABLE white_label_installation_targets
        ADD COLUMN IF NOT EXISTS catalogue_id TEXT NOT NULL DEFAULT 'gp.component-package-catalogue.v1';
      ALTER TABLE white_label_installation_targets
        ADD COLUMN IF NOT EXISTS catalogue_target_status TEXT NOT NULL DEFAULT 'unsupported';
      ALTER TABLE white_label_installation_targets
        ADD COLUMN IF NOT EXISTS enrolled_key_id TEXT;
      UPDATE white_label_installation_targets m
      SET enrolled_key_id=k.key_id
      FROM pi_telemetry_node_keys k
      WHERE m.enrolled_key_id IS NULL
        AND k.node_id=m.enrolled_node_id AND k.owner_id=m.owner_id
        AND COALESCE(k.public_node_id,k.node_id)=m.node_id
        AND COALESCE(k.public_key_id,k.key_id)=m.key_id;
      CREATE INDEX IF NOT EXISTS idx_wl_installation_targets_workspace
        ON white_label_installation_targets(workspace_slug,created_at DESC);
      CREATE TABLE IF NOT EXISTS white_label_installation_receipts (
        id BIGSERIAL PRIMARY KEY,
        workspace_slug TEXT NOT NULL,
        mapping_id TEXT NOT NULL REFERENCES white_label_installation_targets(mapping_id),
        receipt_id TEXT NOT NULL,
        receipt_hash TEXT NOT NULL,
        key_id TEXT NOT NULL,
        sequence BIGINT NOT NULL,
        issued_at TIMESTAMPTZ NOT NULL,
        installed_at TIMESTAMPTZ NOT NULL,
        received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        canonical_payload JSONB NOT NULL,
        signature TEXT NOT NULL,
        source_references JSONB NOT NULL,
        installed_artifact_digests JSONB NOT NULL,
        UNIQUE(workspace_slug,mapping_id,receipt_id),
        UNIQUE(workspace_slug,mapping_id,receipt_hash),
        UNIQUE(workspace_slug,mapping_id,sequence)
      );
      CREATE INDEX IF NOT EXISTS idx_wl_installation_receipts_feed
        ON white_label_installation_receipts(workspace_slug,received_at DESC);
    `);
  });
  return receiptSchema;
}

function invalidInput(res: Response, error: string): void {
  res.status(400).json({ error });
}

router.get("/white-label-workspaces/:slug/installation-target-options", async (req: Request, res: Response): Promise<void> => {
  const slug = firstParam(req.params.slug);
  try {
    const access = await authorizeWorkspace(req, res, slug);
    if (!access) return;
    if (access.role !== "superuser") {
      res.status(403).json({ error: "workspace_superuser_required" });
      return;
    }
    if (access.membershipClerkUserId !== access.identity.userId) {
      res.status(403).json({ error: "workspace_superuser_clerk_identity_required" });
      return;
    }
    await ensureWhiteLabelInstallationReceiptSchema();
    await ensureDogfoodingSchema();
    const ownerId = `clerk:${access.identity.userId}`;
    const enrolledResult = await pool.query<{
      public_node_id: string; public_key_id: string; role: string | null; product_ids: unknown;
      retired: boolean | null; capability_matches: number;
    }>(
      `SELECT COALESCE(k.public_node_id,k.node_id) AS public_node_id,
              COALESCE(k.public_key_id,k.key_id) AS public_key_id,
              c.role,c.product_ids,c.retired,c.capability_matches
       FROM pi_telemetry_node_keys k
       JOIN pi_telemetry_nodes n ON n.node_id=k.node_id AND n.owner_id=k.owner_id
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS capability_matches,
                (ARRAY_AGG(candidate.role))[1] AS role,
                (ARRAY_AGG(candidate.product_ids))[1] AS product_ids,
                (ARRAY_AGG(candidate.retired))[1] AS retired
         FROM (
           SELECT config.role,config.product_ids,config.retired
           FROM pi_fleet_capability_configs config
           WHERE config.owner_id=k.owner_id
             AND config.node_id IN (k.node_id,COALESCE(k.public_node_id,k.node_id))
           ORDER BY CASE WHEN config.node_id=k.node_id THEN 0 ELSE 1 END
           LIMIT 2
         ) candidate
       ) c ON TRUE
       WHERE k.owner_id=$1 AND k.status='active' AND k.revoked_at IS NULL AND k.algorithm='Ed25519'
         AND COALESCE(k.public_node_id,k.node_id)=ANY($2::text[])
       ORDER BY public_node_id,public_key_id
       LIMIT 200`,
      [ownerId, access.workspace.piNodes],
    );
    const targets = enrolledResult.rows.flatMap((row) => {
      const products = strings(row.product_ids);
      if (row.capability_matches !== 1 || row.retired || !row.role?.trim()
          || products.length !== 1 || new Set(products).size !== 1) return [];
      return [{
        nodeId: row.public_node_id,
        keyId: row.public_key_id,
        role: row.role.trim(),
        productId: products[0]!,
      }];
    });

    const releaseResult = await pool.query<{
      release_id: string; package_id: string; component_id: string | null; version: string | null;
      artifact_digest: string; manifest_digest: string; total_count: number;
    }>(
      `SELECT release_id,package_id,component_id,version,artifact_digest,manifest_digest,
              COUNT(*) OVER()::int AS total_count
       FROM sovereign_dogfood_releases
       ORDER BY created_at DESC,release_id
       LIMIT 100`,
    );
    const releases = await Promise.all(releaseResult.rows.map(async (row) => {
      const component = row.component_id
        ? sovereignPackageManifest.components.find((entry) => entry.id === row.component_id)
        : undefined;
      if (!row.component_id || !component || !row.version || component.version !== row.version) {
        return {
          row,
          component: null,
          bindingStatus: "unsupported" as const,
          qualificationStatus: "UNSUPPORTED",
          qualificationReasons: ["Release component/version is not present in the canonical package manifest."],
          mappingEligible: false,
        };
      }
      try {
        const binding = resolveSovereignReleaseBinding(row.package_id, row.component_id, row.version);
        if (row.artifact_digest !== binding.artifactDigest || row.manifest_digest !== binding.manifestDigest) {
          return {
            row,
            component,
            bindingStatus: "unsupported" as const,
            qualificationStatus: "UNSUPPORTED",
            qualificationReasons: ["Stored release artifact/manifest digests drift from the canonical release binding."],
            mappingEligible: false,
          };
        }
        let qualification: { status: string; reasons: string[] };
        try {
          qualification = await evaluateInstallationRelease(row.release_id);
        } catch {
          qualification = { status: "UNAVAILABLE", reasons: ["Release qualification could not be evaluated."] };
        }
        return {
          row,
          component,
          bindingStatus: "current" as const,
          qualificationStatus: qualification.status,
          qualificationReasons: qualification.reasons,
          mappingEligible: true,
        };
      } catch {
        return {
          row,
          component,
          bindingStatus: "unsupported" as const,
          qualificationStatus: "UNSUPPORTED",
          qualificationReasons: ["Canonical release binding could not be resolved."],
          mappingEligible: false,
        };
      }
    }));
    const choices: Array<{
      cataloguePackageId: string; releaseId: string; componentId: string; componentVersion: string;
      platform: string; architecture: string; catalogueTargetSupport: "supported" | "unsupported";
      qualificationStatus: string; qualificationReasons: string[];
    }> = [];
    for (const qualified of releases) {
      if (!qualified?.component || !qualified.mappingEligible) continue;
      for (const packageEntry of catalogue.packages) {
        for (const platform of qualified.component.platforms) {
          for (const architecture of qualified.component.architecture) {
            choices.push({
              cataloguePackageId: packageEntry.id,
              releaseId: qualified.row.release_id,
              componentId: qualified.component.id,
              componentVersion: qualified.component.version,
              platform,
              architecture,
              catalogueTargetSupport: packageEntry.targets.some((target) =>
                target.platform === platform && target.architecture === architecture,
              ) ? "supported" : "unsupported",
              qualificationStatus: qualified.qualificationStatus,
              qualificationReasons: qualified.qualificationReasons,
            });
          }
        }
      }
    }
    res.json({
      workspace: { slug, name: access.workspace.name },
      targets,
      releases: releases.map(({ row, bindingStatus, qualificationStatus, qualificationReasons, mappingEligible }) => ({
        releaseId: row.release_id,
        componentId: row.component_id,
        componentVersion: row.version,
        bindingStatus,
        qualificationStatus,
        qualificationReasons,
        mappingEligible,
      })),
      choices: choices.slice(0, 500),
      choicesTruncated: choices.length > 500,
      releasesTruncated: releaseResult.rows.length > 0
        && releaseResult.rows[0]!.total_count > releaseResult.rows.length,
      source: "active workspace-assigned Ed25519 enrollment, owner-scoped fleet capability, canonical catalogue, and server-recorded release bindings with explicit qualification status",
    });
  } catch (error) {
    logError(req, error, "white-label installation target options unavailable");
    res.status(503).json({ error: "installation_target_options_unavailable" });
  }
});

router.post("/white-label-workspaces/:slug/installation-targets", async (req: Request, res: Response): Promise<void> => {
  const slug = firstParam(req.params.slug);
  try {
    const access = await authorizeWorkspace(req, res, slug);
    if (!access) return;
    if (access.role !== "superuser") {
      res.status(403).json({ error: "workspace_superuser_required" });
      return;
    }
    if (access.membershipClerkUserId !== access.identity.userId) {
      res.status(403).json({ error: "workspace_superuser_clerk_identity_required" });
      return;
    }
    await ensureWhiteLabelInstallationReceiptSchema();
    const body = req.body;
    const allowedFields = new Set([
      "nodeId", "keyId", "platform", "architecture", "cataloguePackageId", "componentId", "componentVersion", "releaseId",
    ]);
    if (!isRecord(body) || Object.keys(body).some((field) => !allowedFields.has(field))
        || Object.keys(body).length !== allowedFields.size
        || !["nodeId", "keyId", "platform", "architecture", "cataloguePackageId", "componentId", "componentVersion", "releaseId"]
          .every((field) => typeof body[field] === "string" && (body[field] as string).trim())) {
      invalidInput(res, "invalid_installation_target_mapping");
      return;
    }
    if (Buffer.byteLength(JSON.stringify(body), "utf8") > 4096) {
      invalidInput(res, "installation_target_mapping_too_large");
      return;
    }
    const nodeId = String(body.nodeId).trim();
    const keyId = String(body.keyId).trim();
    const platform = String(body.platform).trim();
    const architecture = String(body.architecture).trim();
    const cataloguePackageId = String(body.cataloguePackageId).trim();
    const componentId = String(body.componentId).trim();
    const componentVersion = String(body.componentVersion).trim();
    const releaseId = String(body.releaseId).trim();
    if (!/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId) || !/^[A-Za-z0-9._:-]{4,136}$/.test(keyId)) {
      invalidInput(res, "invalid_enrolled_target_identity");
      return;
    }
    if (!access.workspace.piNodes.includes(nodeId)) {
      res.status(409).json({ error: "target_not_assigned_in_white_label_registry" });
      return;
    }
    const ownerId = `clerk:${access.identity.userId}`;
    const targetResult = await pool.query<{
      key_id: string; enrolled_node_id: string; public_node_id: string | null; public_key_id: string | null;
      owner_id: string | null; node_owner_id: string | null; public_key_pem: string; algorithm: string; key_status: string;
      role: string | null; product_ids: unknown; retired: boolean | null; capability_matches: number;
    }>(
      `SELECT k.key_id,k.node_id AS enrolled_node_id,k.public_node_id,k.public_key_id,
              k.owner_id,n.owner_id AS node_owner_id,k.public_key_pem,k.algorithm,k.status AS key_status,
              c.role,c.product_ids,c.retired,c.capability_matches
       FROM pi_telemetry_node_keys k
       JOIN pi_telemetry_nodes n ON n.node_id=k.node_id AND n.owner_id=k.owner_id
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS capability_matches,
                (ARRAY_AGG(candidate.role))[1] AS role,
                (ARRAY_AGG(candidate.product_ids))[1] AS product_ids,
                (ARRAY_AGG(candidate.retired))[1] AS retired
         FROM (
           SELECT config.role,config.product_ids,config.retired
           FROM pi_fleet_capability_configs config
           WHERE config.owner_id=k.owner_id
             AND config.node_id IN (k.node_id,COALESCE(k.public_node_id,k.node_id))
           ORDER BY CASE WHEN config.node_id=k.node_id THEN 0 ELSE 1 END
           LIMIT 2
         ) candidate
       ) c ON TRUE
       WHERE k.status='active' AND k.revoked_at IS NULL AND k.algorithm='Ed25519'
         AND k.owner_id=$1
         AND (k.public_node_id=$2 OR (k.public_node_id IS NULL AND k.node_id=$2))
         AND (k.public_key_id=$3 OR (k.public_key_id IS NULL AND k.key_id=$3))
       LIMIT 2`,
      [ownerId, nodeId, keyId],
    );
    const enrolled = targetResult.rows[0];
    const mappedNodeId = enrolled?.public_node_id ?? enrolled?.enrolled_node_id;
    const mappedKeyId = enrolled?.public_key_id ?? enrolled?.key_id;
     if (!enrolled || targetResult.rows.length !== 1 || enrolled.owner_id !== ownerId || enrolled.node_owner_id !== ownerId
         || enrolled.capability_matches !== 1
        || mappedNodeId !== nodeId || mappedKeyId !== keyId || enrolled.key_status !== "active" || enrolled.retired) {
      res.status(409).json({ error: "active_owner_scoped_enrollment_and_capability_mapping_required" });
      return;
    }
    const productIds = strings(enrolled.product_ids);
    if (!enrolled.role?.trim() || productIds.length !== 1 || new Set(productIds).size !== 1) {
      res.status(409).json({ error: "target_requires_one_server_owned_role_and_product_assignment" });
      return;
    }
    const packageEntry = catalogue.packages.find((entry) => entry.id === cataloguePackageId);
    const packageTarget = packageEntry?.targets.find((target) => target.platform === platform && target.architecture === architecture);
    const component = sovereignPackageManifest.components.find((entry) => entry.id === componentId);
    if (!packageEntry || !component
        || component.version !== componentVersion
        || !component.platforms.includes(platform)
        || !component.architecture.includes(architecture)) {
      res.status(409).json({ error: "unsupported_canonical_catalogue_or_release_target" });
      return;
    }
    await ensureDogfoodingSchema();
    const releaseRow = await pool.query<{
      release_id: string; package_id: string; component_id: string; version: string;
      artifact_digest: string; manifest_digest: string;
    }>(
      `SELECT release_id,package_id,component_id,version,artifact_digest,manifest_digest
       FROM sovereign_dogfood_releases WHERE release_id=$1`,
      [releaseId],
    );
    const release = releaseRow.rows[0];
    if (!release || release.component_id !== componentId || release.version !== componentVersion) {
      res.status(409).json({ error: "canonical_release_qualification_record_required" });
      return;
    }
    const binding = resolveSovereignReleaseBinding(release.package_id, componentId, componentVersion);
    if (release.artifact_digest !== binding.artifactDigest || release.manifest_digest !== binding.manifestDigest) {
      res.status(409).json({ error: "canonical_release_binding_drift" });
      return;
    }
    const keyFingerprint = installationReceiptFingerprint(enrolled.public_key_pem);
    const mappingId = randomUUID();
    const inserted = await pool.query(
      `INSERT INTO white_label_installation_targets
       (mapping_id,workspace_slug,node_id,enrolled_node_id,enrolled_key_id,owner_id,key_id,key_fingerprint,role,platform,architecture,
        product_id,catalogue_id,catalogue_package_id,catalogue_version,catalogue_digest,catalogue_target_status,release_id,component_id,component_version,
        artifact_digest,manifest_digest,mapped_by_clerk_user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       ON CONFLICT(workspace_slug,node_id,key_id) DO NOTHING
       RETURNING mapping_id`,
      [
         mappingId, slug, nodeId, enrolled.enrolled_node_id, enrolled.key_id, ownerId, keyId, keyFingerprint, enrolled.role.trim(),
        platform, architecture, productIds[0], catalogue.schema, cataloguePackageId, packageEntry.version, catalogueDigest,
        packageTarget ? "supported" : "unsupported", releaseId, componentId, componentVersion,
        binding.artifactDigest, binding.manifestDigest, access.identity.userId,
      ],
    );
    if (!inserted.rows.length) {
      res.status(409).json({ error: "installation_target_mapping_already_exists" });
      return;
    }
    const qualification = await evaluateInstallationRelease(releaseId);
    res.status(201).json({
      target: {
        mappingId, nodeId, role: enrolled.role.trim(), platform, architecture, productId: productIds[0],
        catalogue: { id: catalogue.schema, packageId: cataloguePackageId, version: packageEntry.version, digest: catalogueDigest },
        catalogueTargetSupport: packageTarget ? "supported" : "unsupported",
        release: { releaseId, componentId, version: componentVersion, artifactDigest: binding.artifactDigest, manifestDigest: binding.manifestDigest },
        issuer: { keyId, fingerprint: keyFingerprint, source: "active pi_telemetry_node_keys enrollment" },
        mappingSource: "white_label_partners.pi_nodes + Clerk workspace superuser + owner-scoped Pi enrollment and capability configuration",
        productReleaseAssociation: "Workspace-superuser mapping assertion from the enrolled fleet product to the selected canonical catalogue package and release; not product attestation.",
        architectureMeaning: "Workspace-superuser mapping assertion; not hardware attestation.",
        releaseQualification: qualification,
        nativeReadiness: {
          status: "NOT_RELEASE_READY",
          reason: "Native signing, notarization, and physical-target qualification are not established by a receipt signature or package-source verification.",
        },
      },
    });
  } catch (error) {
    logError(req, error, "white-label installation target mapping failed");
    res.status(503).json({ error: "installation_target_mapping_unavailable" });
  }
});

router.get("/white-label-workspaces/:slug/installation-receipts", async (req: Request, res: Response): Promise<void> => {
  const slug = firstParam(req.params.slug);
  try {
    const access = await authorizeWorkspace(req, res, slug);
    if (!access) return;
    await ensureWhiteLabelInstallationReceiptSchema();
    const targets = await pool.query<DbTargetRow & CurrentMappingAuthority>(
       `SELECT m.mapping_id AS "mappingId",m.workspace_slug AS "workspaceSlug",m.node_id AS "nodeId",
               m.enrolled_node_id,m.enrolled_key_id,
              m.owner_id AS "ownerId",m.key_id AS "keyId",m.key_fingerprint AS "keyFingerprint",
              m.role,m.platform,m.architecture,m.product_id AS "productId",
              m.catalogue_id AS "catalogueId",
              m.catalogue_package_id AS "cataloguePackageId",m.catalogue_version AS "catalogueVersion",
              m.catalogue_digest AS "catalogueDigest",m.catalogue_target_status,m.created_at,
              m.release_id AS "releaseId",
              m.component_id AS "componentId",m.component_version AS "componentVersion",
              m.artifact_digest AS "artifactDigest",m.manifest_digest AS "manifestDigest",
              k.key_id AS current_key_id,k.node_id AS current_node_id,
              k.public_node_id AS current_public_node_id,k.public_key_id AS current_public_key_id,
              k.algorithm AS current_key_algorithm,k.status AS current_key_status,k.revoked_at AS current_key_revoked_at,
              k.owner_id AS current_key_owner_id,k.public_key_pem AS current_public_key_pem,
              n.owner_id AS current_node_owner_id,c.role AS current_role,c.product_ids AS current_product_ids,
              c.retired AS current_retired,c.capability_matches AS current_capability_matches,
              EXISTS (
                SELECT 1 FROM white_label_workspace_members mapper
                WHERE mapper.partner_slug=m.workspace_slug
                  AND mapper.clerk_user_id=m.mapped_by_clerk_user_id
                  AND mapper.status='active' AND mapper.role='superuser'
              ) AS mapper_is_active_superuser
       FROM white_label_installation_targets m
       LEFT JOIN pi_telemetry_node_keys k
         ON k.key_id=m.enrolled_key_id AND k.node_id=m.enrolled_node_id AND k.owner_id=m.owner_id
       LEFT JOIN pi_telemetry_nodes n
         ON n.node_id=m.enrolled_node_id AND n.owner_id=m.owner_id
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS capability_matches,
                (ARRAY_AGG(candidate.role))[1] AS role,
                (ARRAY_AGG(candidate.product_ids))[1] AS product_ids,
                (ARRAY_AGG(candidate.retired))[1] AS retired
         FROM (
           SELECT config.role,config.product_ids,config.retired
           FROM pi_fleet_capability_configs config
           WHERE config.owner_id=m.owner_id
             AND config.node_id IN (m.enrolled_node_id,m.node_id)
           ORDER BY CASE WHEN config.node_id=m.enrolled_node_id THEN 0 ELSE 1 END
           LIMIT 2
         ) candidate
       ) c ON TRUE
       WHERE m.workspace_slug=$1
       ORDER BY m.created_at DESC`,
      [slug],
    );
    const receipts = await pool.query<DbReceiptRow>(
      `SELECT r.receipt_id,r.mapping_id,r.receipt_hash,r.key_id,r.sequence,r.issued_at,r.installed_at,r.received_at,
              r.canonical_payload,r.signature,r.source_references,r.installed_artifact_digests
       FROM white_label_installation_receipts r
       JOIN white_label_installation_targets m ON m.mapping_id=r.mapping_id AND m.workspace_slug=r.workspace_slug
       WHERE r.workspace_slug=$1
       ORDER BY r.received_at DESC
       LIMIT 100`,
      [slug],
    );
    const releasePromises = new Map<string, ReturnType<typeof evaluateInstallationRelease>>();
    for (const target of targets.rows) {
      if (!releasePromises.has(target.releaseId)) {
        releasePromises.set(target.releaseId, evaluateInstallationRelease(target.releaseId));
      }
    }
    const releases = new Map<string, Awaited<ReturnType<typeof evaluateInstallationRelease>>>();
    await Promise.all([...releasePromises].map(async ([releaseId, promise]) => {
      releases.set(releaseId, await promise);
    }));
    const generatedAt = new Date();
    const targetById = new Map<string, DbTargetRow>(
      targets.rows.map((target) => [target.mappingId, target] as const),
    );
    const catalogueByTarget = new Map<string, ReturnType<typeof currentCatalogueBinding>>(
      targets.rows.map((target) => [target.mappingId, currentCatalogueBinding(target)] as const),
    );
    const authorityByTarget = new Map<string, ReturnType<typeof currentMappingAuthority>>(
      targets.rows.map((target) => [
        target.mappingId,
        currentMappingAuthority(target, access.workspace.piNodes.includes(target.nodeId)),
      ] as const),
    );
    const receiptFeed = receipts.rows.map((row) => {
      const target = targetById.get(row.mapping_id);
      const catalogueState = catalogueByTarget.get(row.mapping_id);
      const authority = authorityByTarget.get(row.mapping_id);
      const issuedAt = new Date(row.issued_at);
      const installedAt = new Date(row.installed_at);
      const ageSeconds = Math.max(
        0,
        Math.floor((generatedAt.getTime() - issuedAt.getTime()) / 1000),
        Math.floor((generatedAt.getTime() - installedAt.getTime()) / 1000),
      );
      const freshness = ageSeconds * 1000 <= 24 * 60 * 60 * 1000 ? "fresh" : "stale";
      return {
        receiptId: row.receipt_id,
        target: target ? {
          mappingId: target.mappingId, nodeId: target.nodeId, role: target.role, platform: target.platform,
          architecture: target.architecture, productId: target.productId,
        } : null,
        sequence: Number(row.sequence),
        issuedAt: issuedAt.toISOString(),
        installedAt: installedAt.toISOString(),
        receivedAt: new Date(row.received_at).toISOString(),
        receiptHash: row.receipt_hash,
        signature: {
          status: "verified-at-ingest",
          keyId: row.key_id,
          currentKeyStatus: authority?.status === "active" ? "active-pinned" : "unsupported",
        },
        freshness: { status: freshness, ageSeconds },
        status: installationClaimStatus({
          freshness,
          mappingStatus: authority?.status ?? "unsupported",
          catalogueBindingStatus: catalogueState?.status ?? "drifted",
          catalogueTargetSupport: catalogueState?.targetSupport ?? "unsupported",
        }),
        sourceReferences: row.source_references,
        installedArtifactDigests: row.installed_artifact_digests,
        claimedResult: "installation-metadata-assertion",
        releaseQualification: target ? releases.get(target.releaseId) : { status: "UNAVAILABLE", reasons: ["Mapped release target no longer exists."] },
        nativeReadiness: {
          status: "NOT_RELEASE_READY",
          reason: "A signed installation claim is not native signing, notarization, or physical-target qualification.",
        },
      };
    });
    res.setHeader("Cache-Control", "private, no-store");
    res.json({
      format: "gp.white-label-installation-receipt-feed/v1",
      workspace: { slug: access.workspace.slug, name: access.workspace.name },
      generatedAt: generatedAt.toISOString(),
      freshnessSeconds: 86_400,
      feedStatus: targets.rows.length ? "available" : "mapping-required",
      mappingRequirement: targets.rows.length ? null : "No target mapping exists. Assign an enrolled target through the workspace-superuser endpoint after the registry, owner scope, enrollment, capability, catalogue and release checks pass.",
      targets: targets.rows.map((target) => ({
        mappingId: target.mappingId,
        nodeId: target.nodeId,
        role: target.role,
        platform: target.platform,
        architecture: target.architecture,
        productId: target.productId,
        catalogue: { id: target.catalogueId, packageId: target.cataloguePackageId, version: target.catalogueVersion, digest: target.catalogueDigest },
        catalogueTargetSupport: catalogueByTarget.get(target.mappingId)?.targetSupport ?? "unsupported",
        catalogueBindingStatus: catalogueByTarget.get(target.mappingId)?.status ?? "drifted",
        release: {
          releaseId: target.releaseId,
          componentId: target.componentId,
          version: target.componentVersion,
          artifactDigest: target.artifactDigest,
          manifestDigest: target.manifestDigest,
          qualification: releases.get(target.releaseId) ?? { status: "UNAVAILABLE", reasons: ["Release qualification could not be evaluated."] },
        },
        issuer: {
          keyId: target.keyId,
          fingerprint: target.keyFingerprint,
          enrollmentStatus: authorityByTarget.get(target.mappingId)?.status === "active"
            ? "active-pinned"
            : "unsupported",
        },
        mappingStatus: authorityByTarget.get(target.mappingId)?.status ?? "unsupported",
        mappingStatusReasons: authorityByTarget.get(target.mappingId)?.reasons ?? ["Current mapping authority is unavailable."],
        mappingAuthority: "Server-persisted white-label registry assignment and owner-scoped enrolled-key mapping; product/release association and architecture are workspace-superuser assertions, not product or hardware attestation.",
        nativeReadiness: {
          status: "NOT_RELEASE_READY",
          reason: "Native signing, notarization, and physical-target qualification remain separate release gates.",
        },
      })),
      receipts: receiptFeed,
      limitations: [
        "A verified signature proves that the mapped enrolled key signed these exact canonical metadata claims; it does not independently prove physical installation, device location, hardware identity, or running state.",
        "The existing native release gate remains NOT_RELEASE_READY. Receipt acceptance cannot upgrade installer signing, notarization, or physical-target qualification.",
        "Only installation metadata and digest references are retained; customer installers are never downloaded or executed by this API.",
      ],
    });
  } catch (error) {
    logError(req, error, "white-label installation receipt feed unavailable");
    res.status(503).json({ error: "installation_receipt_feed_unavailable" });
  }
});

router.post("/white-label-workspaces/:slug/installation-receipts", receiptLimiter, async (req: Request, res: Response): Promise<void> => {
  const slug = firstParam(req.params.slug);
  let client: DbClient | null = null;
  let transactionStarted = false;
  try {
    const access = await authorizeWorkspace(req, res, slug);
    if (!access) return;
    const rawLength = Number(req.headers["content-length"]);
    if ((Number.isFinite(rawLength) && rawLength > MAX_RECEIPT_BYTES)
        || Buffer.byteLength(JSON.stringify(req.body ?? {}), "utf8") > MAX_RECEIPT_BYTES) {
      res.status(413).json({ error: "installation_receipt_too_large" });
      return;
    }
    await ensureWhiteLabelInstallationReceiptSchema();
    const receiptValue = req.body;
    if (!isRecord(receiptValue) || !isRecord(receiptValue.target)) {
      res.status(400).json({ error: "invalid_receipt_envelope" });
      return;
    }
    const receiptNodeId = receiptValue.target.nodeId;
    const receiptKeyId = receiptValue.keyId;
    if (typeof receiptNodeId !== "string" || typeof receiptKeyId !== "string") {
      res.status(400).json({ error: "receipt_target_identity_required" });
      return;
    }
    client = await pool.connect();
    await client.query("BEGIN");
    transactionStarted = true;
    const locked = await lockAndRevalidateReceiptTarget({
      client,
      slug,
      identity: access.identity,
      nodeId: receiptNodeId,
      keyId: receiptKeyId,
    });
    if (!locked.ok) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      res.status(locked.status).json({
        error: locked.error,
        ...(locked.reasons ? { reasons: locked.reasons } : {}),
      });
      return;
    }
    const { mapping, enrolledPublicKeyPem, allowedArtifactDigests, authority, catalogueState } = locked;
    const binding: InstallationTargetBinding = {
      mappingId: mapping.mappingId,
      workspaceSlug: mapping.workspaceSlug,
      nodeId: mapping.nodeId,
      ownerId: mapping.ownerId,
      keyId: mapping.keyId,
      keyFingerprint: mapping.keyFingerprint,
      role: mapping.role,
      platform: mapping.platform,
      architecture: mapping.architecture,
      productId: mapping.productId,
      catalogueId: mapping.catalogueId,
      cataloguePackageId: mapping.cataloguePackageId,
      catalogueVersion: mapping.catalogueVersion,
      catalogueDigest: mapping.catalogueDigest,
      releaseId: mapping.releaseId,
      componentId: mapping.componentId,
      componentVersion: mapping.componentVersion,
      artifactDigest: mapping.artifactDigest,
      manifestDigest: mapping.manifestDigest,
    };
    const checked = verifyInstallationReceipt({
      value: receiptValue,
      binding,
      enrolledPublicKeyPem,
      allowedArtifactDigests,
    });
    if (checked.ok === false) {
      await client.query("ROLLBACK");
      transactionStarted = false;
      res.status(422).json({ error: checked.error });
      return;
    }
    const existing = await client.query<{ receipt_hash: string; id: number }>(
      `SELECT id,receipt_hash FROM white_label_installation_receipts
       WHERE workspace_slug=$1 AND mapping_id=$2 AND receipt_id=$3`,
      [slug, mapping.mappingId, checked.receipt.receiptId],
    );
    if (existing.rows.length) {
      const duplicateDecision = installationReceiptReplayDecision({
        existingReceiptHash: existing.rows[0]!.receipt_hash,
        receiptHash: checked.receiptHash,
        sequence: checked.receipt.sequence,
        lastSequence: checked.receipt.sequence,
      });
      if (duplicateDecision !== "idempotent") {
        await client.query("ROLLBACK");
        transactionStarted = false;
        res.status(409).json({ error: "receipt_id_replay_conflict" });
        return;
      }
      await client.query("COMMIT");
      transactionStarted = false;
      res.setHeader("Cache-Control", "private, no-store");
      res.status(200).json({
        accepted: true, idempotent: true, receiptId: checked.receipt.receiptId,
        receiptHash: checked.receiptHash, signatureStatus: "verified",
        freshness: checked.freshness, nativeReadiness: "NOT_RELEASE_READY",
      });
      return;
    }
    const last = await client.query<{ sequence: string | number | null }>(
      `SELECT MAX(sequence) AS sequence FROM white_label_installation_receipts
       WHERE workspace_slug=$1 AND mapping_id=$2`,
      [slug, mapping.mappingId],
    );
    const previousSequence = last.rows[0]?.sequence == null ? 0 : Number(last.rows[0].sequence);
    const sequenceDecision = installationReceiptReplayDecision({
      existingReceiptHash: null,
      receiptHash: checked.receiptHash,
      sequence: checked.receipt.sequence,
      lastSequence: previousSequence,
    });
    if (sequenceDecision !== "accept") {
      await client.query("ROLLBACK");
      transactionStarted = false;
      res.status(409).json({ error: "installation_receipt_sequence_replayed" });
      return;
    }
    await client.query(
      `INSERT INTO white_label_installation_receipts
       (workspace_slug,mapping_id,receipt_id,receipt_hash,key_id,sequence,issued_at,installed_at,
        canonical_payload,signature,source_references,installed_artifact_digests)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11::jsonb,$12::jsonb)`,
      [
        slug, mapping.mappingId, checked.receipt.receiptId, checked.receiptHash, checked.receipt.keyId,
        checked.receipt.sequence, checked.receipt.issuedAt, checked.receipt.installedAt,
        JSON.stringify(JSON.parse(checked.canonicalPayload)), checked.receipt.signature,
        JSON.stringify(checked.receipt.sourceReferences), JSON.stringify(checked.receipt.installedArtifactDigests),
      ],
    );
    await client.query("COMMIT");
    transactionStarted = false;
    const qualification = await evaluateInstallationRelease(mapping.releaseId);
    res.setHeader("Cache-Control", "private, no-store");
    res.status(201).json({
      accepted: true,
      idempotent: false,
      receiptId: checked.receipt.receiptId,
      receiptHash: checked.receiptHash,
      signatureStatus: "verified",
      freshness: checked.freshness,
      ageSeconds: checked.ageSeconds,
      status: installationClaimStatus({
        freshness: checked.freshness,
        mappingStatus: authority.status,
        catalogueBindingStatus: catalogueState.status,
        catalogueTargetSupport: catalogueState.targetSupport,
      }),
      sourceReferences: checked.receipt.sourceReferences,
      releaseQualification: qualification,
      nativeReadiness: "NOT_RELEASE_READY",
      readinessReason: "Receipt signature/hash do not establish native signing, notarization, or physical-target qualification.",
    });
  } catch (error) {
    if (client && transactionStarted) {
      try { await client.query("ROLLBACK"); } catch { /* retain original failure */ }
    }
    if ((error as { code?: string }).code === "23505") {
      res.status(409).json({ error: "installation_receipt_replayed" });
      return;
    }
    logError(req, error, "white-label installation receipt ingest failed");
    res.status(503).json({ error: "installation_receipt_ingest_unavailable" });
  } finally {
    client?.release();
  }
});

export default router;