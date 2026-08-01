# Non-Provisional Utility Application — GP-NP-61 (FAM-NKS)
# NUCLEUS KISS SOVEREIGNTY SUITE: ZERO-INTERACTION INSTALL BOOTSTRAP, SOVEREIGN SINGLE BUNDLE, AUTO-CALIBRATION DISCOVERY, COMPRESSION VERIFICATION, ROUND-TRIP ATTESTATION, RTOS TASK INTEGRATION, VERIGATE COMPRESSION GATE, CODEBOOK SOVEREIGNTY, AND OFFLINE-FIRST SOVEREIGNTY RECEIPTS FOR ATTESTED COMPRESSION IN SOVEREIGN PIPELINES

> **Attorney/Agent:** Pro se (inventor). **Docket:** GP-NP-61.
> **Relates to:** GP-NP-28 (Attestation Composition Algebra / Trust Monoid), GP-NP-59 (FAM-ACA
> Extensions), GP-NP-60 (FAM-ZKP), FAM-NCA (Nucleus Codec Attestation Suite). All incorporated
> herein by reference. This application claims the novel combination of zero-interaction
> bootstrapping, content-addressed bundling, auto-calibrating codebook derivation, per-operation
> compression receipts, round-trip reconstruction attestation, RTOS worst-case execution time
> receipts, VeriGate gate rejection for unverified compressed data, reproducible codebook
> sovereignty, and offline-first tamper-evident queuing, all applied to the Nucleus GCQ codec.

---

## FILING CHECKLIST

- [ ] Utility Patent Application Transmittal (PTO/AIA/15)
- [ ] Application Data Sheet (PTO/AIA/14) — data in PART C
- [ ] Specification + claims + abstract (this PART A)
- [ ] Drawings — `61-nucleus-kiss-suite-drawings.pdf` (6 sheets; 37 CFR 1.84 compliant)
- [ ] Inventor's Oath or Declaration — PTO/AIA/01
- [ ] Micro-Entity Certification — PTO/SB/15A
- [ ] Fee payment; receipt saved; STATUS.md updated
- [ ] Abstract ≤ 150 words (verify below)
- [ ] IDS (PTO/SB/08) prepared

---

## PART A — SPECIFICATION

### TITLE OF THE INVENTION

NUCLEUS KISS SOVEREIGNTY SUITE: ZERO-INTERACTION INSTALL BOOTSTRAP, SOVEREIGN SINGLE BUNDLE,
AUTO-CALIBRATION DISCOVERY, COMPRESSION VERIFICATION, ROUND-TRIP ATTESTATION, RTOS TASK
INTEGRATION, VERIGATE COMPRESSION GATE, CODEBOOK SOVEREIGNTY, AND OFFLINE-FIRST SOVEREIGNTY
RECEIPTS FOR ATTESTED COMPRESSION IN SOVEREIGN PIPELINES

---

### CROSS-REFERENCE TO RELATED APPLICATIONS

This application is a continuation-in-part of the co-pending applications directed to the
attestation composition algebra (GP-NP-28), attestation composition algebra extensions (GP-NP-59),
zero-knowledge proof attestation suite (GP-NP-60), and Nucleus codec attestation suite (FAM-NCA),
all incorporated herein by reference. The GCQ codec, codebook structure (K=16 centroids,
2-byte blocks, LBG optimization), CRTA receipt chaining (crta_tag = SHA-256(receipt ∥
prev_crta_tag)), VeriGate gateway, PCM RTOS task model, and offline relay queue architecture are
defined in related applications and used as foundations herein without re-claiming them. This
application claims the novel combination of zero-interaction bootstrapping, content-addressed
bundling, live auto-calibration, per-operation compression receipts with CRTA chaining,
round-trip reconstruction attestation, RTOS WCET receipt integration, VeriGate gate rejection
for unverified compressed data, reproducible codebook sovereignty receipts, and Merkle-anchored
offline-first queuing, all applied as a unified sovereignty suite for the Nucleus codec.

---

### BACKGROUND

**Field.** The present invention relates to data compression, verifiable computing, and
sovereignty-preserving pipelines, and more particularly to nine attested compression inventions
and a terminal sovereignty declaration for the Nucleus GCQ codec that make compression
installation, calibration, operation, and compliance auditing cryptographically verifiable.

**The Deployment and Attestation Gap.** The Nucleus GCQ codec (related application FAM-NCA)
provides a sovereign compression layer with codebook-based encoding. However, five critical gaps
remain: (1) Installation requires 6 interactive phases with human-typed prompts — impossible to
automate in containers, CI pipelines, or air-gapped deployments. (2) No compression library in
existence produces a per-operation cryptographic receipt proving the encoder faithfully compressed
the declared input — downstream systems cannot verify compressed data without retaining the
original. (3) No compression system produces a receipt proving decompression faithfully
reconstructed the original — reconstruction correctness is verified only by application-level
checksums, not by the codec itself. (4) Compression codecs running in RTOS environments have no
mechanism to make their worst-case execution time (WCET) a receipted, auditable claim in the
compliance chain. (5) When VeriGate connectivity is interrupted, receipts are lost — there is no
tamper-evident offline queue with Merkle-anchored integrity.

**Solution.** Nine inventions close these gaps: NKSIB-CR closes the installation gap; NKSSB-CR
and NKSCS-CR close the bundle and codebook integrity gaps; NKSAC-CR closes the calibration gap;
NKSCV-CR and NKSRT-CR close the per-operation compression and reconstruction attestation gaps;
NKSRX-CR closes the RTOS WCET gap; NKSVG-CR closes the unverified-data-entry gap; and NKSOF-CR
closes the offline receipt loss gap. NKSSD-CR binds all nine into a single sovereignty declaration.

---

### BRIEF SUMMARY

**System 1 — NKSIB-CR (KISS Install Bootstrap Receipt).** Zero-prompt, env-var-driven installer:
Node check, codebook build/load, systemd unit write + enable, service start, health poll, receipt
emission — in one non-interactive pass.

**System 2 — NKSSB-CR (Sovereign Single Bundle Receipt).** Content-addressed tarball bundling
encoder + decoder + codebook + vendored deps; bundle_hash = SHA-256(tarball); verifiable before
extraction; no network access at deploy time.

**System 3 — NKSAC-CR (Auto-Calibration Discovery Receipt).** On first startup without codebook:
captures N₀ live packets, runs LBG-GCQ, locks codebook, emits receipt with training hash,
codebook hash, and distortion reduction.

**System 4 — NKSCV-CR (Compression Verification Receipt).** Per-encode CRTA-chained receipt:
original_hash, compressed_hash, ratio, session_id, seq, codec_version. First sovereign
compression receipt proving encoder faithfulness.

**System 5 — NKSRT-CR (Round-Trip Attestation Receipt).** Post-decode receipt: decoded_hash,
latency_ms, verdict (LOSSLESS / LOSSY-DECLARED / RECONSTRUCTION-FAILURE), chaining NKSCV-CR.

**System 6 — NKSRX-CR (RTOS Task Integration Receipt).** Per-operation RTOS receipt: task_id,
wcet_bound_us, actual_us, within_bound, rtos_tick, WCET-VIOLATION verdict if overrun.

**System 7 — NKSVG-CR (VeriGate Compression Gate Receipt).** Downstream gate requiring valid
NKSCV-CR; checks compressed_hash, CRTA chain, node registry, sequence monotonicity; REJECTED
payloads logged as CRTA events.

**System 8 — NKSCS-CR (Codebook Sovereignty Receipt).** Receipt containing training_vectors_hash,
gcq_iterations, centroid list, codebook_hash, prev_codebook_hash chain — codebook is
independently re-derivable and auditable.

**System 9 — NKSOF-CR (Offline-First Sovereignty Receipt).** Merkle-anchored offline queue:
queue_root = Merkle({offline receipts}); relay completion is itself a receipt; no receipt lost
during disconnection.

**System 10 — NKSSD-CR (Terminal).** SHA-256 binding of all nine receipts, nucleus_version,
codebook_hash, node_id.

---

### BRIEF DESCRIPTION OF THE SEVERAL VIEWS OF THE DRAWING

**FIG. 1** is a system overview of the Nucleus KISS Sovereignty Suite showing: the KISS installer
flow (NKSIB-CR); the sovereign bundle structure (NKSSB-CR); the auto-calibration flow (NKSAC-CR);
and the NKSSD-CR terminal receipt binding all nine systems.

**FIG. 2** is a diagram of the per-operation compression attestation pipeline: raw data input →
Nucleus encoder → compressed payload + NKSCV-CR receipt; receipt structure; CRTA chain; and
the downstream NKSVG-CR gate.

**FIG. 3** is a diagram of the round-trip attestation chain: NKSCV-CR (encode) → network
transit → decoder → NKSRT-CR (decode); verdict states (LOSSLESS, LOSSY-DECLARED,
RECONSTRUCTION-FAILURE); and how RECONSTRUCTION-FAILURE propagates to the VeriGate gate.

**FIG. 4** is a diagram of RTOS task integration (NKSRX-CR): PCM RTOS task timeline showing
codec operations with WCET bounds; WCET-VIOLATION detection and receipt emission; chain
integration with the PCM RTOS receipt sequence.

**FIG. 5** is a diagram of codebook sovereignty (NKSCS-CR): training data → GCQ → codebook;
training_vectors_hash + gcq_iterations → codebook_hash derivation proof; codebook lineage chain
(prev_codebook_hash); independent re-derivation verification.

**FIG. 6** is a diagram of the offline-first queue (NKSOF-CR): offline accumulation into
Merkle-anchored queue; queue_root computation; relay on reconnect; Merkle root verification
confirming queue integrity; and the NKSSD-CR terminal binding all components.

---

### DETAILED DESCRIPTION

**I. System 1 — NKSIB-CR: KISS Install Bootstrap (FIG. 1)**

The KISS installer receives its entire configuration from environment variables with auto-generated
defaults for values not specified:
- `NUCLEUS_MODE` (encoder | decoder | both; default: both)
- `NUCLEUS_API_URL` (VeriGate relay endpoint; default: empty, receipts queued offline)
- `NUCLEUS_NODE_ID` (auto-generated: `{mode}-{hostname}-{hex4}` if absent)
- `NEURPAC_SESSION_KEY_HEX` (auto-generated: `openssl rand -hex 32` if absent)

The installer executes five phases without any interactive prompt: (1) Node 20+ verification;
(2) codebook build (if `.nucleus/codebook.json` absent) or load (if present), computing
codebook_hash = SHA-256(codebook.json); (3) `.env` file and systemd unit file generation and
enablement; (4) service start with health poll (up to 20 seconds); (5) NKSIB-CR receipt emission
to stdout and `.nucleus/install-receipt.json`. The receipt contains:
```
NKSIB-CR = {
  receiptType: "NKSIB-CR",
  nodeId, mode, codebookHash, encoderPort, decoderPort,
  encoderHealthy, decoderHealthy,
  installDurationSeconds, useSystemd, issuedAt,
  receiptHash = SHA-256(JSON.stringify(payload))
}
```
The receipt is valid only if at least one health check passed. A failed health check causes the
installer to exit with a non-zero status, making the receipt an honest attestation of a live service.

**II. System 2 — NKSSB-CR: Sovereign Single Bundle (FIG. 1)**

The bundle is produced by a `nucleus-bundle.sh` build script that: (1) builds the encoder and
decoder TypeScript to JavaScript (`dist/`); (2) runs `npm prune --production` to remove dev
dependencies; (3) copies `dist/`, `node_modules/` (pruned), `package.json`, `.nucleus/codebook.json`,
and `install.sh` into a staging directory; (4) produces a tarball via `tar czf nucleus-bundle.tar.gz`
from the staging directory; (5) computes bundle_hash = SHA-256(tarball) and emits NKSSB-CR.
A receiving node verifies: `sha256sum -c <<< "${bundle_hash}  nucleus-bundle.tar.gz"` before
extracting. If verification fails, extraction is refused.

**III. System 3 — NKSAC-CR: Auto-Calibration (FIG. 1)**

On first startup without a codebook, the Nucleus field server spawns an auto-calibration goroutine:
(1) captures the first N₀=1000 packets from the live encode stream (or a declared synthetic profile
if no live data within T_cal=30 seconds); (2) extracts 2-byte blocks from the captured data;
(3) runs one LBG-GCQ iteration to produce K=16 centroids minimizing distortion; (4) writes the
resulting codebook to `.nucleus/codebook.json` and emits NKSAC-CR with:
```
NKSAC-CR = {
  sample_count: N₀, data_profile_id, prev_codebook_hash (null if first),
  new_codebook_hash = SHA-256(codebook.json),
  distortion_reduction_pct, calibration_duration_ms, issuedAt
}
```
Subsequent recalibrations (operator-triggered or scheduled) chain NKSAC-CR to the previous via
prev_codebook_hash, creating a sovereign codebook evolution lineage.

**IV. System 4 — NKSCV-CR: Compression Verification (FIG. 2)**

For every call to the encode endpoint, after producing the compressed output, the encoder computes:
```
NKSCV-CR = {
  original_hash    = SHA-256(plaintext input),
  compressed_hash  = SHA-256(compressed output),
  compression_ratio = len(plaintext) / len(compressed),
  codec_session_id, sequence_number,
  codec_version,
  crta_tag = SHA-256(NKSCV-CR_payload ∥ prev_crta_tag),
  issued_at
}
```
The encoder returns both the compressed payload and the NKSCV-CR receipt to the caller. The receipt
is also relayed to the VeriGate endpoint (or queued offline per NKSOF-CR). A downstream node
receiving a compressed payload can verify compressed_hash before attempting decoding — any
in-transit modification is detected. The crta_tag chain makes deletion attacks detectable (gaps
in sequence numbers are visible to any auditor holding the chain).

**V. System 5 — NKSRT-CR: Round-Trip Attestation (FIG. 3)**

After every decode operation, the decoder computes:
```
decoded_hash = SHA-256(decoded output)
verdict = (decoded_hash == NKSCV-CR.original_hash) ? "LOSSLESS"
        : (declared_lossy && reconstruction_error <= ε_recon) ? "LOSSY-DECLARED"
        : "RECONSTRUCTION-FAILURE"

NKSRT-CR = {
  encode_receipt_id: NKSCV-CR.crta_tag,
  original_hash: NKSCV-CR.original_hash,
  decoded_hash, round_trip_latency_ms, verdict,
  crta_tag = SHA-256(NKSRT-CR_payload ∥ NKSCV-CR.crta_tag)
}
```
RECONSTRUCTION-FAILURE sets a flag that propagates to NKSVG-CR: the next payload from this
session is rejected by the gate until the failure is acknowledged by an operator.

**VI. System 6 — NKSRX-CR: RTOS Task Integration (FIG. 4)**

The Nucleus encoder and decoder each register as PCM RTOS tasks with a declared WCET bound
(wcet_bound_us) at startup. The RTOS timer is read before and after each codec operation. The
resulting receipt:
```
NKSRX-CR = {
  task_id, codec_op: "encode" | "decode",
  wcet_bound_us, actual_us,
  within_bound: (actual_us <= wcet_bound_us),
  verdict: within_bound ? "WCET-OK" : "WCET-VIOLATION",
  rtos_tick, sequence_number,
  crta_tag = SHA-256(NKSRX-CR_payload ∥ prev_rtos_crta_tag)
}
```
NKSRX-CR is chained into the PCM RTOS receipt sequence so compression latency becomes a visible,
auditable element of the RTOS compliance posture. WCET-VIOLATION verdicts are composable into the
GP-NP-28 accumulator as hard-floor-triggering receipts (reliability < ε_hard).

**VII. System 7 — NKSVG-CR: VeriGate Compression Gate (FIG. 2)**

The gate runs as a middleware layer on any API endpoint receiving compressed payloads. For each
incoming compressed payload with an accompanying NKSCV-CR receipt, the gate checks:
1. `SHA-256(received_payload) == NKSCV-CR.compressed_hash`
2. `NKSCV-CR.crta_tag` is a valid chain continuation from the node's last known crta_tag
3. `NKSCV-CR.node_id` is in the registered node registry
4. `NKSCV-CR.sequence_number > last_seen_seq[node_id]` (replay protection)

If all four checks pass: NKSVG-CR = { verdict: "PASSED", payload_hash, nkscv_receipt_id, node_id,
crta_tag chaining NKSCV-CR }. If any check fails: NKSVG-CR = { verdict: "REJECTED", reject_reason,
... }. Rejected payloads are dropped and logged as CRTA events; they do not reach the consumer.

**VIII. System 8 — NKSCS-CR: Codebook Sovereignty (FIG. 5)**

Every codebook — whether produced by the offline builder or by auto-calibration — generates:
```
NKSCS-CR = {
  training_vectors_hash = SHA-256(serialized training vectors),
  gcq_iterations,
  codebook_hash = SHA-256(codebook.json),
  centroid_count: 16,
  centroids: [array of 16 centroid vectors],
  prev_codebook_hash,  // null for genesis codebook
  derivation_proof: "GCQ(training_vectors_hash, gcq_iterations) → codebook_hash",
  issued_at
}
```
Any party holding the training data and gcq_iterations can reproduce the codebook and verify
codebook_hash. The centroid list is embedded in the receipt so the codebook contents are
permanently recorded even if the `.nucleus/codebook.json` file is later modified.

**IX. System 9 — NKSOF-CR: Offline-First Sovereignty (FIG. 6)**

When the VeriGate relay endpoint is unreachable, NKSCV-CR and NKSRT-CR receipts are appended
to an offline queue file (`.nucleus/offline-queue.jsonl`). After each append, the queue Merkle
root is recomputed: `queue_root = MerkleRoot({all receipts in queue})`. NKSOF-CR is emitted
periodically and whenever queue state changes:
```
NKSOF-CR = {
  queue_root, queue_depth, oldest_receipt_age_s,
  state: "QUEUING" | "RELAYING" | "RELAYED",
  relay_crta_tag,  // present only in RELAYED state
  relay_duration_ms, receipts_relayed  // present only in RELAYED state
}
```
On reconnect, the queue is replayed in sequence order to the VeriGate relay. After relay completes,
NKSOF-CR is updated to RELAYED state. A verifier holding queue_root can confirm no receipt was
added, removed, or reordered while offline.

**X. NKSSD-CR — Nucleus KISS Sovereignty Declaration**

```
NKSSD-CR = SHA-256(
  NKSIB-CR ∥ NKSSB-CR ∥ NKSAC-CR ∥ NKSCV-CR ∥ NKSRT-CR ∥
  NKSRX-CR ∥ NKSVG-CR ∥ NKSCS-CR ∥ NKSOF-CR ∥
  nucleus_version ∥ codebook_hash ∥ node_id
)
```

---

### CLAIMS

1.  A computer-implemented method for attested compression bootstrapping, comprising: reading
    compression service configuration from environment variables with auto-generated defaults for
    absent values; building a codebook if no codebook file is present, or loading and verifying an
    existing codebook file; writing service configuration files and operating-system service units;
    starting compression encoder and decoder services; polling health endpoints of the started
    services; and emitting a bootstrap receipt comprising a node identifier, service mode, a
    content-address hash of the codebook, health status of each service, and installation duration,
    wherein the receipt is emitted only if at least one health endpoint responds successfully,
    such that the receipt constitutes a cryptographic attestation that the compression services are
    live and configured with a known codebook.

2.  A computer-implemented method for content-addressed compression bundle verification,
    comprising: producing a bundle archive comprising a compiled compression encoder, a compiled
    compression decoder, a codebook file, and vendored runtime dependencies; computing a bundle
    hash as a cryptographic hash of the bundle archive; publishing the bundle hash alongside the
    bundle archive; and emitting a bundle receipt comprising the bundle hash, a separate
    content-address hash of the codebook, the encoder version, and the decoder version; wherein a
    receiving node verifies the bundle hash before extracting the bundle archive, and refuses
    extraction if verification fails.

3.  A computer-implemented method for live-data codebook auto-calibration, comprising: on first
    startup without an existing codebook file, capturing a burst of live data packets from a data
    stream; extracting fixed-width blocks from the captured packets; running a codebook
    optimization algorithm on the extracted blocks to produce a set of centroids minimizing
    distortion; writing the resulting codebook to a codebook file; and emitting a calibration
    receipt comprising a hash of the training data, the number of optimization iterations, a hash
    of the resulting codebook, and a distortion reduction percentage; wherein subsequent
    recalibrations chain the calibration receipt to the previous via a previous-codebook-hash field.

4.  A computer-implemented method for per-operation compression verification, comprising: for
    each compression encode operation, computing a first cryptographic hash of the plaintext input
    and a second cryptographic hash of the compressed output; emitting a compression receipt
    comprising the first hash, the second hash, a compression ratio, a session identifier, a
    monotonically increasing sequence number, a codec version identifier, and a chaining tag
    computed as a cryptographic hash of the receipt and a previous chaining tag; and providing the
    compression receipt alongside the compressed output such that a receiving node can verify the
    compressed output matches the second hash before attempting decompression.

5.  The method of claim 4, wherein the chaining tag makes deletion attacks detectable by any
    auditor holding the receipt chain, because gaps in the monotonically increasing sequence
    numbers are observable.

6.  A computer-implemented method for compression round-trip attestation, comprising: after a
    decompression decode operation, computing a cryptographic hash of the decoded output;
    comparing the decoded output hash to the original input hash recorded in a compression receipt
    from the matching encode operation; determining a reconstruction verdict as one of: lossless,
    declared-lossy with bounded reconstruction error, or reconstruction-failure; emitting a
    round-trip receipt comprising the encode receipt identifier, the original input hash, the
    decoded output hash, a round-trip latency, and the reconstruction verdict; wherein a
    reconstruction-failure verdict propagates to a downstream gate that rejects subsequent
    compressed payloads from the same session.

7.  A computer-implemented method for RTOS-integrated compression timing attestation,
    comprising: registering a compression encoder and decoder each as operating-system tasks with
    a declared worst-case execution time bound; reading a task timer before and after each
    compression encode and decode operation; computing whether the actual execution time exceeds
    the declared bound; emitting a timing receipt comprising the task identifier, the declared
    bound, the actual execution time, a within-bound boolean, a verdict of WCET-OK or
    WCET-VIOLATION, a real-time clock tick, and a chaining tag integrating the timing receipt
    into a real-time operating system receipt chain.

8.  A computer-implemented method for verified compression gating, comprising: requiring that
    each compressed payload presented to a consumer be accompanied by a compression receipt from a
    registered compression encoder; verifying that a cryptographic hash of the compressed payload
    matches a compressed-output hash in the compression receipt; verifying that the receipt's
    chaining tag is a valid continuation from the last known chaining tag for the issuing encoder;
    verifying that the encoder identifier is in a registered encoder registry; verifying that the
    receipt sequence number is greater than the last observed sequence number for the encoder;
    emitting a gate receipt with verdict PASSED or REJECTED; and forwarding the compressed payload
    to the consumer only on PASSED verdict, dropping it and logging a REJECTED event on failure.

9.  A computer-implemented method for reproducible codebook sovereignty, comprising: when
    producing a codebook from a training procedure, computing a hash of the serialized training
    data and recording the number of optimization iterations; emitting a codebook sovereignty
    receipt comprising the training data hash, the iteration count, a complete list of codebook
    centroids, a hash of the codebook file, and a hash of any previous codebook file; wherein any
    party holding the training data and iteration count can reproduce the codebook independently
    and verify the codebook file hash without trusting the build system.

10. A computer-implemented method for offline-first compression receipt sovereignty, comprising:
    when a receipt relay endpoint is unreachable, writing compression receipts to a local
    append-only queue file; after each append, recomputing a Merkle root over all queued receipts;
    emitting an offline sovereignty receipt comprising the Merkle root, a queue depth, an age of
    the oldest queued receipt, and a state indicator; on reconnection, replaying the queue in
    sequence order to the relay endpoint; emitting a relay-completion sovereignty receipt recording
    the number of receipts relayed and relay duration; wherein the Merkle root enables any verifier
    to confirm the queue was not tampered with, reordered, or truncated while offline.

11. The method of claim 10, wherein the Merkle root is computed after each append so that any
    modification to any previously queued receipt changes the Merkle root and is detectable.

12. A system comprising one or more processors and memory storing instructions for any of: zero-
    interaction compression service bootstrapping with a health-gated bootstrap receipt; content-
    addressed bundle verification; live-data codebook auto-calibration; per-operation compression
    verification with CRTA chaining; round-trip reconstruction attestation; RTOS worst-case
    execution time receipt integration; VeriGate gate rejection for unverified compressed data;
    reproducible codebook sovereignty with centroid list embedding; and offline-first Merkle-
    anchored compression receipt queuing.

13. A non-transitory computer-readable medium storing instructions for performing the methods
    of claims 1, 2, 3, 4, 6, 7, 8, 9, or 10.

---

### ABSTRACT

Nine attested compression inventions form the Nucleus KISS Sovereignty Suite. A zero-interaction
installer reads environment variables and emits a bootstrap receipt proving services are live. A
content-addressed bundle eliminates network access at deployment. Auto-calibration adapts the
codebook to the live data stream without operator input. Per-operation compression verification
receipts record original and compressed hashes with CRTA chaining, enabling downstream integrity
verification before decompression. Round-trip attestation receipts prove correct reconstruction
with LOSSLESS, LOSSY-DECLARED, or RECONSTRUCTION-FAILURE verdicts. RTOS task integration
receipts make compression worst-case execution time a receipted, auditable claim. A VeriGate gate
rejects compressed data lacking a valid compression receipt from a registered encoder. Codebook
sovereignty receipts make codebook derivation independently reproducible. Offline-first queuing
uses a Merkle root to prove receipt queue integrity during disconnection.

*(Abstract: 134 words)*

---

## PART B — DRAWINGS

- FIG. 1: System overview — KISS installer, sovereign bundle, auto-calibration, NKSSD-CR terminal
- FIG. 2: Compression attestation pipeline — NKSCV-CR encode → NKSVG-CR gate
- FIG. 3: Round-trip attestation — NKSCV-CR + NKSRT-CR chain, verdict states
- FIG. 4: RTOS task integration — NKSRX-CR WCET bounds and violation detection
- FIG. 5: Codebook sovereignty — NKSCS-CR derivation proof and lineage chain
- FIG. 6: Offline-first queue — NKSOF-CR Merkle root, relay completion, NKSSD-CR terminal

Total drawing sheets: **6**. Suggested figure for publication: **FIG. 2**.

---

## PART C — APPLICATION DATA SHEET

- **Title:** (as above)
- **Inventor:** James Michael Collins — 3509 E 4th St, Russellville, AR 72802, USA
- **Attorney docket no.:** GP-NP-61
- **Domestic benefit:** CIP of GP-NP-28, GP-NP-59, GP-NP-60, FAM-NCA (all filed 2026-07-07 / 2026-08-01)
- **Drawing sheets:** 6 · **Suggested figure for publication:** FIG. 2

---

## PART D — NON-OBVIOUSNESS RECORD *(prosecution support — DO NOT file)*

**Why non-obvious.** No prior art: (a) gates compressed data on a per-operation compression
receipt from a registered codec, requiring receipt verification before decompression; (b) makes
compression round-trip reconstruction correctness a cryptographically attested claim; (c) integrates
compression codec WCET bounds as receipted, chain-verifiable events in a compliance receipt
sequence; (d) makes codebook derivation reproducibly auditable by embedding the full centroid list
and training data hash in the sovereignty receipt; (e) applies a Merkle root to an offline
compression receipt queue so any verifier can confirm queue integrity without connectivity.
Each is a non-obvious adaptation of established verifiable-computing techniques to the specific
structure of the GCQ codebook codec.

---

## PART E — IDS REFERENCES

- GP-NP-28 (co-pending; Attestation Composition Algebra / Trust Monoid)
- GP-NP-59 (co-pending; FAM-ACA Extensions)
- GP-NP-60 (co-pending; FAM-ZKP)
- FAM-NCA (co-pending; Nucleus Codec Attestation Suite)
- Linde, Buzo, Gray (1980), "An Algorithm for Vector Quantizer Design" (LBG algorithm)
- Gersho, Gray (1992), "Vector Quantization and Signal Compression" (GCQ foundations)
- NIST SP 800-53 Rev 5 (AU-10, SI-7, SC-28)
- CMMC Level 2 (CM.2.061, CM.3.068, SI.1.210, AU.3.045)
- IEC 61508 (SIL-3 timing requirements)
- DO-178C (DAL-A software integrity)
- Applicant's own public disclosures (§102(b)(1)(A) grace period)
