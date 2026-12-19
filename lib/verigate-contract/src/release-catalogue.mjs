/**
 * Shared validator for the versioned GPJacob Desktop + Reporting Hub release catalogue.
 * Catalogue metadata never grants execution, installation, or signing authority.
 */

const ALLOWED_PLATFORMS = new Set(["windows", "macos", "linux"]);
const ALLOWED_OS = new Set(["win32", "darwin", "linux"]);
const ALLOWED_ARCH = new Set(["x64", "arm64"]);
const ALLOWED_AVAILABILITY = new Set([
  "released",
  "candidate_guidance",
  "source_packaging_path",
  "source_installer_tools",
  "source_preparation_only",
  "source_setup_only",
]);
const HEX_64 = /^[a-f0-9]{64}$/;

export function validateReleaseCatalogue(catalogue) {
  const fail = (reason) => {
    throw new Error(`Invalid GPJacob release catalogue: ${reason}`);
  };
  if (!catalogue || typeof catalogue !== "object") fail("missing catalogue object");
  if (catalogue.schema !== "gp.gpjacob.release-catalogue.v1") fail("unsupported schema");
  if (catalogue.product !== "GPJacob") fail("unexpected product identity");
  if (!Array.isArray(catalogue.agentChoices) ||
      JSON.stringify([...catalogue.agentChoices].sort()) !== JSON.stringify(["gp", "jacob", "jill"])) {
    fail("agentChoices must contain gp, jacob, and jill");
  }
  if (typeof catalogue.releaseId !== "string" || !catalogue.releaseId.trim()) fail("missing releaseId");
  if (typeof catalogue.desktopRelease !== "string" || !catalogue.desktopRelease.trim()) fail("missing desktopRelease");
  if (typeof catalogue.authority !== "string" || !catalogue.authority.trim()) fail("missing authority boundary");

  const roles = catalogue.roles;
  if (!roles || typeof roles !== "object") fail("missing roles");
  for (const roleKey of ["jacob-desktop", "gpjacob-hub"]) {
    const role = roles[roleKey];
    if (!role || role.id !== roleKey) fail(`missing role ${roleKey}`);
    if (typeof role.name !== "string" || !role.name.trim()) fail(`missing name for ${roleKey}`);
    if (typeof role.summary !== "string" || !role.summary.trim()) fail(`missing summary for ${roleKey}`);
    if (!Array.isArray(role.platforms) || role.platforms.length !== 3) {
      fail(`${roleKey} must declare windows, macos, and linux entries`);
    }
    const seen = new Set();
    for (const entry of role.platforms) {
      if (!entry || typeof entry !== "object") fail(`invalid platform entry in ${roleKey}`);
      if (!ALLOWED_PLATFORMS.has(entry.id) || seen.has(entry.id)) fail(`invalid or duplicate platform ${entry.id}`);
      seen.add(entry.id);
      if (!ALLOWED_OS.has(entry.os)) fail(`invalid os ${entry.os}`);
      if ((entry.id === "windows" && entry.os !== "win32") ||
          (entry.id === "macos" && entry.os !== "darwin") ||
          (entry.id === "linux" && entry.os !== "linux")) {
        fail(`mismatched platform/os pair ${entry.id}/${entry.os}`);
      }
      if (!Array.isArray(entry.architectures) || !entry.architectures.length ||
          !entry.architectures.every((arch) => ALLOWED_ARCH.has(arch))) {
        fail(`invalid architectures for ${roleKey}/${entry.id}`);
      }
      if (typeof entry.version !== "string" || !entry.version.trim()) fail(`missing version for ${roleKey}/${entry.id}`);
      if (typeof entry.sourceIdentity !== "string" || !entry.sourceIdentity.trim()) {
        fail(`missing sourceIdentity for ${roleKey}/${entry.id}`);
      }
      if (/field\s*toolkit/i.test(`${entry.sourceIdentity} ${entry.label} ${entry.deliveryType}`)) {
        fail(`legacy Field Toolkit artifact cannot appear in GPJacob catalogue (${roleKey}/${entry.id})`);
      }
      if (!ALLOWED_AVAILABILITY.has(entry.availability)) {
        fail(`invalid availability ${entry.availability} for ${roleKey}/${entry.id}`);
      }
      if (typeof entry.setupPath !== "string" || !entry.setupPath.startsWith("/")) {
        fail(`invalid setupPath for ${roleKey}/${entry.id}`);
      }
      if (!entry.integrity || entry.integrity.algorithm !== "sha256") {
        fail(`missing sha256 integrity block for ${roleKey}/${entry.id}`);
      }
      if (!entry.publisherVerification || typeof entry.publisherVerification.verified !== "boolean") {
        fail(`missing publisherVerification block for ${roleKey}/${entry.id}`);
      }
      const hasPerArchDownloads = Array.isArray(entry.downloads) && entry.downloads.length > 0;
      if (entry.downloads !== undefined && !Array.isArray(entry.downloads)) {
        fail(`downloads for ${roleKey}/${entry.id} must be an array when provided`);
      }
      if (entry.availability === "released") {
        if (!entry.publisherVerification.verified) {
          fail(`released entry ${roleKey}/${entry.id} requires verified publisherVerification`);
        }
        if (hasPerArchDownloads) {
          const seenArch = new Set();
          for (const asset of entry.downloads) {
            if (!asset || typeof asset !== "object") fail(`invalid download asset in ${roleKey}/${entry.id}`);
            if (!entry.architectures.includes(asset.arch) || seenArch.has(asset.arch)) {
              fail(`invalid or duplicate download arch ${asset.arch} for ${roleKey}/${entry.id}`);
            }
            seenArch.add(asset.arch);
            if (typeof asset.url !== "string" || !/^https:\/\//.test(asset.url)) {
              fail(`released asset ${roleKey}/${entry.id}/${asset.arch} requires a verified https url`);
            }
            if (typeof asset.sha256 !== "string" || !HEX_64.test(asset.sha256)) {
              fail(`released asset ${roleKey}/${entry.id}/${asset.arch} requires a 64-hex sha256 digest`);
            }
            if (asset.signatureUrl !== undefined && asset.signatureUrl !== null &&
                (typeof asset.signatureUrl !== "string" || !/^https:\/\//.test(asset.signatureUrl))) {
              fail(`released asset ${roleKey}/${entry.id}/${asset.arch} signatureUrl must be https`);
            }
          }
        } else {
          if (typeof entry.downloadUrl !== "string" || !/^https:\/\//.test(entry.downloadUrl)) {
            fail(`released entry ${roleKey}/${entry.id} requires a verified https downloadUrl`);
          }
          if (typeof entry.integrity.value !== "string" || !HEX_64.test(entry.integrity.value)) {
            fail(`released entry ${roleKey}/${entry.id} requires a 64-hex sha256 digest`);
          }
        }
      } else {
        if (entry.downloadUrl !== null) {
          fail(`unreleased entry ${roleKey}/${entry.id} must not advertise a downloadUrl`);
        }
        if (hasPerArchDownloads) {
          fail(`unreleased entry ${roleKey}/${entry.id} must not advertise per-architecture downloads`);
        }
        if (entry.integrity.value !== null && !HEX_64.test(entry.integrity.value)) {
          fail(`integrity value for ${roleKey}/${entry.id} must be null or a 64-hex sha256 digest`);
        }
      }
      if (roleKey === "gpjacob-hub" && entry.deliveryType === "source-installer-tools" &&
          entry.availability === "released") {
        fail("source-installer-tools must never be marked as a released full Hub package");
      }
    }
  }
  if (roles["gpjacob-hub"].primaryTarget !== "macos") {
    fail("gpjacob-hub primaryTarget must be macos");
  }
  return catalogue;
}

export function getPlatformRelease(catalogue, roleId, platformId) {
  validateReleaseCatalogue(catalogue);
  const role = catalogue.roles[roleId];
  if (!role) return null;
  return role.platforms.find((p) => p.id === platformId) ?? null;
}
