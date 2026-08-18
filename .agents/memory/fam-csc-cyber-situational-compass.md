---
name: FAM-CSC Cyber Situational Compass
description: GP-#2405–#2414 · GP-NP-147 — NIST CSF 2.0 situational scoring from OTW+HNL+LNA+BBW telemetry.
---

## Inventions
- CSCA (GP-#2405) CSF Function Mapper — maps live telemetry → ID/PR/DE/RS/RC
- CSCB (GP-#2406) Situational Score Engine — 0-100 composite with weighted CSF functions
- CSCC (GP-#2407) Live Threat Horizon — SSE `/csc/feed`, `cscSseClients` Set<Response>
- CSCD (GP-#2408) CMMC Practice Coverage Map — 13 CMMC domains, score-derived coverage
- CSCE (GP-#2409) Incident Timeline Reconstructor — 48h chronological from OTW+HNL+BBW
- CSCF (GP-#2410) Gap Analysis Generator — deterministic gap generation from low-score functions
- CSCG (GP-#2411) Posture Improvement Plan — GPT-4o-mini numbered action plan
- CSCH (GP-#2412) Evidence Bundle Assembler — CRTA-sealed snapshot via POST /csc/snapshot
- CSCI (GP-#2413) Compass Report Generator — JSON posture report download
- CSCJ (GP-#2414) Regulatory Crosswalk — NIST CSF ↔ CMMC ↔ IEC 62443 ↔ EO 14028

## Score Formula (CSCB)
- IDENTIFY: lna_devices + hnl_total presence
- PROTECT: 80 − bbwHighPenalty − critical×3
- DETECT: 40 + hnlDetect + otwDetect − escalated×5
- RESPOND: ackRate×70 + (escalated===0 ? 25 : 5)
- RECOVER: 90 − avgSevPenalty − critical×4
- Composite: ID×0.15 + PR×0.25 + DE×0.25 + RS×0.20 + RC×0.15

## Tables
- `csc_snapshots` — per-snapshot CSF scores + telemetry counts + receipt_crta
- `csc_gap_records` — per-gap records linked to snapshot_id

## Routing
- Router: `artifacts/api-server/src/routes/csc.ts`
- Mounted: `protectedRouter.use(cscRouter)` in index.ts — ALL routes require Clerk auth
- Routes: GET /csc/spec|compass|snapshots|gaps|timeline|cmmc|crosswalk|feed, POST /csc/snapshot|plan|report

## Guardian-QS Frontend
- Page: `artifacts/guardian-qs/src/pages/CyberSituationalCompass.tsx`
- Route: `/csc-dashboard` in App.tsx
- Features: SVG pentagon spider chart (5 CSF functions), gauge bars, 5 tabs (overview/gaps/timeline/cmmc/crosswalk), AI plan, snapshot button, JSON report download

## LSOA / Contact Fixes (same session)
- CodeLine `children: string` bug → `Array.toString()` joined with commas → caused `,https://` in curl copy; fix: pre-compute string before passing as children
- install.sh GP_HUB: `REPLIT_DOMAINS` was used without `/api-server` suffix; fixed to append it
- contact.ts: now uses `sendMail` from mailer.ts; removed dead Resend `isEmailConfigured()` guard
- mailer.ts: added `replyTo?: string` to MailOptions, passed through to nodemailer

**Why:** REPLIT_DOMAINS gives the proxy hostname; API server lives at /api-server sub-path in Replit multi-artifact setup.

**Next GP family:** GP-#2415+ · FAM-EIA Edge Intelligence Aggregator (GP-NP-148).
