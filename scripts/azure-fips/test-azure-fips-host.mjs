import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { evaluateHostFipsPosture } from "./verify-azure-fips-host.mjs";
import { validateAzureGovConfig, AZURE_GOV_CLOUD } from "./azure-gov-cloud-config.mjs";
import { generateVerifiedPqcbKeyPair } from "./generate-pqcb-keys.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const scriptPath = path.join(__dirname, "verify-azure-fips-host.mjs");

test("evaluateHostFipsPosture fails closed when --require-fips runs on non-FIPS host", () => {
  const report = evaluateHostFipsPosture({
    platform: "linux",
    arch: "x64",
    nodeVersion: "v22.24.0",
    opensslVersion: "3.5.10",
    kernelFips: { readable: true, enabled: false, raw: "0" },
    fipsModeActive: false,
    nativePqc: { available: false, selfTestPassed: false, reason: "requires Node 24.7+" },
    env: {},
    requireFips: true,
    requireFipsPqc: false,
  });
  assert.equal(report.ok, false);
  assert.equal(report.fips.cmvpValidated, false);
  assert.equal(report.pqc.cmvpValidated, false);
  assert.ok(report.blockers.some((b) => b.includes("crypto.getFips() !== 1")));
  assert.ok(report.blockers.some((b) => b.includes("kernel FIPS mode is OFF")));
});

test("evaluateHostFipsPosture passes when Azure FIPS + native OpenSSL PQC are active", () => {
  const report = evaluateHostFipsPosture({
    platform: "linux",
    arch: "x64",
    nodeVersion: "v24.8.0",
    opensslVersion: "3.5.10",
    kernelFips: { readable: true, enabled: true, raw: "1" },
    fipsModeActive: true,
    nativePqc: { available: true, selfTestPassed: true, reason: "verified" },
    env: {
      PQC_PROVIDER: "node-openssl-pqc",
      PQCB_SECRET_KEY: "00".repeat(4032),
      PQCB_PUBLIC_KEY: "00".repeat(1952),
    },
    requireFips: true,
    requireFipsPqc: true,
  });
  assert.equal(report.ok, true);
  assert.equal(report.blockers.length, 0);
  assert.equal(report.fips.fipsModeActive, true);
  assert.equal(report.fips.cmvpValidated, false);
  assert.equal(report.pqc.fipsPqcReady, true);
  assert.equal(report.pqc.persistentPqcbKeyConfigured, true);
});

test("evaluateHostFipsPosture fails closed when requireFipsPqc is set on noble-js", () => {
  const report = evaluateHostFipsPosture({
    platform: "linux",
    arch: "x64",
    nodeVersion: "v22.24.0",
    opensslVersion: "3.5.10",
    kernelFips: { readable: true, enabled: true, raw: "1" },
    fipsModeActive: true,
    nativePqc: { available: false, selfTestPassed: false, reason: "requires Node 24.7+" },
    env: { PQC_PROVIDER: "noble-js" },
    requireFips: true,
    requireFipsPqc: true,
  });
  assert.equal(report.ok, false);
  assert.equal(report.pqc.fipsPqcReady, false);
  assert.ok(report.blockers.some((b) => b.includes("--require-fips-pqc")));
});

test("CLI --json exits 0 without strict flags and never self-asserts CMVP validation", () => {
  const out = execFileSync(process.execPath, [scriptPath, "--json"], {
    encoding: "utf8",
    env: { ...process.env, ENCLAVE_REQUIRE_FIPS: "0", ENCLAVE_REQUIRE_FIPS_PQC: "0", PQC_PROVIDER: "" },
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.fips.cmvpValidated, false);
  assert.equal(parsed.pqc.cmvpValidated, false);
  assert.deepEqual(parsed.pqc.algorithms, ["ML-KEM-768", "ML-DSA-65"]);
});

test("validateAzureGovConfig accepts AzureUSGovernment endpoints and rejects commercial Azure", () => {
  const valid = validateAzureGovConfig({
    AZURE_CLOUD_ENVIRONMENT: AZURE_GOV_CLOUD,
    AZURE_GOV_REGION: "usgovvirginia",
    AZURE_KEY_VAULT_URL: "https://gp-enclave-gov-kv01.vault.usgovcloudapi.net/",
    PGHOST: "127.0.0.1",
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.blockers.length, 0);

  const commercial = validateAzureGovConfig({
    AZURE_CLOUD_ENVIRONMENT: "AzureCloud",
    AZURE_GOV_REGION: "eastus",
    AZURE_KEY_VAULT_URL: "https://gp-enclave.vault.azure.net/",
    PGHOST: "gp-db.postgres.database.azure.com",
  });
  assert.equal(commercial.ok, false);
  assert.equal(commercial.blockers.length, 4);
});

test("generateVerifiedPqcbKeyPair produces valid FIPS 204 ML-DSA-65 keypair and passes Gov config validation", () => {
  const kp = generateVerifiedPqcbKeyPair();
  assert.equal(kp.publicKeyHex.length, 1952 * 2);
  assert.equal(kp.secretKeyHex.length, 4032 * 2);
  assert.equal(kp.publicKeySha256.length, 64);

  const cfg = validateAzureGovConfig({
    AZURE_CLOUD_ENVIRONMENT: AZURE_GOV_CLOUD,
    AZURE_GOV_REGION: "usgovtexas",
    PQCB_PUBLIC_KEY: kp.publicKeyHex,
    PQCB_SECRET_KEY: kp.secretKeyHex,
  });
  assert.equal(cfg.ok, true);
});

test("provision-azure-gov-fips.sh passes bash syntax check and dry-run with explicit admin CIDR", () => {
  const shPath = path.join(__dirname, "provision-azure-gov-fips.sh");
  execFileSync("bash", ["-n", shPath]);
  const out = execFileSync("bash", [shPath, "--admin-cidr", "203.0.113.10/32"], { encoding: "utf8" });
  assert.ok(out.includes("AzureUSGovernment"));
  assert.ok(out.includes("[DRY-RUN] az cloud set --name AzureUSGovernment"));
  assert.ok(out.includes("DenyInternetOutbound"));
});
