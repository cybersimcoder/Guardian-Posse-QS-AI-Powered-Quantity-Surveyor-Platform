---
name: AtomBeam readiness ladder model
description: The "start at minimum" maturity ladder + artifact-gating model shared across the atombeam-grid readiness surfaces.
---

The atombeam-grid artifact uses ONE shared readiness model (`src/data/readiness.ts`) as the
source of truth for all readiness/posture surfaces: the Unified Readiness Dashboard
(`/readiness`), the Control-Family Readiness Map (`/cmmc`), and the Ask Kojie compliance
terminal (`complianceMap.ts`).

**The rule — "no artifact, no rung":** every item DEFAULTS to L0 and only climbs when a
named, re-derivable artifact justifies it. Ladder: L0 Not started → L1 Scoped → L2
Implemented (real code nexus) → L3 Evidenced (published re-derivable artifact: doc/test/log/
packet) → L4 Validated (independent third party; none claimed). L2 is justified by a code
nexus described in the item note; L3+ requires an entry in the `ARTIFACTS` registry with
`status: "published"`.

**Why:** strict-honesty brand. The map must show absence of evidence as L0, never silently
assume it away. Rungs are earned and auditable, not asserted. This also turns the gap to the
next rung into an explicit, trackable backlog (`ARTIFACTS` with `status: "missing"`).

**How to apply:**
- Mark an artifact `published` ONLY if it genuinely exists and is re-derivable today.
- Sector terminal standards map onto the ladder via `sectorRungFromRelevance`: evidenced→L2,
  governs→L1, gated→L0. Keep that mapping in sync if the terminal's relevance tags change.
- Adding a new control/standard means adding a `ReadinessItem` (cmmc/enclave domains) or it
  derives automatically from `COMPLIANCE_MAP` (sector domain). Do not duplicate sector data.
- Phased plan: the dashboard + model shipped first; refactoring `/cmmc` and the terminal to
  consume rungs from this model, plus generating the missing evidence docs / assessor packet /
  machine-checkable scripts, are the follow-on phases.

**Generated evidence-doc drafts (decision):** when an `ARTIFACTS` doc is produced as a DRAFT
(e.g. SSP, POA&M via `.local/gen_ssp_poam.py` → `artifacts/atombeam-grid/public/packets/*.docx`,
served at `/atombeam-grid/packets/...`), give it `status: "draft"` + a downloadable `href` —
NOT `"published"`. A draft does NOT promote the family rung: CA stays L2 even though draft
SSP+POA&M exist, because L3 needs an *adopted/re-derivable* artifact and L4 needs independent
(C3PAO) validation. **Why:** a draft is not adopted evidence; promoting on a draft would be the
exact overclaim the ladder exists to prevent. **How to apply:** keep generator FAMILIES/POA&M
data mirrored to `readiness.ts` (rungs, gaps, nextRungNeeds incl. `validation-c3pao` on CA);
scope code claims precisely (auditMiddleware records the request *envelope*, mounted globally;
hash-chain integrity is enclave single-writer only). Regenerate the .docx after any text/data fix.

**Policy-prose honesty rule (from `.local/gen_policy_docs.py`, the 13 doc-* drafts):** in a
DRAFT policy/plan/procedure, present-tense assertions ("X is enforced / changes follow / clocks
are synchronized") are allowed ONLY for controls actually evidenced in the running software. Every
org- or operator-owned control that is not yet implemented MUST be phrased as a `[ORG: ...]`
pending action, never as an in-force statement. **Why:** a draft that reads like adopted policy
overclaims exactly what the ladder prevents; architect review failed the first pass on AC session
lock, CM change-control, and AU time-sync for this. **How to apply:** classify each family —
AC/AU/CM/IA/SC/SI have code nexus (present tense OK for the evidenced parts); AT/IR/MA/MP/PS are
organizational; PE is provider-inherited; RA is scan-only (point-in-time, not a program). 13 docs
drafted; 4 items stay `missing` (ci-gated-scan, fips-crypto, mfa-evidence machine; validation-c3pao
assessment) — not authorable as drafts.

**Assessor packet + scan-gating constraint:** the capstone "Assessment Readiness Packet"
(`.local/gen_assessor_packet.py` → cover .docx + .zip bundling SSP+POA&M+13 policies+MANIFEST,
served at `/atombeam-grid/packets/AtomBeam_AssessmentReadinessPacket_DRAFT.zip`, registered as
`doc-assessor-packet` status `draft`) is a *compilation of drafts* — promotes no rung, lists the 4
open items as explicitly NOT included. **Why ci-gated-scan can't be honestly "published":** only
`pnpm audit` (dependency) is a real CLI gate; `runSastScan`/`runHoundDogScan` are agent-only tool
callbacks (code_execution), NOT shell commands, so they cannot be wired into a CLI validation step,
and "periodic/scheduled" is CI/operator-owned — claiming a full CI-gated SAST/dataflow gate would
overclaim. **How to apply:** packet cover says "CMMC 2.0 L2 readiness target" (not "Level 2" as a
claim); zip builder raises if any bundled doc is missing — regenerate policies first, then packet.
