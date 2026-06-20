# Invention #07 — Legal Citation Round-Trip Attestation (LCRA)

**Status:** disclosure-ready  
**Stage:** disclosure-ready → attorney-review pending  
**Inventor(s):** James Michael Collins  
**Conception date:** 2026-06-20  
**Related inventions:** #01 (CRTA — structural analog), #04 (Verified Legal AI replay-identity), #06 (Adversarial-Verifier Duality), #09 (LCRA groundedness fraction is one signal that a #09-certified pipeline could certify as a sub-score)

---

## One-sentence summary

A keyed HMAC mechanism that cryptographically binds each AI-generated legal citation to the specific corpus document it was grounded against at retrieval time, making corpus drift, citation reordering, and citation forgery all independently detectable.

---

## Problem this solves

Large-language-model legal analysis tools routinely hallucinate citations — they produce authority references that do not exist, have been overruled, or have been misread.  The state of the art addresses this by "grounding" the model output against a retrieval corpus: authorities that match a corpus passage are labeled "grounded."  

Three failure modes remain undetected by existing grounding approaches:

1. **Corpus drift** — the cited document is updated, superseded, or removed from the corpus after the run is recorded.  The grounding label in the stored receipt no longer corresponds to what the corpus actually says.
2. **Citation reordering** — citations are shuffled after generation (e.g., by a downstream display layer or a malicious API proxy).  Existing receipts carry no ordering proof.
3. **Citation forgery** — an authority is claimed as grounded in a stored receipt, but was not actually in the corpus at verification time (a receipt that was tampered or fabricated).

No existing legal AI product (including enterprise Claude deployments, Harvey, Lexis+ AI, or Westlaw Precision AI) produces a keyed cryptographic binding of citations to corpus content.

---

## Method

### Tag computation

For each grounded citation in a verified legal answer, the encoding system computes:

```
lcraTag = HMAC-SHA256(key, canonical({
  queryHash:    SHA-256(question || jurisdiction || effectiveConfig),
  docId:        corpus document identifier,
  contentHash:  SHA-256(corpus passage body at retrieval time),
  citationText: normalized authority identifier,
  position:     0-indexed citation position in the verified answer,
  prevTag?:     tag of the preceding grounded citation (chain variant),
}))
```

The output is an `LcraAttestation` record stored alongside the verification receipt.

### Chain variant

When `prevTag` is supplied (the chain variant), the tag is an iterative HMAC chain:

```
tag_0 = HMAC(key, {queryHash, docId_0, contentHash_0, text_0, pos=0})
tag_1 = HMAC(key, {queryHash, docId_1, contentHash_1, text_1, pos=1, prevTag: tag_0})
tag_N = HMAC(key, {..., prevTag: tag_{N-1}})
```

This makes citation reordering detectable: to produce a valid chain in a different order, the adversary must recompute all tags from the reordering point forward — which requires the HMAC key.

### Audit / verification

At audit time, the verifier:
1. Retrieves the corpus document by `docId`.
2. Recomputes `contentHash = SHA-256(current passage body)`.
3. Recomputes `lcraTag` from the stored fields + current contentHash.
4. Compares to the stored tag.

A mismatch → one of the three failure modes has occurred (drift, reorder, forgery).

---

## Formal properties

Proved in Isabelle/HOL with no `sorry` items (`formal/LegalVerify/LCRA_Properties.thy`):

| Theorem | Statement |
|---|---|
| `lcra_drift_detectable` | `c ≠ c' ⟹ lcraTag(k,q,d,c,p,v) ≠ lcraTag(k,q,d,c',p,v)` — content-hash change detected |
| `lcra_query_drift_detectable` | `q ≠ q' ⟹ tags differ` — receipt cannot be re-attributed to a different run |
| `lcra_chain_link_correct` | Valid chain ⟹ each link's tag equals the HMAC recomputation |
| `lcra_chain_prev_link` | Valid chain ⟹ each link's prevTag equals the preceding link's tag |
| `lcra_groundedness_bounded` | Weighted groundedness fraction ∈ [0, 1] |
| `lcra_adversarial_dual` | Highest-weight citation = adversary's optimal removal target = repair priority |

---

## Novelty over prior art

| Prior art | Gap LCRA fills |
|---|---|
| Retrieval-Augmented Generation (RAG) grounding | Labels citations "grounded" but no keyed binding — drift and forgery undetected |
| Enterprise Claude / GPT-4 tool-use with source citations | No HMAC; no corpus content hash; no ordering proof |
| Blockchain document hashing (e.g., docuSign) | Not applied at the citation level; no queryHash binding; no chain ordering |
| CRTA (Invention #01) | CRTA binds codeword↔codebook for telemetry; LCRA applies the same structure to citations↔corpus for legal text — different domain, different binding fields |

The novel combination is: keyed HMAC + corpus contentHash + queryHash + position in a chain structure, applied at the individual-citation level within a two-pass AI verification system.

---

## Implementation

- **Primitive:** `lib/verigate-contract/src/lcra.ts` — `lcraTag()`, `LcraTagInput`, `LcraAttestation`
- **Runtime:** `artifacts/api-server/src/services/legalVerifyEngine.ts` — computes `lcraChain[]` for each run; included in the engine output alongside `groundedCitations`
- **Demo key:** `DEMO_LCRA_KEY` in `lcra.ts` — 32-byte hex; production deployments provision per-deployment keys out of band
- **Formal proofs:** `formal/LegalVerify/LCRA_Properties.thy`
- **Related schema:** `lib/verigate-contract/src/index.ts` (LCRA exports)

---

## Scope and honest disclosures

- `contentHash = SHA-256(passage body text)` is a structural, not semantic, binding.  Paraphrase (semantically equivalent text) is NOT detected.
- The chain binds ordering but does not independently verify that the stated `prevTag` was the actual previous grounded citation without buffering state (same limitation as CRTA Chain Binding).
- HMAC key security follows from HMAC-SHA256 PRF assumption under the key; quantum resistance is not evaluated.
- The system does NOT verify that citations are good law, that the legal analysis is correct, or that the cited authority supports the cited proposition — those are handled by the 4-agent audit layer (Invention #04).

---

## Community-service framing

Law firms that use enterprise LLM platforms (internal Claude, GPT-4, co-pilot tools) cannot currently prove that a stored AI output cited real corpus documents at the time it was generated.  LCRA provides that proof — any firm can verify: (a) the citation was in their corpus at run time, (b) the corpus has not changed since, and (c) the citations appear in the generated order.

This is especially valuable for:
- **Matter-linked verification**: when `queryHash` includes a `matterId`, each LCRA receipt is per-matter, enabling CRM-integrated audit trails.
- **Spreadsheet-to-digital provenance**: when a firm's case management spreadsheet is digitized and uploaded as corpus, LCRA binds AI analyses to the specific spreadsheet rows cited.
- **Regulatory submission backup**: LCRA receipts provide a machine-checkable audit trail for AI-assisted briefs, motions, or regulatory filings.

---

## TODO before attorney handoff

- [x] Inventor: James Michael Collins. Conception date: 2026-06-20.
- [x] **Public disclosure logged** — see entry below.

## Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-20 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The Verified Legal AI demo page (`/verified-legal-ai/demo`) shows the LCRA chain visualization post-run. | LCRA keyed-HMAC tag construction `{queryHash, docId, contentHash, citation, position[, prevTag]}`, chain-bound badge, corpus drift / reordering / forgery detection protocol | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-20**. A U.S. non-provisional application must be filed by **2027-06-20** to preserve domestic rights. Consult counsel immediately for PCT/international coverage.
- [ ] Confirm assignee entity name.
- [ ] Decide provisional vs. non-provisional strategy.
- [ ] Identify prior art search scope: RAG grounding systems, blockchain document attestation, HMAC-based content authentication.
