---
name: Energration team capability matrix
description: Conventions for the atombeam-grid /team page and its data model when adding members.
---

# Energration Team Capability Matrix (atombeam-grid `/team`)

Data-driven page. Single source of truth is `src/data/team.ts` (`TEAM` array);
`src/pages/TeamMatrix.tsx` renders every member from it. Adding a member = one
entry in `TEAM`; the dossier, matrix, metrics, and roster all render automatically.

## Named-partner sub-teams live in a separate exported array
A named-partner org (e.g. Ark-Tos Cybersecurity) is split out into its own
exported array (`ARKTOS_TEAM`) in `team.ts`, not left inside `TEAM`. The page
renders it as its own section (`MemberDossier` takes an `org` prop for the
identity-bar label) and folds its length into the "Members" stat and page
H1/masthead title. `scripts/gen-team-pdf.mjs` is a separate MANUAL-regen
dossier renderer (Energration-branded, `ENR-TCM-001`) that duplicates the web
page's TEAM.forEach loop — it does NOT auto-pick-up new arrays and must be
updated in lockstep (import the new array, add a render pass + section
header, fold its length into the MEMBERS count) or the PDF silently drops
those members.

## Provenance is mandatory and load-bearing for honesty
Each `TeamMember` has a required `basis: "resume" | "self-reported"`.
- `"resume"` → backed by a verifiable career record; dossier shows green
  "Résumé-backed record".
- `"self-reported"` → supplied without a resume; dossier shows amber
  "Self-reported · record pending".

**Why:** this artifact follows a strict honesty posture. For self-reported
members, do NOT fabricate quantified metrics, certifications, education, or
recognition. Leave `certifications`/`education`/`recognition` as `[]` (the page
renders graceful "record pending" fallbacks) and phrase `evidence` as the stated
specialization, not invented specifics.

**How to apply:** when you change provenance semantics, keep three places in
sync or the page contradicts itself — the masthead "How to read this" note in
`TeamMatrix.tsx`, the file-level + `Capability.evidence` docstrings in `team.ts`,
and the per-dossier identity-bar label. An architect review caught the masthead
still claiming "verifiable career record" for everyone after a self-reported
member was added.

Proficiency scale is a fixed 4-level model (`LEVELS`/`LEVEL_ORDER`, L1 Working →
L4 Expert), styling mirrors the readiness-dashboard RungLadder/RungBadge pattern.

## Don't conflate credential categories in `clearance`
`clearance` is for actual security-clearance status only (Q/Secret/TS/SCI). A
DoD Personnel Reliability Program (PRP) status is a reliability qualification,
NOT a clearance level — it has its own optional field `personnelReliability` and
its own render chip. **Why:** an architect review flagged that stuffing PRP into
`clearance` (and worse, making it a member's ONLY "clearance") misrepresents the
category. **How to apply:** when a new credential type appears, ask whether it's
genuinely a clearance before adding it to `clearance`; if not, give it a distinct
field + chip rather than overloading an existing one.

## "Coming soon" teammates
Incoming members who have no dossier yet are a SEPARATE lightweight model
(`IncomingMember` / `INCOMING` in `team.ts`), NOT empty `TeamMember` entries —
an empty `TeamMember` would render a broken dossier and skew the avg/cap counts.
They render as dashed "Joining soon" cards and are excluded from the masthead
member count (which stays `TEAM.length`).

## Downloadable document = browser print-to-PDF
There is no PDF library; "Download document (PDF)" calls `window.print()` and the
user picks "Save as PDF". The on-page document IS the export.
**Why:** html2canvas/jspdf choke on this artifact's Tailwind v4 oklch colors, and
the page is already laid out as a formatted document — print is faithful and
dep-free.
**How to apply:** print rules live in `index.css` `@media print`, scoped to the
`.team-matrix-doc` page-root class so other artifact pages are unaffected. Keep
`print-color-adjust: exact` (so the dark/volt theme renders), hide `header`/
`footer`/`.no-print`, and only `break-inside: avoid` small blocks (cards) — never
whole dossier sections (they exceed a page). The print handler restores
`document.title` on `afterprint` AND a setTimeout fallback (some webviews never
fire `afterprint`).

## Résumé ingestion: PII + provenance discipline
When promoting a member to `basis: "resume"` from an uploaded résumé:
- The uploaded source file (e.g. `attached_assets/*.doc`) almost always carries
  PII — street address, phone, personal/work email. This artifact is no-PII, so
  DELETE the source file from the repo after extracting; don't leave it tracked.
  An architect security review will flag it even if `team.ts` omits those fields.
- A `basis:"resume"` profile must contain ONLY résumé-verifiable claims. If the
  user verbally adds a specialty the résumé doesn't substantiate (e.g. Chris's
  "offline LLM" focus — résumé only proves the CTO role at the AI company),
  keep it but label that single capability's evidence as "(Self-reported; not
  detailed in his résumé.)" so résumé-backed and self-reported aren't conflated.
- Client-name anonymization on privacy request: if a member is private, strip ALL
  third-party client/engagement names from every field (evidence, highlights,
  summary, recognition) — replace with sector descriptors ("healthcare- and
  financial-sector clients") and add a summary line like "Client names and
  engagement specifics are withheld by request." The member's OWN brand/ventures
  and OWN IP (e.g. a filed provisional patent) are NOT client leaks — keep those.
  Drop forward-looking projections (revenue/seed targets) since they aren't
  achievements. Display order is the `TEAM` array order, not source-definition order.

## Provenance-vs-PII tension (recurring architect flag)
An architect review will rate résumé additions a "Fail" on *auditability* because
the source résumé was deleted, so it cannot re-verify highly specific claims
(project codenames, unit-test counts, revenue/sales metrics). This is EXPECTED and
NOT a real fabrication finding.
**Why:** the two requirements genuinely conflict — strict no-PII says delete the
source; strict auditability wants the source kept. This project's settled
resolution: faithful paraphrase into `evidence` + the `basis:"resume"` label IS the
accepted provenance. Do NOT re-commit a résumé to satisfy a reviewer.
**How to apply:** before deleting the source, verify each `evidence`/`highlight`
line is faithful to it and years aren't inflated; keep new résumé-backed members
consistent with how existing ones (e.g. Travis) present their own résumé metrics —
don't single out one member for softening. Do not build an unrequested separate
provenance/claim-map file unless the user asks.
