# Guardian Posse — Azure FIPS Deployment Runbook

**STRICT-HONESTY POSTURE:** Software cannot self-assert CMVP FIPS 140-3 validation.
This runbook configures a fail-closed Azure FIPS Linux host (`crypto.getFips() === 1`)
and wires our `pqcCrypto.ts` provider seam so classical and post-quantum posture are
explicitly observed and enforced at startup.

## 1. Recommended Azure FIPS Host Options

1. **Azure Linux 3.0 (FIPS-enabled)** — backed by Microsoft SymCrypt (CMVP FIPS 140-3
   validated) through the OpenSSL `SCOSSL` provider.
2. **Ubuntu Pro 24.04 LTS FIPS** (`ubuntu-pro-24_04-lts-fips` on Azure Marketplace /
   Azure Government) — enables kernel FIPS mode (`/proc/sys/crypto/fips_enabled = 1`)
   and FIPS-validated OpenSSL out of the box.

> **Important CMVP Scope Note:** Verify the exact OS vendor CMVP certificate number
> on your VM and record it in `AZURE_FIPS_CMVP_CERT_ID`. Confirm separately whether
> FIPS 203 (ML-KEM-768) and FIPS 204 (ML-DSA-65) are listed as approved algorithms
> under that certificate, or only classical FIPS 140-3 algorithms (AES/SHA/HMAC/RSA/EC).

## 2. Node.js Runtime Choice

- **Node 24.7+ linked against system OpenSSL 3.5+ (recommended for native PQC):**
  Enables `PQC_PROVIDER=node-openssl-pqc` and `ENCLAVE_REQUIRE_FIPS_PQC=1`.
- **Node 22.x linked against system FIPS OpenSSL (classical FIPS today):**
  Satisfies `ENCLAVE_REQUIRE_FIPS=1` (`crypto.getFips() === 1` for HMAC-SHA256 / TLS),
  while PQC (`ML-KEM-768` / `ML-DSA-65`) runs via `PQC_PROVIDER=noble-js` with
  `ENCLAVE_REQUIRE_FIPS_PQC=0` and honest `fipsValidatedCapable: false` reporting.

## 3. Preflight Verification on the Azure VM

Before starting the service, run the zero-dependency preflight script on the target VM:

```bash
NODE_OPTIONS=--force-fips node /opt/guardian-posse/enclave/verify-azure-fips-host.mjs --require-fips --json
```

Add `--require-fips-pqc` when running Node 24.7+ / OpenSSL 3.5+ with `PQC_PROVIDER=node-openssl-pqc`.
If any gate fails, the script exits with code `2` and lists each blocker.

## 4. Configure Keys & Hardened systemd Service

1. Copy `scripts/azure-fips/azure-fips.env.example` to `/etc/guardian-posse/azure-fips.env`
   (`chmod 0600`, owned by `root:gp-enclave`).
2. Populate persistent `PQCB_PUBLIC_KEY` and `PQCB_SECRET_KEY` (ML-DSA-65) plus
   `COMPLIANCE_RECEIPT_KEY`, `AUDIT_SIGNING_KEY`, and `SESSION_SECRET` (backed by
   Azure Key Vault Managed HSM for classical key custody).
3. Install `scripts/azure-fips/guardian-posse-azure-fips.service` into
   `/etc/systemd/system/`, then run:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now guardian-posse-azure-fips.service
sudo systemctl status guardian-posse-azure-fips.service
```

## 5. Azure Government (`AzureUSGovernment`) Provisioning

Guardian Posse deploys into Azure Government under Microsoft's **contractor / solution-provider eligibility route** (never commercial Azure `*.azure.net` endpoints).

1. **Dry-run the Azure Government provisioning plan** (replace `203.0.113.10/32` with your exact operator IP):
   ```bash
   bash scripts/azure-fips/provision-azure-gov-fips.sh \
     --rg gp-enclave-gov-rg \
     --location usgovvirginia \
     --vm gp-enclave-fips-01 \
     --kv gp-enclave-gov-kv01 \
     --admin-cidr 203.0.113.10/32
   ```
   Review the printed `[DRY-RUN]` commands (isolated VNet, NSG with `DenyInternetOutbound`, Premium HSM-backed Key Vault on `*.vault.usgovcloudapi.net`, Ubuntu Pro 24.04 FIPS VM with System-Assigned Managed Identity), then re-run with `--apply` once approved.

2. **Generate a persistent ML-DSA-65 PQCB keypair** (writes `chmod 0600`, never prints the secret key to stdout):
   ```bash
   node scripts/azure-fips/generate-pqcb-keys.mjs --out /etc/guardian-posse/pqcb-keys.env
   ```

3. **Post-Deploy Verification:**
   Confirm the running enclave reports `fipsModeActive: true`, `cmvpValidated: false`,
   and the expected `pqc.providerId` via the enclave posture endpoint, then generate
   and externally anchor your first production PQCB v2 receipt on the Azure Government FIPS host.
