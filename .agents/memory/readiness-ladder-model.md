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
