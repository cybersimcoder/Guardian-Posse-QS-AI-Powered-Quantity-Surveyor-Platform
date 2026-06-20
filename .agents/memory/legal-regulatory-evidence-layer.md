---
name: Legal AI regulatory evidence layer
description: Architecture of the per-run regulatory evidence bundle (ABA + NIST AI RMF + EU AI Act) in Verified Legal AI.
---

## The pattern

Every verification run now produces a `regulatoryEvidence: RegulatoryEvidenceItem[]` array computed deterministically from the actual run output — not static text.

**Why:** Regulators and law firm procurement will ask "what evidence does this run produce for ABA 3.3 (no hallucinated citations)?" The answer must cite a specific machine-readable field, not generic marketing copy.

## Key files

- `artifacts/api-server/src/services/legalRegulatoryMap.ts` — `buildRegulatoryEvidence(RunSummary)` function; 11 items covering ABA 1.1/1.6/3.3/5.3, FO-512, NIST AI RMF GOVERN/MAP/MEASURE/MANAGE, EU AI Act Art.13/14.
- `RunManifest.regulatoryEvidence` in `legalVerifyEngine.ts` — field added; computed in both `runGemini()` and `buildCuratedManifest()`.
- `buildAudit()` in `legal-verify.ts` route — exposes `regulatoryEvidence` to the client.
- `api.ts` — `EvidenceStatus` type + `RegulatoryEvidenceItem` interface + `RunAudit.regulatoryEvidence?` field.
- `Demo.tsx` — `RegulatoryEvidencePanel` + `RegulatoryItem` components; renders after the audit record `<details>` block.
- `artifacts/verified-legal-ai/src/pages/Certification.tsx` — public `/certification` route; the "what you buy" page.

## RunManifest assembly gotcha

`runId` and `inputHash` must be hoisted as `const` variables **before** the `const manifest: RunManifest = {...}` object literal, because `regulatoryEvidence` is computed inside the object and references both. Previously `runId` was inline `randomUUID()` inside the object; hoisting lets the regulatory builder reference it cleanly.

**Why:** JavaScript object literals can't self-reference during construction.

## EvidenceStatus semantics (STRICT-HONESTY)

- `evidenced` — run artifact directly satisfies the requirement (use sparingly).
- `partial` — technical control present; non-technical obligation (policy, disclosure, training) remains with the firm.
- `requires-human` — record produced; professional judgment is required (5.3, Art.14).
- `not-applicable` — requirement doesn't apply to this run's context.

**Never mark ABA 5.3 or EU Art.14 as "evidenced"** — supervising AI and human oversight are always attorney/firm obligations, not software achievements.

## OSCAL regeneration

Run `pnpm --filter @workspace/atombeam-grid run gen:oscal` after any readiness.ts change. The script reads the same model as the dashboard so the JSON can never drift from the on-screen posture.

## Certification page concept (the "sell")

`/certification` page is the RTOS analogy: "VxWorks ships with DO-178C artifacts; Verified Legal AI ships with a regulatory evidence bundle." Public page, no Clerk gate. Contains: bundle items (6 cards), regulatory evidence table (11 rows, live-generated per run), formal proofs (3 sorry-free Isabelle files), OSCAL ref. This is the procurement/partnership entry point.
