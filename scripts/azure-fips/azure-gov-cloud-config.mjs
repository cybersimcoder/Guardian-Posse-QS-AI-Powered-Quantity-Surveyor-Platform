/**
 * Guardian Posse — Azure Government (AzureUSGovernment) Sovereign Cloud Validator
 *
 * Fail-closed validation ensuring an Azure Government FIPS deployment never
 * accidentally targets commercial Azure endpoints (*.vault.azure.net, eastus,
 * login.microsoftonline.com) or starts without valid sovereign metadata.
 */

export const AZURE_GOV_CLOUD = "AzureUSGovernment";

export const AZURE_GOV_REGIONS = new Set([
  "usgovvirginia",
  "usgovtexas",
  "usgovarizona",
  "usdodeast",
  "usdodcentral",
]);

export const AZURE_GOV_ENDPOINTS = Object.freeze({
  cloudName: AZURE_GOV_CLOUD,
  authorityHost: "https://login.microsoftonline.us",
  resourceManager: "https://management.usgovcloudapi.net",
  keyVaultSuffix: ".vault.usgovcloudapi.net",
  postgresSuffix: ".postgres.database.usgovcloudapi.net",
});

const HEX_RE = /^[0-9a-f]+$/i;
const ML_DSA_65_PUB_HEX_LEN = 1952 * 2; // 3904 hex chars
const ML_DSA_65_SEC_HEX_LEN = 4032 * 2; // 8064 hex chars

/**
 * Validate Azure Government deployment configuration.
 * Never returns or logs secret values — only structural pass/fail blockers.
 */
export function validateAzureGovConfig(env = process.env) {
  const blockers = [];
  const cloud = (env.AZURE_CLOUD_ENVIRONMENT ?? "").trim() || AZURE_GOV_CLOUD;
  const region = (env.AZURE_GOV_REGION ?? "").trim().toLowerCase();
  const kvUrl = (env.AZURE_KEY_VAULT_URL ?? "").trim();
  const dbHost = (env.PGHOST ?? "").trim().toLowerCase();
  const pqcbPub = (env.PQCB_PUBLIC_KEY ?? "").trim();
  const pqcbSec = (env.PQCB_SECRET_KEY ?? "").trim();

  if (cloud !== AZURE_GOV_CLOUD) {
    blockers.push(`AZURE_CLOUD_ENVIRONMENT must be "${AZURE_GOV_CLOUD}" (got "${cloud}").`);
  }

  if (!region) {
    blockers.push("AZURE_GOV_REGION is required (e.g. usgovvirginia or usgovtexas).");
  } else if (!AZURE_GOV_REGIONS.has(region)) {
    blockers.push(`AZURE_GOV_REGION="${region}" is not an approved Azure Government region (${[...AZURE_GOV_REGIONS].join(", ")}).`);
  }

  if (kvUrl) {
    try {
      const parsed = new URL(kvUrl);
      if (parsed.protocol !== "https:") {
        blockers.push("AZURE_KEY_VAULT_URL must use https://.");
      } else if (!parsed.hostname.toLowerCase().endsWith(AZURE_GOV_ENDPOINTS.keyVaultSuffix)) {
        blockers.push(`AZURE_KEY_VAULT_URL host "${parsed.hostname}" must end with "${AZURE_GOV_ENDPOINTS.keyVaultSuffix}" (commercial *.vault.azure.net rejected).`);
      }
    } catch {
      blockers.push("AZURE_KEY_VAULT_URL is not a valid URL.");
    }
  }

  if (dbHost && dbHost.endsWith(".postgres.database.azure.com")) {
    blockers.push(`PGHOST="${dbHost}" targets commercial Azure PostgreSQL; Azure Government requires "*${AZURE_GOV_ENDPOINTS.postgresSuffix}" or local enclave PostgreSQL.`);
  }

  if (pqcbPub || pqcbSec) {
    if (!pqcbPub || !pqcbSec) {
      blockers.push("PQCB_PUBLIC_KEY and PQCB_SECRET_KEY must be configured together.");
    } else {
      if (pqcbPub.length !== ML_DSA_65_PUB_HEX_LEN || !HEX_RE.test(pqcbPub)) {
        blockers.push(`PQCB_PUBLIC_KEY must be ${ML_DSA_65_PUB_HEX_LEN} hex characters (1952-byte FIPS 204 ML-DSA-65 public key).`);
      }
      if (pqcbSec.length !== ML_DSA_65_SEC_HEX_LEN || !HEX_RE.test(pqcbSec)) {
        blockers.push(`PQCB_SECRET_KEY must be ${ML_DSA_65_SEC_HEX_LEN} hex characters (4032-byte FIPS 204 ML-DSA-65 secret key).`);
      }
    }
  }

  return {
    ok: blockers.length === 0,
    cloud,
    region: region || null,
    endpoints: AZURE_GOV_ENDPOINTS,
    blockers,
  };
}
