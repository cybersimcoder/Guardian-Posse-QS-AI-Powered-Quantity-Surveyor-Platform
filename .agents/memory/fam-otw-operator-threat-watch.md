---
name: FAM-OTW Operator Threat Watch
description: GP-#2395–#2404 · GP-NP-146 — Sovereign threat aggregation from BBW + HNL into unified watch surface.
---

## Inventions
- OTWA (GP-#2395) Threat Aggregator — pulls from `bbw_loot_vault` + `lsoa_hn_log_entries` (threat_score ≥ 30)
- OTWB (GP-#2396) Severity Scorer — 0-100 composite with recency decay (40% floor over 7 days)
- OTWC (GP-#2397) Alert Dispatcher — email via `sendMail` when new critical threats (≥80) found in sweep
- OTWD (GP-#2398) Watch Dashboard Feed — SSE `/otw/feed`, `otwSseClients` Set<Response>
- OTWE (GP-#2399) Threat Receipt Chain — CRTA on every INSERT
- OTWF (GP-#2400) Evidence Export — JSON + CSV via `GET /otw/export?format=csv`
- OTWG (GP-#2401) Operator Acknowledgment — ack/escalate/dismiss, all CRTA-sealed
- OTWH (GP-#2402) Scheduled Threat Sweep — 5-min setInterval after `otwTableReady`
- OTWI (GP-#2403) Threat Correlation Engine — auto-escalates IPs with 3+ threats in 15-min window
- OTWJ (GP-#2404) Threat Intelligence Brief — GPT-4o-mini via AI_INTEGRATIONS_OPENAI_API_KEY proxy

## Tables
- `otw_threat_records` — threat_id UNIQUE, source/source_ref/category/severity/title/device_ip/acknowledged_at/escalated/dismissed/receipt_crta
- `otw_alert_log` — email/SMS dispatch log
- `otw_sweep_runs` — each sweep run with receipt_crta

## Routing
- Router file: `artifacts/api-server/src/routes/otw.ts`
- Mounted: `protectedRouter.use(otwRouter)` in `index.ts` — ALL routes require Clerk auth
- Routes: GET /otw/spec, GET /otw/threats, POST /otw/threats, POST /otw/threats/:id/ack|escalate|dismiss, POST /otw/sweep, GET /otw/sweep/last, GET /otw/score, GET /otw/feed (SSE), POST /otw/brief, GET /otw/export, GET /otw/alert-log

## Guardian-QS frontend
- Page: `artifacts/guardian-qs/src/pages/OperatorThreatWatch.tsx`
- Route: `/otw-dashboard` in `App.tsx`
- Features: score gauge (SVG 270° arc), SSE live event feed, threat table with ACK/ESC/dismiss, AI brief panel, export link, sweep button, filter by source/severity

## LSOA admin panel
- `installer_sent_at TIMESTAMPTZ` column added to `lsoa_early_access` (IF NOT EXISTS migration in lsoaTableReady)
- `POST /lsoa/early-access/:email/send-installer` now sets `installer_sent_at = NOW()` on success
- admin.tsx: removed localStorage sentinel; uses `s.installer_sent_at` from API response; localSent Set tracks current-session sends before re-fetch

## Contact form fix
- `artifacts/api-server/src/routes/contact.ts` now uses `sendMail` from `../lib/mailer.js` (not Resend)
- `replyTo?: string` field added to `MailOptions` interface in `mailer.ts` and passed through to nodemailer
- Removed `isEmailConfigured()` guard — always fires if GMAIL_EMAIL/GMAIL_APP_PASSWORD are set

**Why:** Resend (`RESEND_API_KEY`) was never set; Gmail SMTP via nodemailer is the live email path across the whole codebase.

**Next GP family:** GP-#2405+ (TBD).
