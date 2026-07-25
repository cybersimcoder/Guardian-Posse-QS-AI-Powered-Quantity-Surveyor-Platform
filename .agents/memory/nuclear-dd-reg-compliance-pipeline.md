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

## Offline / local-model skill injection layer (added same session)

Server-side: `nuclear-dd-knowledge.ts` — 11 topic-keyed knowledge blocks.
- `detectTopics(text)` → topic keys; `buildKnowledgeContext(topics, { isLocal })` → injection string.
- `isLocal: true` with empty topics → injects 5-block baseline (local model has no NRC training).
- Injected into: `chat.ts` (KOJIE), `schedules.ts` ask handler, `spiderclaw-core.ts` `/workflow/run`, `sc-skill-packs.ts` skill-packs/ask.
- Nuclear D&D skill pack added to `sc-skill-packs.ts` SKILL_PACKS — 11 docs, ingestion-ready via Skill Packs UI.

Client-side: `nuclear-dd-skills.ts` (guardian-qs/src/lib) — browser/Electron mirror.
- `buildSparkSystemContext(userMessage, forceAll?)` → full system-role string for `sparkChat()`.
- `KOJIE_BASE_CONTEXT` — compact identity for off-topic queries.

**Why:** A 7–14B local model instructed to "cite NUREG" without knowing NUREG content will hallucinate regulation numbers and DCGL values. Explicit knowledge injection is the only reliable solution for offline deployments.

## How to apply
- When adding new regulatory patterns, edit `PATTERNS` array in `schedule-reg-mapper.ts` — add `regex`, `regulation` (short label), `cfr` (citation), `risk` (one-line), `baseSeverity`.
- When adding new knowledge blocks, add to BOTH `nuclear-dd-knowledge.ts` (server) and `nuclear-dd-skills.ts` (client) so offline and online paths stay in sync.
- The `RegCompliancePanel` auto-renders if `regCompliance` memo is non-null (i.e., any activities exist) after parse. The "Compliance Brief" export button only shows when `regCompliance.items.length > 0`.
- `exportRegCompliancePDF` in `export-reports.ts` follows the same `docHeader`/`docFooter`/`sectionHeading` helper pattern as all other QS PDF exports. Uses `ORANGE_P` as accent color to distinguish from teal (schedule) and amber (DCMA sweep).
