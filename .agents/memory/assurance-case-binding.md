---
name: Assurance Case (#12) digest binding
description: How the per-run assurance-case fold is bound, and the client/server parity rule that keeps browser re-verification honest.
---

# Assurance Case (Invention #12) — binding + parity

The verified-legal-ai assurance case is a per-run GSN/SACM-aligned argument graph
folded into one `caseRoot`, **seeded from and bound to** the #11 compliance-bundle
root. Scheme (domain-separated, prefixes travel in the payload as
`nodePrefix`/`foldPrefix`/`seedPrefix` so client/server cannot drift):

- `nodeDigest = H(NODE_PREFIX + preimage)`
- `seed = H(SEED_PREFIX + boundBundleRoot)`; `acc = H(FOLD_PREFIX + acc + nodeDigest)` (LEFT fold)

**Parity rule (critical):** the client node preimage in
`verified-legal-ai/src/lib/assuranceCase.ts` MUST byte-match the server preimage in
`api-server/src/services/assuranceCase.ts`. Order, NUL-joined:
`[id, gsnType, sacmType, status, evidenceHash ?? "-", confidence===null?"-":String(confidence), supportedBy.join(","), inContextOf.join(","), statement, basis]`.
Any change to fields/order/null-encoding on one side silently breaks browser
re-verification — change both sides together.

**Why:** browser re-verifies the verdict with the same dependency-free SHA-256 as
the server (no server trust). A preimage drift produces a false "root mismatch"
even on untampered data.

**Honesty:** ARCOS = methodology, never "ARCOS-certified"; GSN/SACM = notation
aligned, not conformance-certified; classical primitives, novelty = COMBINATION;
single-writer tamper-EVIDENT not tamper-proof. Node `status` ladder
proved|attested|self-asserted is load-bearing — self-asserted nodes are authored
process claims, never dressed as proved.

**Formal:** `formal/LegalVerify/Assurance_Case_Properties.thy` (locale
`assurance_case`, left-fold `foldacc`, theorems acc_inj/case_root_inj/case_binding/
seed_binding/node_edit_detectable, free-datatype `av` non-vacuity witness). Mirrors
the #11 collision-resistance locale style. Registered in `formal/ROOT`.
