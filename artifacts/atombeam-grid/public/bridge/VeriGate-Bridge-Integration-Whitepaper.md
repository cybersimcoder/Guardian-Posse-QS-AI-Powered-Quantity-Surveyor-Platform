# VeriGate Bridge — Live-Data Integration & RTOS Port

**Document:** VG-BRIDGE-WP · rev. A
**Status:** Engineering white paper + integration checklist
**Audience:** encoder/decoder engineers, SDK engineers, core/ops, embedded/RTOS engineers

> **Honesty note (read first).** This document describes how to take the VeriGate
> attestation chain from its current state — a real, runnable command-line demo on
> *synthetic* data — to a *live* deployment, and what an RTOS port would require. It
> separates **what exists today** from **what must be built**. Nothing here claims a
> capability that is not in the repository. The on-page `/bridge` visualization is a
> *proposed design* and is not implemented; this paper is the spec behind it.

---

## 0. Plain-language explainer (start here if the rest looks dense)

VeriGate answers one question: **"can I trust this decoded message?"** It does that
in four hops. Picture a letter arriving at a guard post:

1. **EDGE — the guard at the door.** A message comes off the decoder. A small,
   fast, deterministic checker (the "gate") runs a fixed list of sanity checks on
   it — is the format right, is the value physically possible, does it agree with
   itself — and stamps a **receipt** describing what it saw. This runs in
   microseconds and never phones home.

2. **UPLINK — filing the receipt.** The receipt is sent to a central **ledger** so
   there's a record. Only suspicious or sampled messages also send the full payload
   along for a second look.

3. **CORE — the independent auditor.** The central tier does **not** trust the
   receipt. It takes the *original payload* and **re-derives the verdict from
   scratch**. If its answer matches the edge's, you have two independent witnesses.
   This re-derivation — not the receipt's checksum — is the real integrity
   guarantee.

4. **BRIDGE — telling a partner system.** Optionally, the result is relayed to an
   external partner platform (Guardian Posse). This stays **switched off** until
   it's both keyed locally *and* the remote side agrees to accept it.

**The single most important honesty point:** the receipt carries a `digest` — a
plain SHA-256 checksum. A checksum proves the receipt **wasn't accidentally
corrupted in transit**. It does **not** prove **who wrote it**, because anyone can
compute the same checksum. Detecting tampering and proving authorship are different
problems. Today VeriGate solves the first with the digest and the second with
*re-derivation at the core*. Cryptographic authorship (signing each receipt) is
listed below as future work.

**What's real vs. pretend right now:**

| Thing | Today |
|---|---|
| The edge gate, the checks, the scoring math | **Real** — runs in `pnpm demo:verigate` |
| The core re-derivation + ledger API | **Real** — server endpoints exist |
| The *messages* being checked | **Synthetic** — hand-made test tracks (`makeTrack`) |
| The codeword authentication keys | **Demo key**, co-located, non-FIPS |
| Per-receipt cryptographic signature | **Not built** — re-derivation stands in for it |
| The `/bridge` web visualization | **Not built** — proposed design only |
| The external Guardian Posse relay | **Dormant** — remote returns HTTP 403 |
| Anything running on an actual RTOS | **Not built** — host-only today |

"Going live" means three different teams each replace one *pretend* with one *real*
thing. The rest of this paper is the precise list.

---

## 1. The data contract (the shapes everyone must agree on)

All tiers share one set of wire schemas (`@workspace/verigate-contract`). Neither
tier imports the other; both import these. The three that matter for live data:

### 1.1 `PayloadEnvelope` — a decoded message handed to the gate
```
payloadId     string   stable id of this decoded message
codebook      { id, version, sourceNode }   which codebook the decoder used
schemaId      string   protocol/schema of `data` (e.g. "link16.j2.2")
decodedAt     string   ISO-8601 decode timestamp
data          record   the decoded fields            ← TODAY: synthetic
decodedBytes? number   size of the decoded payload   ← drift/consistency heuristic
codeword?     CRTA     keyed codeword attestation (see 1.2)
```

### 1.2 `CodewordAttestation` (CRTA) — the *real* authentication seam
```
keyId     string   which shared key the verifier recomputes the tag with
bits      string   the codeword block the decoder consumed  ← TODAY: synthetic hex
sequence  number   monotonic block number (binds ordering, resists replay)
tag       string   HMAC-SHA256(key, {codebookId, codebookVersion, bits, sequence})
```
The encoder stamps `tag`. At the decode window the verifier recomputes it from the
codeword the decoder *actually consumed* and accepts only on agreement. Unlike the
digest, this is a **keyed** binding of codeword ↔ codebook. **Scope today:** `bits`
are synthetic stand-ins and the key is a co-located demo key. Real deployments
provision per-link keys out of band.

### 1.3 `AttestationReceipt` — what the gate emits
```
receiptId, contractVersion, inputHash (SHA-256 of the envelope),
codebookVersion, checksRun[], verdict, confidence, latencyMicros, issuedAt,
digest    SHA-256 over the receipt body  ← corruption-EVIDENCE, NOT authentication
```
> `digest` is non-keyed and therefore forgeable. It detects accidental corruption,
> not forgery. Authenticity (per-node Ed25519 signing) is future work; the core's
> integrity guarantee comes from **re-deriving** the verdict, not from trusting this
> digest.

---

## 2. Concrete integration checklist

Check each box only when the item produces **real** data, not a stand-in.

### 2.1 Decoder team — emit a real `PayloadEnvelope`
- [ ] Replace `makeTrack()` synthetic source with the real decode output path.
- [ ] Populate `data` with the **actual decoded fields** (the core deliverable).
- [ ] Populate `codebook {id, version, sourceNode}` from the codec runtime — the
      codebook the decoder *actually* used, not a literal.
- [ ] Populate `decodedBytes` with the real decoded size (feeds drift heuristics).
- [ ] Populate `schemaId`, `decodedAt`, `payloadId` from the real message.
- [ ] Capture the **actual codeword `bits` consumed** + `sequence` for the CRTA.

### 2.2 Encoder team — produce a real CRTA
- [ ] At encode time, compute `tag = HMAC(key, {codebookId, codebookVersion, bits,
      sequence})` over the **real** codeword block and a monotonic `sequence`.
- [ ] Emit `keyId` so the verifier can resolve the matching key.
- [ ] Guarantee `sequence` monotonicity per link (replay resistance).

### 2.3 SDK / key-management team
- [ ] Replace the co-located demo key with **per-link keys provisioned out of band**
      (back the existing `keyId` indirection with a real provisioning interface).
- [ ] Add key rotation + revocation.
- [ ] Move off non-FIPS software HMAC if the deployment requires a validated module.
- [ ] Wire the call path: decoder → `verifyPayload(envelope)` → POST receipt to the
      core `/verigate/receipts`; include the payload for `rejected`/`flagged`.
- [ ] (Future, for true authorship) add a per-node signing identity and a signature
      field so receipts are **signed**, not just digested.

### 2.4 Core / ops team
- [ ] Confirm `/verigate/receipts` + deep-check endpoints accept the real traffic.
- [ ] Set the `VerifierConfig` / `VtsPolicy` from the **real** codec/protocol:
      codebook accept-set (current vs drift versions), schema registry, check
      weights, `epsHard`/`epsSoft`, `rhoFloor`, and the `fastPathBudgetMicros`.
- [ ] **Re-calibrate on real data.** Today's thresholds are tuned on synthetic data;
      this is an honest pass-through, not a fitted golden set.
- [ ] To activate the BRIDGE: set `CROSS_PLATFORM_SSO_SECRET` on the core **and**
      get the remote Fleet API to accept the relay session (currently HTTP 403).

### 2.5 Flip the page to live (smallest step, do last)
- [ ] Swap the `/bridge` static constants for `fetch` of real receipts +
      `/verigate/relay-status`.
- [ ] Flip the `illustrative` / `proposed` seals to live labels.
- [ ] Keep every honesty disclosure block; change **labels only** when wiring is
      actually real.

---

## 3. RTOS implementation

> **Honest starting point.** The repo's `atombeam-codec-harness` proves a
> **portability boundary + codec correctness on the build host only** — it is *not*
> execution on an RTOS or certification for one. The SDK validator reports
> **signals, not a certification** (zero findings ≠ portable). The work below is a
> real embedded port, not a config flip.

### 3.1 A freestanding edge gate
- [x] Reimplement the gate in C/C++ (or Rust `no_std`): **no heap on the hot path**,
      no OS/libc beyond freestanding (`memcpy/memset/memmove/memcmp`), typically no
      exceptions/RTTI. Reuse the harness's **allowlist** symbol/include scan as the
      boundary check (allowlist, never blacklist — a blacklist can pass while missing
      a real dependency). **Done in-repo:** `abgate.cpp` implements the seven checks,
      verdict derivation, the VTS combiner, and the native canonical input-hash /
      digest with **zero** undefined symbols outside the `memcpy/memmove/memset/memcmp`
      allowlist and includes only `<cstdint>/<cstddef>`. It compiles under the same
      strict freestanding flags as the codec core and is wired into the portability
      gate, which exercises clean / stale / corrupted / forged / incoherent inputs
      and verifies the verdicts and confidence ordering on every run.
- [x] Replace dynamic schemas: `data` becomes a **fixed-size typed struct** over a
      fixed wire format. Zod/JSON validation is host-only. **Done in-repo:** the
      freestanding config uses fixed-capacity codebook/schema/rule tables and a
      bounded canonical buffer; no dynamic allocation.
- [x] Make execution **bounded and deterministic**: same input → same output; the
      VTS combiner (weighted geometric mean in the log domain) needs fixed-point or
      carefully bounded float; every check is O(bounded). **Done in-repo:** `ln`/`exp`
      are caller-injected through a math vtable, the combiner clamps to
      `[epsHard, 1]`, and the gate's determinism check confirms a stable
      digest / receiptId / confidence across repeated calls.
- [ ] Establish a measured **WCET that fits the budget on the target hardware** —
      not the host's `withinBudget` flag. **Still required:** the in-repo proof is
      build-host only; on-target timing is unproven.

The freestanding gate is real and gate-verified on the build host:
`native/atombeam-codec-harness/include/abgate/abgate.hpp` (interface) +
`native/atombeam-codec-harness/src/abgate.cpp` (implementation). This is **not**
execution on an RTOS — it pins the on-target API shape and logic, host-verified;
3.2–3.5 below are still required for an actual target.

### 3.2 Crypto on-target
- [ ] Provide HMAC-SHA256 (CRTA) and, for future signing, Ed25519, via a vetted
      embedded crypto path: mbedTLS / wolfSSL, or a **hardware crypto / secure
      element**. Today's HMAC is non-FIPS software.
- [ ] Store keys in **secure storage** (TrustZone / secure element), not co-located.
- [ ] Inject crypto through the gate's function-pointer seam so the gate core stays
      freestanding and the target chooses the implementation.

### 3.3 The on-target validation ladder (the real proof)
1. [ ] **Cross-compile clean** with the target toolchain/arch.
2. [ ] **RTOS conformance suite:** Zephyr `ztest`/`twister`, ARM CMSIS-RTOS2
       validation, or the target's own regime.
3. [ ] **Hardware timing + footprint:** measured WCET, stack high-water, ROM/RAM
       within budget.
> Only after all three can you claim "runs on target." The static scan/harness are
> the *preconditions*, not the finish line.

### 3.4 Certification posture belongs to the target, not AtomBeam
- [ ] If DO-178C / ASIL D / EAL6+ is required, that is each RTOS's regime (VxWorks
      Cert, QNX Safety, INTEGRITY-178). The gate reproduces those as criteria; the
      codec does not inherit them. Keep AtomBeam's status
      (boundary / precondition / unproven / conditional) separate from the target's
      cert (certified / pursuing / qualifiable / uncertified).

### 3.5 Transport from a constrained node
- [ ] `/verigate/receipts` assumes HTTP/JSON. A constrained, intermittently-connected
      node needs a **compact binary receipt + store-and-forward buffering** in the
      SDK. The "produce at the edge, uplink when connectivity allows" model already
      fits — the SDK supplies the transport and queue.

---

## 4. Honesty boundaries (do not weaken in any derived material)

- The receipt **digest is corruption-evidence, not authentication** (forgeable).
- The CRTA is a keyed binding but uses a **demo co-located key** and **synthetic
  `bits`** today; non-FIPS software HMAC.
- The **core's re-derivation** is the real integrity guarantee, not the digest.
- Core agents are **deterministic heuristics**, not LLM-grounded; calibration is an
  honest pass-through (no fitted golden set).
- The reference codec is **not AtomBeam's proprietary production codec**.
- The portability harness proves a **boundary + correctness on the build host
  only**; the SDK scan reports **signals, not certification** — zero findings ≠
  portable.
- The Guardian Posse bridge is **dormant** until keyed locally and accepted remotely.

---

*VG-BRIDGE-WP · rev. A — describes proposed/future work alongside what exists today;
labels change only when the wiring is actually real.*
