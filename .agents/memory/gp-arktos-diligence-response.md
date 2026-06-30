---
name: GP/Ark-Tos due-diligence response
description: Rules for answering the Energration partnership due-diligence questionnaire honestly (what is grounded vs. what must be deferred to counsel) and the current document posture.
---

# Guardian Posse × Ark-Tos due-diligence response

Plain-language instrument answering the Energration 28-question partnership
questionnaire. Generator: `artifacts/atombeam-grid/scripts/gen-diligence-pdf.mjs`
(standalone pdfkit); output PDF lands in `attached_assets/`.

**Document posture (durable):**
- NO holding company. The structure is ONE fresh new entity (S-Corp OR C-Corp,
  chosen with counsel) listing every participating person; Guardian Posse and
  Ark-Tos keep their own brands. "CPWE AI" must NOT appear anywhere product-facing.
- NO provenance tag pills (no PUBLISHED/STATED/PENDING/FLAG system). Honesty is
  carried by the prose itself, in plain ~6th-grade language.
- Cybersecurity is a service line (Ark-Tos + Guardian Posse Cybersecurity,
  gpcybersecurity.com — a real domain).

**Answer-every-question policy (current, supersedes any "defer in prose" guidance):**
Every one of the 28 questions must have a SUBSTANTIVE answer. No answer may consist
only of "our lawyers will gather/provide/confirm." For legal/financial/ownership
items, state the principals' direct position now + point to "the data room" for
supporting docs. **Why:** the user explicitly rejected bare deferrals (flagged Q14,
Q15) and wanted every question answered.
**Valuation posture (UPDATED — supersedes the old "no number" rule):** the principals
directed INITIAL valuations into Q28 — Guardian Posse "over $20 million", Ark-Tos
"about $27 million" — framed as the principals' own initial figures with the final
number "backed by a written valuation set with financial advisors." Q26 points to
Q28 for the figures. These are principal-asserted, not agent-invented — that is the
line: state numbers the user/principals give, never fabricate your own. The
software-assets inventory in Q26 still carries NO dollar figure.

**Q26 flagship ecosystem platforms (durable):** six SOFTWARE PRODUCTS — Authentia
(identity/auth, AuthentiaAD.com), Audit AI Systems (assurance, AIAIAuditor.com),
OT COMPLY (OT/ICS compliance, OTComply.com), Redline (contract review), Charted
(analytics/BI), Northbook FP&A (financial planning) — are detailed at the PRODUCT
level in Q26 via the `ECOSYSTEM_PLATFORMS` array + `ECOSYSTEM_PLATFORMS_LIST`
sentinel. **They are software platforms, NOT patents** — never list them in the
patent PORTFOLIO. Their source overview ("Software_Portfolio_Overview" docx) attaches
illustrative valuations that ASSUME full production readiness — directional only, not
appraisals; deferred to Q28/advisors, no per-product dollar figure in Q26. Do NOT
assert any patent/"provisional filed" status for these (the docx claims one for
Authentia; it is not in STATUS.md/patent.ts, so it is not stated as fact).

**Honesty hard limits that still bind (never cross even when answering):** do NOT
invent ownership %, company registration state, or USPTO application numbers. Phrases like "with our lawyers/advisors" INSIDE a substantive
answer are fine; a deferral as the WHOLE answer is not. Natural verification language
("a standard title review will confirm", "to the principals' knowledge") is allowed.

**Grounded facts that hold (from team.ts / patent.ts / readiness.ts / published sites):**
- Patents: #01–#10 provisional, filed 2026-06-22 (no USPTO receipts/app numbers yet
  → say "patent application filed", NOT "Patent Pending"; flip to "Patent Pending"
  only after receipts). #11–#13 in preparation. Inventor James Michael Collins,
  owner Guardian Posse, LLC. Being re-filed pro se as non-provisional utility apps.
- Ark-Tos: Chris Grauel is sole inventor of one filed plasma-energy provisional;
  owner-of-record still to be confirmed by counsel (inventor ≠ owner).
- Entities are currently LLCs taxed as S-corp; questionnaire says "Guardian Posse
  Inc." — flag the LLC-vs-Inc. name mismatch, do not adopt "Inc."
- Two CURRENT federal employees are OCI/conflict factors: Christopher Stephens (VA)
  and John Weathersby (FEMA, the 2nd Ark-Tos principal). Weathersby NOW has a
  résumé-backed team.ts dossier + substantive Q2/Q3 answers (FEMA Federal Disaster
  Recovery Officer; founder of Open Source Software Institute & Open Technology
  Center of Excellence; >$20M federal grants/contracts) — the old "no public profile,
  don't invent one" rule is superseded. His raw résumé PDF lives in attached_assets
  (NOT web-served) and carries personal phone/email/street — keep that PII OUT of
  team.ts and the questionnaire (city-level location only). Federal-employee
  ethics/invention-rights analysis still deferred to counsel.
- Security posture (honest): no-network enclave, default-deny egress, hash-chained
  audit; FIPS-140 NOT in place; CMMC self-assessed L2 (L3 SI family), no C3PAO; SBOM
  is source-level; full OSS license inventory deferred.
- Clearance wording standard: anyone with active TS is described as "TS/SCI capable"
  (not "SCI-eligible"). Travis A. Taylor AND Christopher Stephens both carry a
  `clearance: "Active TS · TS/SCI capable"` field in team.ts and are named as such in
  the diligence Q on clearance/OCI.
- Roster (published team.ts dossiers): Collins (CEO & Founder), Travis A. Taylor
  (CIO & CISO, active TS · TS/SCI capable), Christopher Stephens (Co-Owner/CTO, also
  VA analyst, active TS · TS/SCI capable), Greg Hyatt (COO), Jeremy Millen (client-facing partner); Ark-Tos:
  Grauel (Founder & CEO) + Weathersby. All "Guardian Posse" affiliations — CPWE AI
  was removed from team.ts.
- Time in operation: GP since 2025, commercial launch June 2026; Ark-Tos ~7 years;
  exact formation dates/jurisdiction deferred to counsel.
