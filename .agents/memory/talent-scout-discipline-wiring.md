---
name: Talent Scout — adding a discipline
description: The cross-file wiring required when adding a DisciplineId to the kojie-talent-scout ontology so it stays buildable, fully rendered, and honest.
---

Adding a new `DisciplineId` to the talent-scout recruiting ontology is additive but touches more than the ontology dir. Miss any of these and you get either a typecheck failure or a half-rendered / dishonest discovery surface.

**Required (build breaks otherwise):**
- `src/ontology/types.ts` — add to the `DisciplineId` union.
- `src/pages/Jobs.tsx` — `DISCIPLINE_MATCHERS` is a `Record<DisciplineId, RegExp>` (exhaustive). A new id forces a new regex entry or `tsc` fails. Matchers own *recall* (heuristics over posting text); the ontology owns *identity*. Use distinctive tokens; avoid noise like bare "engineer"/"embedded"/"real-time".

**Required for the discipline to actually function / render:**
- `src/ontology/disciplines.ts` — Discipline record (label, blurb, occupationalCategory, keywords). The `/jobs?discipline=<id>` landing page is fully data-driven off this.
- `src/ontology/skills.ts` + `roleFamilies.ts` — at least one role family, or the discipline has no roles for the scout's title filter / JSON-LD.

**Required to stay consistent + honest (static, NOT auto-generated from the ontology):**
- `public/sitemap.xml` — add a `?discipline=<id>` `<url>`.
- `public/llms.txt` — add to "Disciplines Covered" and bump the "Ontology revision identifier" + "Updated:" date. The file *claims* to list every covered discipline, so omitting one makes the machine-readable guidance inaccurate.

**Why:** ids are stable bridge keys baked into saved pipeline rows, sourced-contact URLs, and sitemap links — NEVER rename one; add a new id and migrate. The recruiting ontology is a *recognition taxonomy* (what the AI scout spots in a JD/candidate), not a capability claim by the company — keep skill labels framed that way under the STRICT-HONESTY ethos.
