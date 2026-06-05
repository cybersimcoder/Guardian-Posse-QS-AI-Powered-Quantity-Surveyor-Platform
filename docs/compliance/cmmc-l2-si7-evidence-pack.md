# CMMC L2 / NIST SP 800-53 SI-7 — Software-Integrity Evidence Pack

**Scope:** the Verification Enclave (air-gapped verification surface) and its
continuous-monitor + audit machinery in `artifacts/api-server/src/enclave` and
`artifacts/api-server/src/lib`.

**Honesty posture (read this first).** This document maps *software the project
actually implements* to the controls it produces *evidence* for. It does **not**
assert that any control is "met," that the system is assessed, or that an ATO
exists. Those are organizational/assessor determinations made against the full
system boundary (people, facilities, policies, the host OS, the deployment), not
against this codebase. Where a control's full satisfaction depends on something
this code cannot provide — most importantly **FIPS 140 / CMVP-validated crypto**
— that gap is stated explicitly rather than papered over. CMMC L2 is the set of
NIST SP 800-171 practices; the 800-53 control IDs below (e.g. SI-7) are the
parent controls those practices derive from and are cited for traceability.

---

## 1. The headline control: SI-7 (Software, Firmware, and Information Integrity)

SP 800-53 **SI-7** requires the organization to employ integrity-verification
tools to detect unauthorized changes to software, firmware, and information, and
(in its enhancements) to act on detection. The corresponding 800-171 practice is
**SI.L2-3.14.1 / 3.14.2 / 3.14.3** (identify/report/correct flaws, protect from
malicious code, monitor alerts).

| SI-7 element | Evidence this codebase produces | Where | Honest limit |
|---|---|---|---|
| Integrity verification of *information* (audit records) | Per-record keyed HMAC envelope **+ hash chain** linking each record to its predecessor (`prevMac`/`nonce`/`signedAt`). Verifier re-derives every link and reports `valid/brokenAt/reason`. | `lib/audit-integrity.ts`, `lib/audit-chain.ts` | Integrity is **keyed HMAC-SHA256, not FIPS-validated**; dormant until `AUDIT_SIGNING_KEY` is provisioned (unsigned rows are reported unverifiable, not faked). |
| Detection of record **deletion/reorder/splice/replay** | Hash chain: any in-stream tampering breaks a link and is located by `brokenAt`. | `lib/audit-chain.ts` (`loadAndVerifyChain`) | Sound only for a **single writer per stream** — see §2. |
| Detection of **tail truncation** (removing the most recent records) | External head **anchor**: append-only checkpoint of head MAC + count, compared by pure `compareAnchor` → `intact / tail-truncated / rewritten / no-anchor`. | `lib/audit-anchor.ts`, `enclave:anchor` | **Only as sound as the anchor store.** If the anchor file is on attacker-writable disk it can be rewritten too — production must point `ENCLAVE_AUDIT_ANCHOR_DIR` at an append-only/off-box/WORM medium. |
| Continuous monitoring / alerting | `runMonitor()` runs every check and returns `ok=false` if **any** fails; `pass/fail/skip` are distinct (a check that could not run is **skip**, never a silent pass). | `enclave/monitor.ts` | Reports runtime **state**, not a compliance verdict. |
| Software composition / known-component baseline | SPDX 2.3 **SBOM** of workspace packages + installed dependency versions; freshness-gated by the monitor. | `enclave/sbom.ts`, `enclave:sbom` | This is a **source/dependency SBOM**, not the built-image SBOM. The authoritative image SBOM is produced by `deploy/airgap/build-airgap.sh` (syft over the Docker image). |

**SI-7 bottom line:** the software supplies genuine, re-derivable integrity
evidence for audit information and a monitored detection loop. **Full** SI-7
satisfaction at L2 additionally expects validated cryptographic mechanisms; this
project uses non-validated HMAC and says so. The crypto attestation
(`lib/cryptoAttest.ts`) reports `fipsModeActive`/`cmvpValidated` honestly and the
enclave fails closed if FIPS is *requested* but inactive.

---

## 2. Single-writer integrity assumption (the load-bearing caveat)

A hash chain's sequence guarantee holds only when **one writer** appends to a
stream. The enclave-security stream (`enclave-security`) is therefore written
**only by the enclave server process** (`enclaveBootstrap.ts` → `securityEvents.ts`).
The main API server is a separate process and deliberately does **not** append to
this stream, so the chain head can never fork between processes. Any future code
that writes to this stream from a second process **invalidates** the chain's
guarantees and this evidence pack.

---

## 3. Supporting control mappings

### CM — Configuration Management (CM-8 component inventory, SR supply chain)
- **Evidence:** SBOM generation (`enclave:sbom`) + freshness gate in the monitor.
- **800-171:** CM.L2-3.4.1/3.4.2 (baseline + enforce configuration).
- **Limit:** inventory is of declared/installed JS dependencies; OS-package and
  exact-runtime inventory come from the image SBOM at build time.

### AU — Audit & Accountability (AU-9 protection of audit information)
- **Evidence:** keyed HMAC envelope + hash chain + external anchor (above).
- **800-171:** AU.L2-3.3.1/3.3.8 (create/retain audit records; protect audit
  information from unauthorized modification).
- **Limit:** non-validated crypto; protection is *tamper-evidence*, not
  *tamper-prevention* — it detects alteration, it does not stop a privileged
  actor from attempting it.

### SC — System & Communications Protection (SC-7 boundary protection)
- **Evidence:** the egress guard **enforces** (not merely declares) default-deny
  outbound networking; blocked-attempt counters are positive evidence the
  boundary is active. Denials are themselves recorded into the hash chain.
- **800-171:** SC.L2-3.13.1/3.13.6 (monitor/control comms at boundaries;
  deny-by-default, permit-by-exception).
- **Limit:** enforcement is in-process (Node net/tls/dns interception); it is a
  defense-in-depth layer, not a replacement for a network-level air gap.

### CA — Assessment, Authorization, Monitoring (CA-7 continuous monitoring)
- **Evidence:** `runMonitor()` JSON report + the operator posture dashboard
  (`GET /api/enclave/posture`) rendering pass/fail/skip honestly.
- **800-171:** CA.L2-3.12.3 (monitor controls on an ongoing basis).
- **Limit:** the dashboard reflects current runtime state; it is an operator aid,
  not an assessment artifact.

### SI (malicious code / monitoring) — SI.L2-3.14.6/3.14.7
- **Evidence:** the monitor's detection loop + audit-chain/anchor verification
  surface unauthorized change for operator action.
- **Limit:** there is no AV/endpoint scanner in this codebase; that control is
  satisfied at the host/OS layer, outside this boundary.

---

## 4. How to regenerate the evidence

```bash
# Source/dependency SBOM → deploy/airgap/out/sbom.spdx.json (monitor gates freshness)
pnpm --filter @workspace/api-server run enclave:sbom

# External head anchor for the security stream (write to an off-box store in prod)
ENCLAVE_AUDIT_ANCHOR_DIR=/mnt/worm/anchors \
  pnpm --filter @workspace/api-server run enclave:anchor

# Full posture report (pass/fail/skip JSON)
pnpm --filter @workspace/api-server run enclave:monitor

# Operator posture dashboard (read-only HTML), served by the enclave process
#   GET /api/enclave/posture
```

Built-image SBOM (authoritative for production) is produced separately by
`deploy/airgap/build-airgap.sh` using syft over the Docker image.

---

## 5. What this pack deliberately does NOT claim
- It does **not** claim CMMC certification, an assessment result, or an ATO.
- It does **not** claim FIPS 140 / CMVP-validated cryptography. Integrity is
  HMAC-SHA256, non-validated, and the runtime reports this state truthfully.
- It does **not** claim tamper-*prevention*. The mechanisms are tamper-*evident*,
  and the anchor's strength is bounded by the trust of its storage medium.
- It does **not** claim coverage of controls satisfied outside this codebase
  (physical, personnel, host-OS, network-fabric air gap, organizational policy).
