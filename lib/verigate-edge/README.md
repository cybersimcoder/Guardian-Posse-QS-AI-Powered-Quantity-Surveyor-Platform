# verigate

An edge verification gate for NeurPac-decoded autonomy data — the Leap C
prototype proposed in the DARPA DSO BAA abstract. It answers one question at the
point of decode: **can this decoded payload be trusted enough to act on?**

This is an honest R&D prototype. Read [Real vs. stubbed](#real-vs-stubbed)
before quoting anything.

## Two-tier architecture (hard split)

The split is deliberate and enforced by package boundaries.

### Edge tier — `@workspace/verigate-edge` (this package)

The hot path. Deterministic, dependency-light (depends only on
`@workspace/verigate-contract`), and runs anywhere — Node, browser, or an
embedded runtime. For every decoded `PayloadEnvelope` it runs five ordered
checks and emits a **digest-stamped `AttestationReceipt`** (the digest is a
non-keyed SHA-256 — tamper-evidence, **not** authentication):

1. `codebook.known` — is the codebook id recognized?
2. `schema.shape` — does the payload match the declared schema?
3. `range.bounds` — are field values physically possible? (hard)
4. `drift.version` — is the codebook version in the accepted set? (soft)
5. `corruption.checksum` — does the self-checksum match? (hard)

The verdict is one of `verified` / `caveated` / `rejected`, with a confidence
score. Hard failures force `rejected`; soft failures cap at `caveated`.

### Core tier — `verigate-core` (in `@workspace/api-server`)

The deferred path. Runs **off the hot path** on receipts that the edge flagged,
rejected, or sampled. It re-examines them with independent agents
(integrity auditor, drift auditor, injection adversary, provenance/confidence),
a **deterministic reconciliation layer** that the agents cannot override, an
honest calibration pass, and a replay-stability check. This mirrors the
kojie.works verification pattern (independent agents → reconciliation that caps
confidence on dissent → calibrated confidence → replay stability).

```
decode → [EDGE: 5 checks → digest-stamped receipt]  ──act/drop now──▶
                       │ flagged / rejected / sampled
                       ▼
            [CORE: agents → reconcile → calibrate → replay] ──audit / threshold feedback──▶
```

## Run it

From the repo root:

```bash
# Verify one synthetic envelope of each scenario, print receipts
pnpm --filter @workspace/verigate-edge run verify

# Verify a single scenario
pnpm --filter @workspace/verigate-edge exec tsx ./src/cli.ts corrupted

# Verify an envelope from stdin
cat envelope.json | pnpm --filter @workspace/verigate-edge exec tsx ./src/cli.ts -

# Latency benchmark (percentiles vs the <1 ms target)
pnpm --filter @workspace/verigate-edge run bench
```

The core tier is exercised over HTTP once `api-server` is running:

```bash
curl -s localhost:8080/api/verigate/deep-check \
  -H 'content-type: application/json' \
  -d @uplink.json          # { receipt, reason, payload? }

curl -s localhost:8080/api/verigate/runs?limit=10
```

A clickable demo lives in the **Verified Legal AI** app at `/verigate`: it pushes
synthetic telemetry through the edge tier in the browser, shows the receipts and
per-call latency, and uplinks flagged/rejected receipts to the core tier.

## Synthetic scenarios

`makeTrack(kind)` builds a Link 16-class track envelope:

| scenario    | what it models                         | expected edge verdict |
| ----------- | -------------------------------------- | --------------------- |
| `clean`     | valid track, current codebook          | `verified`            |
| `drifted`   | unknown codebook version               | `caveated` (soft)     |
| `corrupted` | field mutated after checksum           | `rejected` (hard)     |
| `injected`  | physically impossible value            | `rejected` (hard)     |

## Real vs. stubbed

**Real, and runs locally:**

- The five edge checks and the verdict/confidence derivation.
- SHA-256 canonicalization, hashing, and receipt digest/verification
  (non-keyed integrity checksum — tamper-evidence, not authentication)
  (the sha256 implementation is verified against NIST test vectors).
- The deterministic reconciliation layer in the core tier — including the rule
  that any hard integrity or adversarial failure forces `rejected`, which the
  agents cannot override.
- Replay stability (the core re-runs and must reproduce the verdict).

**Stubbed / synthetic — does NOT claim research results:**

- **Telemetry is synthetic.** There is no real NeurPac decoder wired in; the
  envelopes are generated.
- **The core "agents" are deterministic heuristics** over the receipt and
  payload, **not LLM-grounded**. Re-grounding consensus in real decoded-telemetry
  models is the Leap C research, not something this prototype has done.
- **Calibration is an honest pass-through** (calibrated == reconciled). There is
  no fitted golden eval set yet; Platt scaling would slot in here.
- **Latency is a measured target on the host**, not a fielded guarantee. The
  benchmark reports the percentiles so the `<1 ms` budget can be checked locally.

## Gap analysis & proposed work (Guardian Posse, LLC)

The current gate verifies the **decoded payload**. The largest unaddressed gap is
that it does **not** verify the **codeword round-trip** — that the codebook
codeword the decoder consumed is bit-identical to the codeword the encoder
emitted. A drifted or substituted codebook can decode to a structurally valid
payload that silently differs from the source and passes all five checks today.

### Proposed: Codeword Round-Trip Attestation (CRTA)

A sixth check, `codeword.roundtrip`, run **at the decode window** (in real time,
not against an at-rest document):

1. The **encoder** stamps each codeword block with a compact **keyed** tag — a
   MAC over `(codebook id, codebook version, codeword bits, sequence)` — carried
   alongside the compacted stream.
2. At decode, verigate recomputes the tag from the codeword the decoder
   **actually** consumed and the locally-provisioned codebook, and the
   multi-agent layer reaches consensus that `encoder-tag == decoder-recomputed-tag`.
3. Any mismatch is **rejected at the decode boundary**, before the payload is
   acted on.

**Honest scope:** CRTA requires encoder-side cooperation to emit the tag and a
shared key (true authentication, unlike today's non-keyed digest). It is a
**proposal**, not built.

### Adjacent gaps and opportunities

- **Authenticity (real signing).** The receipt `digest` is non-keyed
  tamper-evidence. Per-node **Ed25519 signing** gives real provenance.
- **Signed codebook manifest.** Codebook drift is only `soft` today. Provision a
  signed manifest (issuer + hash + version) and **refuse unknown/unsigned
  codebook hashes** to close codebook substitution.
- **Sequence / replay integrity.** No monotonic sequence or nonce check — a
  replayed or reordered codeword block passes. Add a **per-stream sequence/nonce
  window**.
- **Mandatory self-checksum.** `corruption.*` passes as informational when no
  checksum is present. Require the encoder to always emit one, else cap
  confidence.
- **Real decoder adapter.** Telemetry is synthetic; wire an adapter to a real
  NeurPac decoder output.
- **Calibration golden set.** Confidence is an honest pass-through; fit Platt
  scaling on a labeled eval set for true probability.
- **Key management / enclave.** MAC keys and codebook generation belong in
  approved secure enclaves / air-gapped environments per deployment.

## Contract

`@workspace/verigate-contract` is the shared, versioned schema package
(`CONTRACT_VERSION`). Both tiers depend on it so a receipt produced at the edge
is exactly the receipt the core verifies. It carries zod schemas + types,
canonicalization, and the sha256/digest/verify helpers — pure, with no Node-only
dependencies, so the edge tier can run in any runtime.
