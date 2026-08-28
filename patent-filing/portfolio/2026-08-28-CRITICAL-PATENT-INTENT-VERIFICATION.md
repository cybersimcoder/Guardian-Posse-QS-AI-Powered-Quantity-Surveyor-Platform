# Critical Patent Intent Verification — First Tranche

**Verification date:** 2026-08-28  
**Scope:** Filed-record families #01, #02, #04, #11, and #28; internal candidates GP-MEZA-01 through GP-MEZA-04  
**Record type:** Engineering evidence and counsel-review aid  
**Method:** `regulatory signal → technical failure mode → GP mechanism → measurable technical effect → evidence package`

> This record is not a patentability, inventorship, ownership, freedom-to-operate,
> certification, authorization-to-operate, or compliance opinion. Regulatory sources are
> engineering signals only. A source mapping does not make the mapped result an invention.

## 1. Status reconciliation

- `patent-filing/STATUS.md` is the status source of truth.
- Filed-record families #01, #02, #04, #11, and #28 are recorded as stage
  **`submitted`**, type **non-provisional**, filing date **2026-07-07**.
- No application number is recorded for any of those five families. The status tracker says
  receipt confirmation is still pending. Therefore this record does not use “Patent Pending.”
- The corresponding public markers reviewed for #01, #02, #04, #11, and #28 use
  `stage: "submitted"` and `filingDate: "2026-07-07"` with no application number. This is
  consistent with the tracker.
- GP-MEZA-01 through GP-MEZA-04 are internal candidates **in preparation**, not filed
  applications. Their packets, specifications, drawings, manifest entries, and connection-map
  entries do not establish filing.
- The selected filed #11 is the **Verifiable Compliance Bundle**. It is not GP-MEZA-11,
  which is a separate deadline-aware governance-evidence candidate.
- The selected filed #28 is **Attestation Composition Algebra**. It is not GP-MEZA-28,
  which is a separate resource-constrained codec-evidence candidate.

### Reconciliation issue

`STATUS.md` states broadly that every filed application is backed by a live,
production-tested implementation. This verification establishes deterministic software
evidence for the five selected filed families, but does **not** independently establish
field deployment, production use, customer use, safety performance, or out-of-band key
custody. Public or counsel-facing claims should use the narrower evidence grades below.

## 2. Regulatory source discipline

Sources below are the versions named by the 2026-08-19 portfolio boundary memo:

- 32 CFR Part 170 — CMMC Program;
- applicable award-specific DFARS cybersecurity clauses;
- NIST SP 800-171 Rev. 3;
- NIST Cybersecurity Framework 2.0;
- NIST AI Risk Management Framework 1.0;
- NIST Secure Software Development Framework and AI-related SSDF guidance; and
- CISA Zero Trust guidance.

Applicability and effective version must be rechecked for the actual contract, filing, and
deployment boundary. NIST publications are guidance unless made binding by an applicable
rule, agreement, or customer requirement. CMMC and DFARS applicability is contract-specific.

## 3. Candidate matrix

| Candidate and posture | Regulatory engineering signal | Technical failure mode | Bounded mechanism / inventive-center hypothesis | Observable technical effect | Reproducible evidence | Grade |
|---|---|---|---|---|---|---|
| **#01 CRTA** — submitted 2026-07-07; receipt/app. no. not recorded | SP 800-171 Rev. 3 integrity/provenance; CISA explicit verification | Decoded bits can be accepted against the wrong codebook version, sequence, or predecessor state | Recompute a keyed, domain-separated tag over codebook identity/version, consumed bits, sequence, and optional predecessor tag; reject mismatches | A changed bound field or wrong key causes deterministic rejection instead of silent acceptance | `lib/verigate-contract/src/crta.ts`; `lib/verigate-edge/src/crta.test.ts`; 14/14 tests passed | **Synthetic/illustrative demonstration.** Concrete keyed implementation and negative tests exist, but the included telemetry and co-located demo key do not demonstrate real out-of-band provisioning |
| **#02 VeriGate unified edge attestation** — submitted 2026-07-07; receipt/app. no. not recorded | SP 800-171 Rev. 3 machine-evaluable controls; CSF 2.0 Detect/Respond; CISA continuous evaluation | Structurally valid data can be semantically impossible; comfortable passing checks can obscure a severe failure | Execute structural and semantic checks, derive a severity-dominated verdict, combine check reliabilities deterministically, assert the hard-failure bound at runtime, and emit an input-bound receipt | Hard failures force rejection and an intrinsic confidence bound; repeated inputs/configurations produce canonical check results | `lib/verigate-edge/src/checks.ts`, `verifier.ts`, `opm.ts`, `vts.test.ts`; 25/25 CRTA/VTS tests passed after replacing a stale fixed scenario ceiling with the policy-derived bound | **Synthetic/illustrative demonstration.** Runtime architecture and mathematical properties are exercised; margins are explicitly synthetic heuristics, not field-calibrated performance |
| **#04 Verified Legal AI replay identity + verdict** — submitted 2026-07-07; receipt/app. no. not recorded | AI RMF 1.0 Govern/Measure/Manage; SSDF traceability | A later result can appear to replay an earlier run even though model, prompt, policy, or corpus context changed | Hash the effective execution configuration, bind result/audit fields to input identity, separately preserve grounding identity, and compare replay-relevant fields | Configuration drift and result drift become observable; identical input hash alone is not treated as proof of identical grounding | `legalVerifyEngine.ts`, `legalVerifyReplay.ts`, legal-verify route integration; targeted API suites passed 75/75 tests across engine/replay/offline/HTTP selections | **Demonstrated at deterministic software-test level.** Hosted-model behavior remains conditional; curated fallback tests are not proof of model correctness |
| **#11 Verifiable Compliance Bundle** — submitted 2026-07-07; receipt/app. no. not recorded | 32 CFR Part 170 evidence/assessment expectations; SP 800-171 Rev. 3 evidence integrity and least disclosure | Independent evidence elements can be edited, selectively disclosed without a verifiable path, or reordered across runs | Commit a fixed six-leaf, domain-separated Merkle structure; generate selective-disclosure proofs; chain each run to the previous root | Any committed-leaf edit changes the root under the stated hash assumption; a valid proof binds the disclosed leaf; chain edits/reordering change the head | `legalVerifyBundle.ts`; browser offline verifier; route tests; Z3 structural core CB1–CB3; 17/17 browser tests, included in 75/75 API tests, and 6/6 SMT properties passed | **Demonstrated at software-test level; formal scope conditional.** Tamper-evident, not tamper-proof; SHA-256 collision resistance is assumed; only the fixed six-leaf schema is checked |
| **#28 Attestation Composition Algebra** — submitted 2026-07-07; receipt/app. no. not recorded | AI RMF 1.0 traceability; CSF 2.0 Govern/Detect; CMMC evidence synthesis | Multiple individually plausible receipts can be combined in an order-dependent way or allow a severe failure to be “laundered” by strong unrelated results | Compose content-addressed receipt accumulators with an associative/commutative operation and preserve a severity floor through weighted log evidence | Reordering/grouping does not alter the arithmetic accumulator; a qualifying hard failure keeps the composite below its derived bound | Runtime VTS/OPM tests; `AttestationAlgebra_Properties.thy`; `proofs:smt` passed 7/7 arithmetic-core checks | **Partial demonstration.** Arithmetic core is machine-checked by SMT; transcendental facts are assumed and arbitrary list/tree theorems remain pending independent Isabelle-kernel confirmation |
| **GP-MEZA-01 Regulation-Aware Control Execution Graph** — internal, in preparation, not filed | CMMC / SP 800-171 evidence | A prose control can be treated as executable despite unresolved scope, inputs, dependencies, or versions | Compile scoped control intent into versioned executable checks, evidence inputs, dependency edges, and an explicit fail-closed unresolved state | Deterministic graph output; missing dependencies and cycles produce reason-coded `UNRESOLVED` receipts | GP-owned shared critical-demo engine; positive fixture plus unresolved-dependency negative test; online plan and offline receipt integration | **Demonstrated at deterministic software-test level; not field validated** |
| **GP-MEZA-02 Evidence Freshness and Competence Gate** — internal, in preparation, not filed | CMMC assessment evidence quality | Stale, unauthorized, context-mismatched, or predecessor-inconsistent evidence can be accepted as current/competent | Derive an evidence-use decision from provenance, collection context, expiry, collection authority, and cryptographic predecessor state | Accepted fixture plus reason-coded expiry, authority, context, future-time, and predecessor rejection | GP-owned shared critical-demo engine; stale/unauthorized/predecessor negative test; hash-bound receipt | **Demonstrated at deterministic software-test level; authority remains fixture-declared** |
| **GP-MEZA-03 Dual-View Compliance Reconciliation Engine** — internal, in preparation, not filed | CMMC operational truth; CSF 2.0 Detect/Respond; CISA visibility | An inside-node view and an outside-service view disagree, but the system silently trusts one | Compare typed inside/outside observations, emit a bounded disagreement state, and route it to a candidate-specific verification action | Agreement fixture plus mismatch route `VERIFY_SOURCE_AND_PREDECESSOR`; missing/stale views fail unresolved | GP-owned shared critical-demo engine; disagreement negative test; no adjacent system is substituted as proof | **Demonstrated at deterministic software-test level; observations are synthetic** |
| **GP-MEZA-04 Auditor-Scoped Proof Package Composer** — internal, in preparation, not filed | Assessment evidence and CISA least privilege/least disclosure | An audit export discloses excess evidence or cannot prove which requested controls, slices, redactions, and instructions it contains | Compose a least-disclosure package whose manifest binds request scope, permitted slices, redactions, hashes, and verifier instructions | Permitted slices and redactions are canonicalized and hash-bound; absent permitted evidence yields `INCOMPLETE`; mutation invalidates receipt verification | GP-owned shared critical-demo engine; prohibited/missing slice and tamper negative tests; offline verifier path | **Demonstrated at deterministic software-test level; not an independent audit** |

## 4. Reproducible run record

All runs below were executed in the workspace on 2026-08-28.

### CRTA and VeriGate

```text
pnpm --filter @workspace/verigate-edge exec vitest run src/crta.test.ts src/vts.test.ts
Result: 2 files passed; 25 tests passed.
```

The first run exposed one stale test assertion: a scenario hard-coded a confidence ceiling of
25 although the active weighted check set produced 27 while still satisfying the documented
intrinsic severity bound. The assertion now computes
`round(100 × epsHard^(strongestHardFailureWeight / totalWeight))`. The full targeted suite
then passed. This change does not relax the runtime policy; it tests the actual claimed bound.

### Legal verification engine, replay, ledger, and offline verifier

```text
pnpm --filter @workspace/api-server exec vitest run \
  src/services/legalVerifyBundle.smoke.test.ts \
  src/services/legalVerifyContract.smoke.test.ts \
  src/services/legalVerifyReplay.smoke.test.ts \
  src/services/legalVerifyEngine.smoke.test.ts \
  src/services/legalVerifyLedger.smoke.test.ts \
  src/services/legalVerifyOfflineVerifierPage.smoke.test.ts \
  src/services/legalVerifyOfflineVerifierCli.smoke.test.ts \
  src/services/legalVerifyOfflineVerifierSingleBundleCli.smoke.test.ts
Result: 8 files passed; 42 tests passed.

pnpm --filter @workspace/api-server exec vitest run \
  src/routes/legal-verify.smoke.test.ts \
  src/routes/legal-verify.integration.test.ts
Result: 2 files passed; 33 tests passed.
```

The route suite deliberately exercised curated fallback after simulated model outage and
malformed model output. A successful fallback proves bounded HTTP behavior, not correctness
of an unavailable or malformed model response.

### Browser offline bundle verification

```text
pnpm --filter @workspace/verified-legal-ai exec vitest run \
  src/lib/bundleVerify.test.ts src/lib/verifierSignature.test.ts
Result: 2 files passed; 17 tests passed.
```

### Formal arithmetic/structural core

```text
pnpm --filter @workspace/scripts run proofs:smt
Result: #28 arithmetic core A1–A4 passed 7/7 Z3 checks.
Result: #11 structural core CB1–CB3 passed 6/6 Z3 checks.
```

Honest scope: Z3 checks the stated first-order arithmetic/structural cores. It does not prove
SHA-256 hardness, transcendental `exp`/`ln` facts, arbitrary list/tree induction, or replace
independent Isabelle-kernel confirmation.

## 5. Packet evidence index

The hashes identify the packet bytes reviewed for this record. They are provenance aids, not
proof of inventorship, ownership, filing, or patentability.

| Packet | SHA-256 |
|---|---|
| `applications/01-crta.md` | `15e7a4a322f80b4aaa99e1703f65bcf0b7f9d8eef26a31178a3c1dadff2071f0` |
| `applications/02-verigate-unified.md` | `cff1de6f8ce4e38bf9f270acc7d4bdd7bd99961a04c38b2ea1125d701f2e2383` |
| `applications/04-verified-legal-replay.md` | `539d1e274e7e4dd2b52e02535ebed64a2995302c0228c06da9c334cc8bb91da6` |
| `applications/11-compliance-bundle.md` | `48395987b0b032617ae285dbe1459bd141791b2a7fb47615c0613804bbd50495` |
| `applications/28-attestation-composition-algebra.md` | `432d8f3ae215431aa0cc1706b5d9085c3b71d66779d950da277f3764f8666e14` |
| `applications/gp-meza-01-control-execution-graph.md` | `897c81a173b122e0b9127851f49a0ae83c5f39a280a5e95d7ddff227a36488c0` |
| `applications/gp-meza-02-evidence-freshness-gate.md` | `6babf1c39d6a9aa983143f2225523df335f368609fc267d2c1af357ec43e0573` |
| `applications/gp-meza-03-dual-view-reconciliation.md` | `9e4634594928180b79d7d468ad8b0343391a77a772dc40426346555dfb08e21a` |
| `applications/gp-meza-04-auditor-proof-composer.md` | `96323f75a73876c6bc0960d307dd3c3b8c6ba9e75389d58a4412e8fe87d7efa5` |

## 6. Missing evidence and smallest next verification step

| Candidate | Material limitation / disclosure question | Smallest next verification step |
|---|---|---|
| #01 | Demo key is public and co-located; synthetic payload uses third-party-associated naming that cannot support a GP-MEZA filing | Build a GP-only fixture with separately provisioned test keys and capture pass, field-tamper, predecessor-tamper, and wrong-key results |
| #02 | Synthetic heuristics are not field calibrated; “production-tested” is broader than this record establishes | Run a frozen GP-owned corpus with declared thresholds and publish confusion/error measurements without claiming safety certification |
| #04 | Input identity does not pin mutable corpus bytes by itself; hosted inference is nondeterministic | Add a replay fixture that changes only corpus identity and proves the run is classified as grounding drift |
| #11 | Fixed six-leaf schema only; single-writer chain; hash hardness assumed | Export one real sanitized bundle, verify one selective disclosure offline, then mutate each committed leaf and preserve the results |
| #28 | Full theory awaits independent kernel confirmation; runtime evidence is concentrated in VTS/OPM | Run independent Isabelle-kernel verification in a controlled toolchain and preserve versioned output |
| GP-MEZA-01 | Demonstration uses bounded installer fixtures, not operational control catalogs | Run the compiler against a frozen, counsel-reviewed GP-owned control corpus and preserve unresolved/cycle results |
| GP-MEZA-02 | Authority and context are fixture-declared, not independently enrolled | Bind a target-observed evidence record to an enrolled collector identity and preserve expiry/predecessor rejection |
| GP-MEZA-03 | Inside/outside observations are synthetic and share one local engine | Collect separately authenticated target and service observations, then preserve agreement and bounded-disagreement receipts |
| GP-MEZA-04 | Composer demonstrates scope binding but is not an independent auditor assessment | Export one sanitized two-control package to an independent offline verifier and preserve redaction/tamper results |

Before any external disclosure, counsel should confirm contribution records, prior-art search
scope, employment/customer/government rights, open-source dependencies, and whether the
packet enables the asserted mechanism without relying on excluded AtomBeam or NeurPac
technology.

## 7. Recommendation and next-tranche ranking

1. **Deepen #01/#02 proof first.** They have the strongest deterministic implementation
   evidence but also the highest risk of overstatement because fixtures and key custody are
   synthetic. Separate GP-owned embodiments from excluded third-party technology.
2. **Deepen #11 next.** It has a concrete implementation, offline verification, and a narrowly
   stated structural proof boundary. A sanitized end-to-end disclosure artifact would add
   high-value evidence with limited implementation work.
3. **Deepen #04 next.** Add corpus-only drift evidence before making strong replay claims.
4. **Hold #28 at partial.** Do not elevate “SMT-checked arithmetic core” to an unqualified
   “machine-checked invention” claim.
5. **Keep GP-MEZA-01 through GP-MEZA-04 at deterministic software-test evidence.** The
   shared engine now demonstrates **01 → 02 → 03 → 04**, but its local fixtures do not establish
   target readiness, independent certification, regulatory compliance, patentability, or filing.

## 8. GP-MEZA critical install demonstration update — 2026-08-28

- Shared GP-owned engine SHA-256:
  `2d6ac5a699e07ee76079b8d8487c14349021328ae46477ca11fb7b82247302e7`.
- Canonical four-candidate report SHA-256 is emitted as `reportHash` by the engine and is
  reproduced identically by the online plan and strict offline runner:
  `d5923b3c1afc0200a5c1d889950efca051d3ab2a49cb27d0066573cb8756dd30`.
- Focused API/service result: **17/17 tests passed** across the engine, package contract,
  execution receipt integrity, and terminal-state gates.
- Focused offline result: strict shell syntax, self-verification, deterministic rerun, no-network
  dependency scan, receipt mutation rejection, and sovereign orchestration tests passed.
- Windows x86_64 parity is now declared in the API-owned manifest and enforced by the
  PowerShell-native offline orchestrator. The Windows receipt embeds the exact verified
  four-candidate report; report-hash, receipt-hash, receipt-content, decision, or posture
  mutation keeps installation readiness `NOT_READY`.
- The API-owned manifest declares the engine as a required delivered artifact. Its bytes are
  verified before execution. The installation receipt embeds all four candidate receipts; any
  failed/missing demonstration keeps the package `NOT_READY`.
- Online mode remains plan-only. The UI displays candidate decision, receipt digest, and
  `local-deterministic-demonstration` classification with an explicit no-target-readiness/no-
  certification boundary.
- Windows parity does not establish Windows field deployment or target readiness; native
  execution remains to be confirmed on a controlled Windows x86_64 host.

No conclusion in this ranking says that a candidate is patentable or ready to file.