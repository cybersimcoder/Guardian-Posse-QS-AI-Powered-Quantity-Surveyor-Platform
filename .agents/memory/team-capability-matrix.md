---
name: Energration team capability matrix
description: Conventions for the atombeam-grid /team page and its data model when adding members.
---

# Energration Team Capability Matrix (atombeam-grid `/team`)

Data-driven page. Single source of truth is `src/data/team.ts` (`TEAM` array);
`src/pages/TeamMatrix.tsx` renders every member from it. Adding a member = one
entry in `TEAM`; the dossier, matrix, metrics, and roster all render automatically.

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
