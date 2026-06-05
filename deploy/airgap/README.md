# Verification Enclave — Air-Gap Deployment Bundle

This bundle packages the **Verification Enclave** — the air-gap-capable subset of
the platform — for deployment on an isolated, on-prem cluster (including ARM64
Grace-class hardware such as an NVIDIA "Spark" node).

## What is (and isn't) in the boundary

**Inside the enclave (this bundle):**
- VeriGate edge + core (receipt ingest, deferred deep-check consensus)
- Keyed-integrity audit ledger (AU evidence)
- Local Postgres (the durable ledger / corpus store)
- Liveness + runtime **egress attestation** (`/api/enclave/status`)

**Deliberately OUTSIDE the boundary** (NOT in this bundle, by design):
- LLM grounding (Gemini), legal-verify generation
- External lookups (ATS/Apollo/Hunter/SerpAPI/web search)
- Clerk JWKS, Stripe, Gmail, Twilio/ElevenLabs

Keeping these out is what makes the enclave accreditable: the surface we assess
is the verification core, not the whole product.

## Zero egress — enforced, not asserted

Egress is denied in **two independent layers**:

1. **Network layer** — `docker-compose.yml` puts the services on an
   `internal: true` Docker network. Docker attaches no gateway, so containers
   physically cannot reach off-host. The enclave port is published only on host
   loopback (`127.0.0.1:8099`).
2. **Application layer** — the process runs with `ENCLAVE_OFFLINE=1`, installing
   an egress guard (`src/enclave/egressGuard.ts`) that intercepts
   `net`/`tls`/`dns`/`fetch` and **denies + records** any connection to a host
   not on the allowlist (loopback + the local DB). Blocked attempts are visible
   at `/api/enclave/status` and proven by `src/enclave/egressGuard.test.ts`.

This is defense-in-depth at the host. It is **not** a substitute for a physically
air-gapped network — it ensures accidental or injected egress fails loudly.

## Build → transfer → run

The image is built **online** (needs npm registry + base image), then carried to
the air-gapped node as a tarball.

```bash
# On a CONNECTED build host, from the repo root:
bash deploy/airgap/build-airgap.sh
# → deploy/airgap/dist/enclave-image.tar.gz (+ .sha256) and an SBOM

# Transfer dist/enclave-image.tar.gz, docker-compose.yml, and .env.example
# to the air-gapped node, then:
cp .env.example .env          # fill in POSTGRES_PASSWORD, ADMIN_KEY, AUDIT_SIGNING_KEY
gunzip -c enclave-image.tar.gz | docker load
docker compose --env-file .env up -d

# Verify the posture:
curl -s http://127.0.0.1:8099/api/enclave/status | jq
```

### Targeting ARM64 (NVIDIA "Spark")

`docker save` tarballs are single-arch. Either:
- build natively on the ARM64 node, or
- `PLATFORM=linux/arm64 bash deploy/airgap/build-airgap.sh` on an x86 host with
  `buildx` + qemu.

Pin the base image by digest (`node:22-bookworm-slim@sha256:…`) on the connected
build host for a reproducible, supply-chain-hardened image.

## Honesty boundaries (read before claiming compliance)

- **Software cannot "be CMMC certified."** This bundle provides technical
  controls, evidence, and documentation that *support* an assessment. CMMC L2
  certification is an organizational determination made by a C3PAO against your
  people, process, and physical controls — not something a container achieves.
- **Crypto is NOT FIPS-validated.** The keyed integrity / CRTA uses HMAC-SHA256,
  a sound algorithm, but this is **not** a FIPS 140-validated cryptographic
  module. Do not represent it as FIPS.
- **Air gap is a deployment property.** This bundle makes the enclave *capable*
  of zero-egress operation and proves it at runtime; the air gap itself is your
  network/physical responsibility.

See `docs/compliance/` for the RMF process mapping and the 800-171 / CMMC L2
control mapping.
