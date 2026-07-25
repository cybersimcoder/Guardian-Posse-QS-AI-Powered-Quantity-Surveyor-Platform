---
name: Nuclear D&D Regulatory Compliance Pipeline
description: Design decisions for the schedule-upload → regulatory-compliance-mapping pipeline in Guardian QS
---

## What was built
`schedule-reg-mapper.ts` — purely client-side (no API). Runs `mapScheduleRegCompliance(allActivities)` → `RegComplianceResult`. Displayed on schedule-snapshot page after the DCMA sweep section as "NRC Regulatory Compliance Mapping". PDF export via `exportRegCompliancePDF` in `export-reports.ts`.

## Key design decisions

**Activity name scan, not activity codes or WBS paths.**
Nuclear D&D schedule authors encode regulatory intent in the activity name (e.g., "MARSSIM FSS Class 1 Unit Survey — North Wing"). Codes are arbitrary; WBS paths are project-specific. Names carry the regulatory signal.
**Why:** P6 XER files from real D&D programs (Wolf Creek, etc.) follow NRC guidance document vocabulary in activity names — this is where keyword matching has the highest signal-to-noise ratio.

**Severity formula: `complete → low` overrides all else.**
Even a "critical" pattern on a 100%-complete activity is downgraded to `low`.
`late + isCritical → critical`; `late (not CP) → base severity`; `at-risk + critical base → high`; `on-track → medium or low`.
**Why:** A completed MARSSIM FSS activity is not a compliance risk, even though the keyword matches a critical regulation. Severity must reflect current risk, not historical relevance.

**20 patterns covering:** MARSSIM/FSS, 10 CFR 50.82 (LTP), PSDAR, ALARA, HSA, DCGL, LLRW/waste class, NRC submittals, groundwater monitoring, spent fuel/ISFSI, radiological surveys, instrument calibration, DSAR, safeguards, dosimetry, effluent monitoring, 10 CFR 61 LLW class, survey unit design, WRS/sign test, decommissioning trust fund.

**Ask endpoint system prompt** (`schedules.ts` POST /schedules/:id/ask) — extended with 14 regulation-to-topic bullet points so natural-language Q&A over uploaded schedules cites specific CFR sections and NUREG documents when activities mention nuclear D&D topics.

## How to apply
- When adding new regulatory patterns, edit `PATTERNS` array in `schedule-reg-mapper.ts` — add `regex`, `regulation` (short label), `cfr` (citation), `risk` (one-line), `baseSeverity`.
- The `RegCompliancePanel` auto-renders if `regCompliance` memo is non-null (i.e., any activities exist) after parse. The "Compliance Brief" export button only shows when `regCompliance.items.length > 0`.
- `exportRegCompliancePDF` in `export-reports.ts` follows the same `docHeader`/`docFooter`/`sectionHeading` helper pattern as all other QS PDF exports. Uses `ORANGE_P` as accent color to distinguish from teal (schedule) and amber (DCMA sweep).
