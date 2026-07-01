# Invention #11 — Verifiable Compliance Bundle

**Status:** disclosure-ready  
**Stage:** preparing (application being drafted — NOT yet submitted)  
**Inventor(s):** James Michael Collins  
**Conception date:** 2026-06-22  
**Related inventions:** #04 (Verified Legal AI replay-identity + verdict — produces the input/output leaves), #07 (LCRA — produces the lcra-head leaf), #08 (Platt calibration bounds — produces the confidence-cert leaf), #09 (domain-agnostic certification — formally bounds the confidence-cert leaf)

---

## One-sentence summary

A single per-run cryptographic commitment that binds the six independently-produced compliance artifacts of an AI legal-verification run into one Merkle root, enabling a third party to verify any disclosable artifact against the published root **without** being shown the privileged artifacts, and chaining each run's root to the previous run's to make run deletion, insertion, and reordering detectable.

---

## Problem this solves

A single Verified Legal AI run already emits six separate machine-readable compliance artifacts:

1. **input** — SHA-256 of (question ‖ jurisdiction ‖ effective config)
2. **output** — SHA-256 of (verdict ‖ answer ‖ citations)
3. **grounding** — SHA-256 of the retrieved corpus passages (or an explicit ABSENT sentinel)
4. **lcra-head** — head of the LCRA citation-attestation chain (#07, or ABSENT)
5. **confidence-cert** — hash of the formally-bounded calibrated confidence certificate (#08 / #09)
6. **regulatory-map** — hash of the ABA / NIST AI RMF / EU AI Act evidence map

These exist as separate fields on the audit receipt. Three problems remain:

1. **No single binding.** A receipt can be assembled from artifacts belonging to *different* runs (mix the confidence cert of a favorable run with the output of an unfavorable one). Nothing ties the six together.
2. **Disclosure is all-or-nothing.** A firm that wants to prove to a regulator or opposing counsel that its calibrated-confidence certificate and regulatory-evidence map are genuine must hand over the entire receipt — including the privileged question, the work-product answer, and the grounded corpus passages.
3. **No cross-run integrity.** A single-writer ledger can silently drop or reorder runs; there is no per-run linkage that makes that detectable downstream.

---

## Method

### Leaf commitment (domain-separated)

Each of the six artifacts becomes a labeled leaf. Leaf and internal-node hashing use **distinct domain-separation prefixes** so a leaf hash can never be reinterpreted as an internal node (second-preimage / type-confusion defense):

```
leafHash(label, value)  = SHA-256( "VCB-LEAF-v1\0" ‖ label ‖ "\0" ‖ value )
nodeHash(left, right)   = SHA-256( "VCB-NODE-v1\0" ‖ left ‖ right )
```

`value` is itself always a hash (or an explicit `…-ABSENT` sentinel), never raw privileged text — so even a revealed leaf hash discloses nothing about the underlying content beyond the artifact it commits to.

### Merkle root

The six leaf hashes, in fixed canonical order `[input, output, grounding, lcra-head, confidence-cert, regulatory-map]`, are folded into a Merkle root with **promote-odd** (an odd node at a level is promoted unchanged rather than duplicated — duplicate-leaf forgery defense).

### Selective-disclosure inclusion proofs

For each **disclosable** leaf (`confidence-cert`, `regulatory-map`) the bundle ships a standard Merkle inclusion proof: the sibling hash and position at each level on the path from leaf to root. A verifier recomputes `leafHash(label, value)` from the disclosed `(label, value)`, folds it up through the supplied siblings, and checks the result equals the published root. The privileged leaves (`input`, `output`, `grounding`, `lcra-head`) are **never revealed** — only their opaque sibling hashes appear in the proof path.

### Cross-run transparency chain

```
chainedHead(prevRoot, root) = SHA-256( "VCB-CHAIN-v1\0" ‖ (prevRoot ?? GENESIS) ‖ root )
```

Each run stores `prevRoot` (the previous run's root) and `chainedHead`. Editing a run changes its `root`; deleting / inserting / reordering a run changes the `prevRoot` observed by the following run. Either way the downstream `chainedHead` no longer reproduces, so the tampering is detectable by re-folding the chain.

---

## Formal properties

Proved in Isabelle/HOL with no `sorry` items (`formal/LegalVerify/Compliance_Bundle_Properties.thy`), under an **explicit collision-resistance hypothesis** stated as a locale (`compliance_bundle`) that idealizes SHA-256 collision resistance plus fixed-length, domain-separated encoding as injective leaf / node / chain operators:

| Theorem | Statement |
|---|---|
| `bundle_root_inj` | The root is injective in all six leaf values — the root uniquely determines the committed leaves |
| `bundle_binding` | Any change to any leaf value changes the root (contrapositive of binding) |
| `cert_disclosure_sound` | An inclusion proof for `confidence-cert` that folds to the root pins exactly the committed leaf — a tampered disclosed value cannot verify |
| `regmap_disclosure_sound` | Same selective-disclosure soundness for the `regulatory-map` leaf |
| `chain_edit_detectable` | Editing a run's root changes its chained head |
| `chain_reorder_detectable` | Changing the previous root (delete / insert / reorder) changes the chained head |
| `chain_genesis_distinct` | A non-genesis run cannot be silently moved to the front of the chain |

Consistency of the hypotheses is witnessed by a free-datatype interpretation (`cb_tag`), so the properties are not vacuously true.

**Independent SMT machine-check (structural core).** The Isabelle theory above was **machine-checked in Isabelle/HOL 2025** (sorry-free) while Isabelle was installed in the development environment; Isabelle was later removed to keep the deployment image under the 8 GiB Autoscale limit, so the kernel check is not re-runnable in the deployed environment (the source is preserved and re-verifiable with a standard Isabelle/HOL install, `isabelle build -d formal LegalVerify_Compliance`). As an independent second check that runs in-environment, the structural core of CB1–CB3 is **also machine-checked by the Z3 SMT solver** (shipped as the `z3-solver` WebAssembly package, no system toolchain), by the standard unsat-of-negation method, under the **same injectivity axioms** as the `compliance_bundle` locale (`scripts/src/check-smt-bundle.ts`, run by `pnpm --filter @workspace/scripts run proofs:smt`). Each of the six obligations is checked twice: it must be **UNSAT with the collision-resistance axioms** (the property holds) and **SAT without them** (a collision counter-model exists), which proves the check is non-vacuous *and* that each property genuinely depends on collision resistance. Z3 is a second automated tool operating under the identical idealization; it does **not** prove the computational hardness of SHA-256 and does **not** replace an independent Isabelle kernel re-check. Accordingly the honest description is: *structural core machine-checked in Isabelle/HOL (sorry-free) and independently corroborated in-environment by SMT (Z3), under the collision-resistance idealization* — it proves structural binding, not the computational hardness of SHA-256, and is never tamper-proof.

---

## Novelty over prior art

| Prior art | Gap #11 fills |
|---|---|
| Merkle trees (Merkle, 1979) | Classical primitive — used here, not claimed |
| Certificate Transparency / transparency logs (RFC 6962) | Multi-writer, gossip-audited public logs; #11 is a single-writer **per-run compliance** commitment with a fixed six-artifact leaf schema and selective disclosure of exactly the non-privileged leaves |
| Blockchain anchoring of document hashes | Anchors a single opaque hash; no labeled multi-artifact leaf schema, no selective disclosure, no AI-run semantics |
| Verifiable credentials / BBS+ selective disclosure | Signature-based attribute disclosure over issued credentials; #11 is a hash-tree commitment over the artifacts of a live AI verification run, chained across runs |
| LCRA (#07) | Binds individual citations to corpus; #11 binds the **whole run's** six compliance artifacts (including the LCRA head) into one commitment |

**The novel combination is:** a fixed six-leaf compliance schema (the specific input/output/grounding/lcra-head/confidence-cert/regulatory-map artifacts of a two-pass AI legal-verification run) committed under one domain-separated Merkle root, with selective disclosure of exactly the two non-privileged leaves, and a per-run transparency chain — the *primitives* (Merkle tree, hash chain) are classical and are not themselves claimed.

---

## Implementation

- **Construction:** `artifacts/api-server/src/services/legalVerifyBundle.ts` — `leafHashOf`, `nodeHashOf`, `chainHeadOf`, `merkleRoot`, `inclusionProof`, `verifyInclusion`, `buildBundle`
- **Runtime wiring:** `artifacts/api-server/src/services/legalVerifyEngine.ts` (`bundle` field on the run manifest), `legalVerifyLedger.ts` (`getLatestBundleRoot`, persistence of `bundleRoot` / `bundlePrevRoot` / `bundleChainedHead`)
- **Schema:** `lib/db/src/schema/legal-corpus.ts` — nullable `bundleRoot` / `bundlePrevRoot` / `bundleChainedHead` columns
- **Client verification:** `artifacts/verified-legal-ai/src/lib/bundleVerify.ts` — recomputes the fold in the browser using the same dependency-free SHA-256 as the server (no server trust required for the verdict)
- **Standalone offline verifier (no app, no server):** `artifacts/verified-legal-ai/public/verify-bundle.html` (zero-dependency browser tool) and `artifacts/verified-legal-ai/scripts/verify-bundle.mjs` (CLI) re-fold a downloaded single bundle or multi-run audit-pack independently of the live application. Both apply an identical structural contract gate, so a malformed or damaged download (non-object payload, missing/incomplete commitment scheme, empty leaf/run set) is rejected the same way in either tool and can never vacuously "pass". A drift test holds the two tools to identical accept/reject behavior across a clean export and a set of malformed envelopes.
- **Published + signed verifier integrity:** the canonical SHA-256 of each offline-verifier file is served live at `GET /api/legal-verify/verifier-hashes`, together with a **detached ed25519 signature** over the canonical hash list; the signing public key is committed in version control (`artifacts/verified-legal-ai/public/verifier-signing-key.pub.pem`, also echoed in the response) and the `/verified-legal-ai/verify` page lets an auditor re-check the signature in-browser. The intent is that the ed25519 **private** key lives only in the build/signing environment (not production runtime), so a *runtime* server compromise cannot re-sign a doctored verifier — but that guarantee is only as strong as private-key custody (see Scope). (Standard software-distribution integrity — this is **not** claimed as novel.)
- **Formal proofs:** `formal/LegalVerify/Compliance_Bundle_Properties.thy`
- **Tests:** `artifacts/api-server/src/services/legalVerifyBundle.test.ts`

---

## Scope and honest disclosures

- **Merkle trees and hash chains are classical.** The claimed novelty is the *combination* — the fixed six-artifact compliance leaf schema, selective disclosure of exactly the non-privileged leaves, and the per-run transparency chain — not the primitives.
- **Single-writer, tamper-EVIDENT — not tamper-PROOF.** A writer who controls the store can rewrite the entire chain. What the construction prevents is forging a selective-disclosure proof that folds to a *previously published* root, and silently editing the chain without the head changing. There is no distributed consensus or external witness.
- **`value` is a hash, not content.** A leaf commits to an artifact's hash; the binding is structural, not semantic. Two semantically-equivalent answers with different bytes commit to different leaves.
- The formal proofs hold **under the collision-resistance hypothesis** (injective leaf / node / chain operators). They do not prove the computational hardness of SHA-256; they prove the structural binding the construction relies on, exactly as #07 does under the HMAC PRF assumption.
- The bundle does **not** certify that the legal analysis is correct, that citations are good law, or that the confidence is well-founded — those are the responsibility of Inventions #04, #07, #08, #09. #11 only binds and selectively discloses the artifacts those inventions produce.
- **The standalone offline verifier and its signed published hashes are NOT claimed.** Re-folding the commitment in a downloadable browser/CLI tool, and publishing signed checksums of that tool so a recipient can confirm it was not doctored, are standard verification-client and software-distribution-integrity practices (prior art). They are embodiment details that *realize* the construction's "trust no server" property — they do not add inventive matter. The claimed novelty remains the six-leaf compliance schema, selective disclosure of exactly the non-privileged leaves, and the per-run transparency chain, not the tool that checks it or the manner in which that tool's bytes are attested.
- **The signed-hash guarantee depends entirely on signing-key custody, not on server isolation alone.** Anyone holding the ed25519 private key can re-sign an arbitrary (including doctored) verifier-hash list; the authenticity claim therefore rests on the private key never leaking. An auditor's real anchor of trust is the *version-controlled public key they pin out-of-band*, not the signature echoed by any live surface. (This is an operational key-management property of the embodiment, not a property of the claimed #11 construction.)

---

## Community-service framing

A law firm can hand a regulator, auditor, or opposing party a proof that its calibrated-confidence certificate and regulatory-evidence map are exactly the ones produced by a specific run — **without** disclosing the privileged question, the work-product answer, or the grounded corpus passages. The regulator verifies the proof in their own browser against the firm's published root, trusting no server. The per-run chain lets an auditor confirm no runs were dropped or reordered between two published roots.

---

## TODO before attorney handoff

- [x] Inventor: James Michael Collins. Conception date: 2026-06-22.
- [x] **Public disclosure logged** — see entry below.
- [ ] Confirm assignee entity name.
- [ ] Decide provisional vs. non-provisional strategy.
- [ ] Prior art search scope: Certificate Transparency (RFC 6962), Merkle inclusion proofs, BBS+ / verifiable-credential selective disclosure, blockchain document anchoring.

## Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-23 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The Verified Legal AI demo page (`/verified-legal-ai/demo`) shows the compliance-bundle root, selective-disclosure verification, and tamper toggle post-run. | Six-leaf domain-separated Merkle compliance commitment, selective-disclosure inclusion proofs over the two non-privileged leaves, and the per-run prevRoot→chainedHead transparency chain | James Michael Collins |
| 2026-06-23 | Standalone offline verifier published and downloadable (`/verified-legal-ai/public/verify-bundle.html` browser tool + `verify-bundle.mjs` CLI, shipped inside the audit-pack `.zip`). Canonical SHA-256 of each verifier file served and ed25519-signed at `/api/legal-verify/verifier-hashes`, with the signing public key committed in the repo and re-checkable in-browser on `/verified-legal-ai/verify`. | That the compliance-bundle (and multi-run audit-pack) commitment can be re-folded by a standalone tool independent of the server, and that the verifier tool's own integrity is published as signed checksums — a *client/distribution-integrity embodiment* of the existing #11 construction, no new method beyond it (see Scope: not claimed) | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-23**. A U.S. non-provisional application must be filed by **2027-06-23** to preserve domestic rights. Consult counsel before any further public disclosure.
