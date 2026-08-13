---
name: FAM-GPCR Gov^rnd Chain Relay + Gov^rnd UI surface
description: GP-#2190–#2199, GP-NP-130; STAG loop closed, SCM council gate, 3 new pages, canonical council hub
---

## What it is
10-invention relay that bridges the Gov^rnd agent governance chain (FAM-GGA) to the three operational sovereignty families (FAM-STA · FAM-SVC · FAM-SCM). Closes two critical open loops: STAG placeholder now has a real upstream writer, and SCM change orders can require GGAC council approval before FCC dispatch.

## Inventions
- **GPCRR** — Relay Register (per-decision CRTA-sealed registry)
- **GPCRS** — Signal Distributor (fanOutToSta() writes to `sta_threat_signals` with `layer='governance'`; back-links `sta_signal_id` on decision row)
- **GPCRC** — Chain Correlator (GGA decisions + STA/SVC/SCM event counts)
- **GPCRD** — Decision Dispatcher (FCC-GPCR-{id}-{ts} fleet broadcast)
- **GPCRE** — Evidence Emitter (OSCAL governance package in GPCRQ)
- **GPCRF** — Feedback Loop Bridge (`gpcr_feedback` table: source_layer + outcome + CRTA)
- **GPCRG** — Governor API Bridge (bridge-status: polls record counts across all 4 families)
- **GPCRH** — Hub Rollup (by-verdict + by-agent + feedback outcome distributions)
- **GPCRI** — Integrity Verification (CRTA re-anchor endpoint)
- **GPCRQ** — Gov^rnd Chain Query (capstone posture + full regulation map + seal)

## Key design decisions
- **STAG closure**: `fanOutToSta()` inserts directly into `sta_threat_signals` (no HTTP round-trip); imports `staTableReady` and awaits it before schema bootstrap
- **SCM gate**: `POST /api/gpcr/scm-gate/:change_id` sets `council_decision_id` + `council_approved` on `scm_change_orders` (ALTER TABLE ADD COLUMN IF NOT EXISTS on init)
- **Bootstrap order**: waits for `staTableReady + scmTableReady` via `Promise.all` before running own `ensureSchema()` to avoid race on the STA/SCM tables it writes to
- **No circular imports**: GPCR writes raw SQL to sta_threat_signals without importing STA router functions; only imports the `staTableReady` promise

## Route & tables
- Routes: `/api/gpcr` — 13 endpoints
- Tables: `gpcr_decisions`, `gpcr_feedback`, `gpcr_audit` + ALTER on `scm_change_orders`

## UI pages (Option C)
- `/govrnd-council` → `GovrndCouncilHub.tsx` — canonical council hub (replaces dead /gp-governer-council link)
- `/govrnd-hive-mind` → `GpgvHiveMind.tsx` — FAM-GPGV interactive 12-agent SVG orbital; GPHM-CR/GPMC-CR/GPSD-CR receipts
- `/govrnd-cross-chain` → `GpccCrossChain.tsx` — FAM-GPCC ILC-CR/CCRC-CR/PAHM-CR/GPCC-SD receipts; live bridge-status polling
- Nav: "Gov^rnd" group in DEPLOY_MENU: Council (Users) · Hive Mind (Brain) · Cross-Chain (GitMerge)

## Regulatory coverage
NIST CA-7/PM-3/PM-9/SA-15/SI-4/IR-4 · NIST AI RMF GOVERN 1.1/1.2/5.1 · MANAGE 2.2
EO 14110 §5 · EO 14028 §7 · EU AI Act Art. 9/14 · CMMC IR.L2-3.6.1/CA.L2-3.12.3

## GP record
- GP-#2190–#2199 · GP-NP-130 (preparing)
- TOTAL_INVENTIONS = 1,199
- Next free GP: #2200

**Why:** Gov^rnd was a UI-only surface with no live data loop. GPCRS now makes every council decision appear as a real threat signal in STA, and the SCM gate means no critical config change can bypass the council — creating a genuine closed governance loop rather than a one-way decision log.
