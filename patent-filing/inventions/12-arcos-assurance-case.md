# Invention #12 — ARCOS-methodology-aligned Assurance Case

**Status:** disclosure-ready  
**Stage:** preparing (application being drafted — NOT yet submitted)  
**Inventor(s):** James Michael Collins  
**Conception date:** 2026-06-23  
**Related inventions:** #07 (LCRA — grounds the citation-integrity argument node), #08 (Platt calibration bounds — grounds the calibrated-confidence node), #09 (domain-agnostic certification — grounds the certification node), #11 (Verifiable Compliance Bundle — the assurance-case fold is seeded from, and bound to, the #11 bundle root)

---

## One-sentence summary

A per-run, machine-readable **assurance case** — a claim → argument → evidence graph in GSN/SACM-*aligned* notation — in which each argument node is grounded in either a sorry-free Isabelle/HOL theorem, a cryptographic artifact the run actually produced, or an explicitly-labeled authored process claim, with the entire argument folded into a single domain-separated digest that is cryptographically **bound to the run's Verifiable Compliance Bundle root (#11)**, so the argument cannot be edited or transplanted onto a different evidence bundle undetected.

---

## Problem this solves

Inventions #04/#07/#08/#09/#11 each produce strong, independently-verifiable evidence about a Verified Legal AI run (replay identity, citation integrity, calibrated confidence, formal certification, a compliance-bundle commitment). What is missing is the **argument** that ties that evidence to a top-level assurance claim in a form a safety/assurance reviewer can read, export, and machine-check:

1. **No explicit argument structure.** Evidence exists, but the *reasoning* from "this run is trustworthy for its stated scope" down to the concrete artifacts is implicit and human-narrated, not a structured, reviewable graph.
2. **No honest grounding ladder.** Marketing-grade assurance claims routinely blur "machine-proved", "cryptographically attested", and "asserted by process". A reviewer cannot tell which nodes are theorems and which are aspirations.
3. **No binding between argument and evidence.** An argument graph authored separately from the evidence can be edited, or pointed at a more favorable run's evidence, with nothing detecting the swap.

---

## Method

### Argument graph (GSN/SACM-aligned)

Each run is rendered as an ordered node set in **Goal Structuring Notation**-aligned and **OMG SACM**-aligned notation:

- **Goals** (SACM `Claim`) — e.g. *G0: "This run's verdict is trustworthy within its stated scope."*
- **Strategies** (SACM `ArgumentReasoning`) — how a goal is decomposed into sub-goals.
- **Solutions** (SACM `ArtifactReference`) — leaf evidence nodes pointing at a theorem or a run artifact.
- **Context / Assumption / Justification** (SACM `AssertedContext` / `AssertedAssumption` / `AssertedJustification`) — the scope, hypotheses, and rationale the argument is read under.

Edges are GSN `supportedBy` (goal → strategy → solution) and `inContextOf` (goal → context/assumption/justification).

### Honest grounding ladder (per node)

Every node carries a `status`:

- **`proved`** — grounded in a named, sorry-free Isabelle/HOL theorem (e.g. LCRA chain integrity #07, calibration monotonicity #08, domain-agnostic certification #09, compliance-bundle binding #11).
- **`attested`** — grounded in a cryptographic artifact this run actually produced (e.g. the audit input/output hashes, the LCRA head, the bundle root).
- **`self-asserted`** — an authored process claim with no machine evidence (e.g. "a licensed attorney reviews output before reliance"). Never dressed up as proved.

Calibrated confidence is attached **only** to the nodes where a calibrated number is meaningful (the calibrated-confidence claim and its solution), never sprayed across the whole graph.

### Domain-separated node digest + fold, bound to the #11 bundle

```
nodeDigest = SHA-256( "AC-NODE-v1\0" ‖ id ‖ gsnType ‖ sacmType ‖ status
                      ‖ (evidenceHash ?? "-") ‖ (confidence ?? "-")
                      ‖ supportedBy ‖ inContextOf ‖ statement ‖ basis )

seed       = SHA-256( "AC-SEED-v1\0" ‖ bundleRoot )            (binds to #11)
acc_0      = seed
acc_{i+1}  = SHA-256( "AC-FOLD-v1\0" ‖ acc_i ‖ nodeDigest_i )
caseRoot   = acc_n
```

The fields are NUL-joined under fixed domain-separation prefixes. Seeding the fold from the #11 bundle root makes the case root a function of *both* the argument and the evidence bundle: editing any node changes its digest and hence the case root; pointing the same argument at a different bundle changes the seed and hence the case root.

### Exports

The committed graph is re-shaped (no re-derivation of trust) into two notation-aligned views: a **GSN-aligned JSON** (typed nodes + `supportedBy`/`inContextOf` edges) and a **SACM-aligned JSON** (`Claim`/`ArgumentReasoning`/`ArtifactReference` assertions + asserted-inference/asserted-context relations). Both carry an explicit "notation alignment only — NOT a conformance certification" note.

---

## Formal properties

Proved in Isabelle/HOL with no `sorry` items (`formal/LegalVerify/Assurance_Case_Properties.thy`), under an **explicit collision-resistance hypothesis** stated as a locale (`assurance_case`) that idealizes SHA-256 collision resistance plus fixed-length, domain-separated encoding as injective `seed` / `step` / `ndig` operators:

| Theorem | Statement |
|---|---|
| `acc_inj` | The left fold is injective in the accumulator seed and the node-digest sequence over equal-length sequences |
| `case_root_inj` | The case root uniquely determines both the bound bundle root and the node-digest sequence |
| `case_binding` | Editing any node (changing the digest sequence) changes the case root |
| `seed_binding` | Rebinding the same argument to a different bundle root changes the case root — the argument cannot be transplanted onto different evidence undetected |
| `node_edit_detectable` | Lifting `case_binding` through injective per-node digesting: editing node *content* changes the case root |

Consistency of the hypotheses is witnessed by a free-datatype interpretation (`av_free`), so the properties are not vacuously true.

---

## Novelty over prior art

| Prior art | Gap #12 fills |
|---|---|
| GSN Community Standard; OMG SACM | Notation/metamodels for assurance arguments — *aligned with*, not claimed; #12 adds per-node cryptographic grounding and a crypto fold bound to live run evidence |
| DARPA ARCOS (Automated Rapid Certification Of Software) | A *methodology/program* for evidence-driven certification; #12 is a concrete per-run construction that is methodology-*aligned*, not an ARCOS certification |
| Assurance-case tooling (ASCE, AdvoCATE, Astah GSN) | Authoring/editing tools for human-curated arguments; no per-node proved/attested/self-asserted ladder, no cryptographic binding of the argument to the underlying evidence |
| Compliance Bundle (#11) | Binds the six evidence *artifacts*; #12 binds the *argument over* those artifacts and folds it onto the #11 root |

**The novel combination is:** a per-run assurance-case graph in GSN/SACM-aligned notation, with an explicit proved/attested/self-asserted grounding ladder per node and calibrated confidence only where meaningful, folded under domain-separated digests into a single case root **seeded from and bound to** the #11 compliance-bundle root — the *primitives* (GSN/SACM notation, SHA-256, hash folds) are classical and are not themselves claimed.

---

## Implementation

- **Construction:** `artifacts/api-server/src/services/assuranceCase.ts` — `buildAssuranceCase`, `verifyAssuranceCase`, `nodeDigestOf`, `caseRootOf`, `caseSeedOf`, `foldNode`
- **Runtime wiring:** `artifacts/api-server/src/services/legalVerifyEngine.ts` (`assuranceCase` field on the run manifest, both live and curated paths), `routes/legal-verify.ts` (audit field)
- **Client verification:** `artifacts/verified-legal-ai/src/lib/assuranceCase.ts` — recomputes each node digest and the fold in the browser using the same dependency-free SHA-256 as the server (no server trust required for the verdict), plus GSN/SACM JSON export
- **UI:** `artifacts/verified-legal-ai/src/pages/Demo.tsx` (`AssuranceCasePanel` — graph, grounding ladder, browser re-verification with tamper toggle, GSN/SACM download), `Certification.tsx` (#12 entry)
- **Formal proofs:** `formal/LegalVerify/Assurance_Case_Properties.thy`
- **Tests:** `artifacts/api-server/src/services/assuranceCase.test.ts`

---

## Scope and honest disclosures

- **"ARCOS-methodology-aligned" and "GSN/SACM-aligned" describe methodology and notation only.** This is **NOT** an ARCOS certification, **NOT** a DO-178C credit, and **NOT** an OMG SACM / GSN Community Standard conformance certification.
- **GSN/SACM notation, SHA-256, and hash folds are classical.** The claimed novelty is the *combination* — the per-node grounding ladder plus the crypto fold bound to the #11 bundle — not the primitives.
- **Single-writer, tamper-EVIDENT — not tamper-PROOF.** A writer who controls the store can rewrite the whole case; what the construction prevents is exhibiting an edited node, or a different bound bundle root, that still folds to a *previously-published* case root.
- **`self-asserted` nodes are not evidence.** They are authored process claims, labeled as such, and are never presented as proved or attested.
- **The case does not certify that the legal analysis is correct.** It binds and structures the *argument* over the evidence that Inventions #04/#07/#08/#09/#11 produce; correctness of those artifacts is their responsibility.
- The formal proofs hold **under the collision-resistance hypothesis** (injective `seed` / `step` / `ndig` operators). They do not prove the computational hardness of SHA-256; they prove the structural binding the construction relies on, exactly as #07/#11 do.

---

## Community-service framing

A firm (or a regulator) can take the exported GSN/SACM assurance case for a specific run and see, node by node, exactly which trust claims are machine-proved, which are cryptographically attested by that run, and which are human process commitments — and can re-verify in their own browser that the published case root folds from those exact nodes over that exact compliance bundle, trusting no server. An assurance reviewer gets a structured argument instead of a marketing narrative.

---

## TODO before attorney handoff

- [x] Inventor: James Michael Collins. Conception date: 2026-06-23.
- [x] **Public disclosure logged** — see entry below.
- [ ] Confirm assignee entity name.
- [ ] Decide provisional vs. non-provisional strategy.
- [ ] Prior art search scope: GSN Community Standard, OMG SACM, DARPA ARCOS, assurance-case tooling (ASCE / AdvoCATE / Astah GSN), evidential tool bus / claims-arguments-evidence (CAE).

## Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-23 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The Verified Legal AI demo page (`/verified-legal-ai/demo`) shows the per-run assurance-case graph, the proved/attested/self-asserted grounding ladder, browser re-verification with a tamper toggle, and GSN/SACM JSON export. | Per-run GSN/SACM-aligned assurance-case graph with per-node grounding ladder and a domain-separated fold bound to the #11 compliance-bundle root | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-23**. A U.S. non-provisional application must be filed by **2027-06-23** to preserve domestic rights. Consult counsel before any further public disclosure.
