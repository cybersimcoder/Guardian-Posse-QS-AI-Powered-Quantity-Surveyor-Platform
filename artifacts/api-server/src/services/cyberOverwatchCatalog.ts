// Keep this import statically visible to esbuild: the production API must
// carry the exact shared implementation, not resolve a workspace package
// through createRequire after deployment.
import cyberOverwatch from "@workspace/cyber-overwatch";

/**
 * Return the package's canonical catalog unchanged. Its SHA-256 is an
 * integrity checksum, not a signature or proof of node identity.
 */
export function getCatalog(): typeof cyberOverwatch.CATALOG {
  const catalog = cyberOverwatch.CATALOG;
  if (!cyberOverwatch.verifyCatalogIntegrity(catalog)) {
    throw new Error("Cyber Overwatch shared catalog integrity check failed");
  }
  return catalog;
}

export function executeReadOnlySkill(
  skillId: string,
): ReturnType<typeof cyberOverwatch.executeReadOnlySkill> {
  return cyberOverwatch.executeReadOnlySkill(skillId);
}

export function getResponseReadiness(): ReturnType<typeof cyberOverwatch.getResponseReadiness> {
  return cyberOverwatch.getResponseReadiness();
}

/**
 * A deliberately small, static public envelope. It contains catalog
 * descriptions and bounded provenance only; host observations, credentials,
 * and model-derived claims are never added here.
 */
export function getPublicCatalogEnvelope() {
  const catalog = getCatalog();
  return {
    catalog,
    knowledgeContext: {
      provenance: {
        packageName: "@workspace/cyber-overwatch",
        schemaVersion: catalog.schemaVersion,
        version: catalog.version,
        checksumAlgorithm: catalog.checksumAlgorithm,
        checksum: catalog.checksum,
        checksumIsSignature: false,
      },
      publicDescriptions: catalog.skills.slice(0, 16).map((skill) => ({
        id: skill.id,
        category: skill.category,
        access: skill.access,
        description: skill.description.slice(0, 240),
        platforms: skill.platforms.slice(0, 8),
        executionStatus: skill.executionStatus,
      })),
      cloudC2: {
        status: "unknown",
        reason: "No verified signed node record was supplied; cloud C2 state and model stages are not inferred.",
      },
    },
  };
}