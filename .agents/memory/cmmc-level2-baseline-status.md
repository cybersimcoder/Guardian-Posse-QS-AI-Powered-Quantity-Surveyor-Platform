---
name: CMMC Level 2 baseline status
description: Authoritative baseline and rollout status to use when maintaining the CMMC Evidence Hub.
---

Keep the CMMC Level 2 control catalog aligned to the 110 requirements and 14 families in NIST SP 800-171 Revision 2. Do not introduce the Revision 3-only PL, SA, or SR families without a new authoritative CMMC rule.

For cloud production preparation, the user wants coverage tracked against all 320 Level 2 assessment objectives, with particular attention to software development and cloud service responsibilities. Prioritize these areas without treating them as the full assessment scope.

**Why:** Official sources reviewed on 2026-08-29 did not establish a CMMC Level 2 migration to Revision 3. DoW CIO reported Phase II suspended on 2026-07-13, while Phase I self-assessment requirements remain in effect.

**How to apply:** When changing CMMC controls or customer-facing status text, verify the current eCFR, DoW CIO CMMC program page, and NIST publication. Preserve automated guards for 110 unique requirements across 14 domains.

The user requires logging and receipted events to support passing an actual CMMC
assessment, not merely display control mappings.

**Why:** The user explicitly identified audit logging as a major assessment need.
Working source code or a control label alone does not demonstrate operating
effectiveness on the installed Hub/Pis.

**How to apply:** Separate application-event hardening from organization-approved
event selection/retention, human accountability, demonstrated alert delivery,
time-source operation, administrator restrictions and deployed source coverage.
Do not fabricate an approved retention period or mark an AU objective MET from
counts, receipt presence, service-log rotation or unsigned hashes.

Minimum audit-log retention is **one year**, selected by the user on
2026-11-12. Treat this as an organization-selected minimum, not a universal
CMMC rule or authorization for automatic disposal.

**Why:** The user answered the explicit audit-retention approval question with
"One year."

**How to apply:** Preserve the minimum in controlled policy and new audit
evidence; qualify actual storage/backup coverage separately. Do not equate
short rotating diagnostic logs with the audit-retention store or claim all
historical/source families are covered by an API-only safeguard.

Do not transfer specialized-asset treatment between assessment levels.
Qualifying specialized assets are excluded from the Level 1 self-assessment
scope; at Level 2 they are in scope with the specified documented, risk-based
treatment.

**Why:** The official Level 1 and Level 2 scoping guides deliberately assign
different treatment. A familiar device name, an IoT label, or a network
connection alone does not establish the right scope decision.

**How to apply:** Check current 32 CFR 170.19(b) and (c) and the corresponding
guide. Establish the actual information handled, function, connections,
security-protection role, and specialized-asset conditions before selecting
the treatment; do not adopt an abbreviated practice explanation as authority.

For educational explanations, distinguish historical training/process names
from the current authoritative deliverables and credential arrangements.

**Why:** Older practice material uses “CMMC Findings Brief” and Licensed
Training Provider. CAP v2.0 names the reviewed out-brief deliverable Assessment
Results Briefing; current training sources use Approved Training Provider.
The ISACA CCI page describes approved official curriculum, not blanket
authorization for every course on NARA CUI or DFARS.

**How to apply:** Recheck the current CAP and CAICO/instructor/provider
sources before explaining professional training or assessment communications.
Keep provisional daily findings separate from reviewed results, and government
CUI learning resources separate from professional-course approval.

Use the fifteen FAR safeguarding requirements as the current regulatory Level 1
baseline; do not present a historical seventeen-practice crosswalk as the current
normative count.

**Why:** 32 CFR 170.14(c)(2), checked on 2026-11-14, expressly identifies FAR
52.204-21(b)(1)(i) through (xv). Earlier instructional mappings can use different
practice groupings and numbering.

**How to apply:** Cite the current rule and clause when giving Level 1 counts.
Keep that count distinct from Level 2's 110 Revision 2 requirements.