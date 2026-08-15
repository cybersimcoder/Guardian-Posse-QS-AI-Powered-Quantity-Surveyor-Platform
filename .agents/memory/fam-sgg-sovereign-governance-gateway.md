---
name: FAM-SGG Sovereign Governance Gateway
description: End-to-end governance across LNA+LAG+SXC+LCH — composite score, unified timeline, sealed evidence report; GP-#2300–#2309, GP-NP-139
---

## Invention Registry
GP-#2300–#2309 · Patent GP-NP-139 · "End-to-End Sovereign Governance Integrity System"

- SGGA GP-#2300 State Persistence Engine
- SGGB GP-#2301 Cross-Family Audit Aggregator
- SGGC GP-#2302 Real-Time Governance Feed
- SGGD GP-#2303 Governance Health Score (0–100 composite)
- SGGE GP-#2304 Reboot Recovery Protocol
- SGGF GP-#2305 Unified Evidence Package
- SGGG GP-#2306 Executive Posture Dashboard
- SGGH GP-#2307 Governance Alert Engine
- SGGI GP-#2308 Compliance Mapping (NIST + CMMC)
- SGGQ GP-#2309 Governance Report Generator

Next free GP number: **#2310**

## Patent claim
End-to-end sovereign governance integrity system — a unified posture dashboard that aggregates events, scores, and sealed evidence from four independent local sovereignty families (LNA/LAG/SXC/LCH) into a single composite health score and tamper-evident evidence package, enabling continuous end-to-end governance without requiring a cloud dependency.

## APIs (all inside protectedRouter)
- `GET /api/sgg/posture` — composite health score + per-layer status + alerts; CRTA-sealed per call
- `GET /api/sgg/log?limit=N` — unified cross-family event log (UNION across all 4 DB tables)
- `GET /api/sgg/report` — full sealed governance evidence package (JSON download)

## Governance score formula (SGGD)
```
score = (lna.score × 0.35) + (lag.score × 0.35) + (sxc.score × 0.15) + (lch.score × 0.15)
lna.score = max(0, 100 - rogue_count × 25 - lan_only_pi_count × 15)
lag.score = max(0, 100 - pending × 5 - high_risk_pending × 20)
sxc.score = 100 (always, unless table error)
lch.score = 100 (always, unless table error)
grade: A≥95, B≥85, C≥70, D≥50, F<50
```

## Unified log UNION query (SGGB)
Reads from: lna_scan_sessions, lag_actions (non-pending only), sxc_messages+sxc_channels, lch_messages
All joined on a common set of columns: family, event_type, summary, severity, crta_tag, source_id, occurred_at
Ordered by occurred_at DESC, LIMIT 100 (max 200)

## LCH chain persistence (SGGA)
`initLchChain()` exported from lch.ts — call in index.ts as `step("initLchChainHead", ...)` AFTER migrateLchSchema.
Reads `SELECT crta_tag, id FROM lch_messages ORDER BY id DESC LIMIT 1` and sets module-level `prevTag` + `messageCount`.
On empty DB: logs "chain head initialised at genesis" (correct).
On restart with messages: logs `chain head restored from DB: {hash}… (msg #N)`.

## UI page
`/sovereign-governance` — GlobalNav: "Sovereign Governance" under Operations, `Activity` icon
- ScoreRing: circular progress SVG (r=54, -rotate-90, strokeDasharray based on score)
- Layer cards: click-through to individual family pages (/lan-network-analyst etc.)
- Three tabs: Unified Timeline (filterable by family + severity), Layer Details (controls mapped), Evidence Report (export button)
- Polls /api/sgg/posture + /api/sgg/log every 5 seconds
- Export Report: downloads sgg-governance-report-{ts}.json via Blob URL

## Compliance mappings (SGGI)
- LNA: NIST AC-17, SC-7; IEC 62443 SR5.1; CMMC SC.L2-3.13.1
- LAG: NIST AU-2, CM-3; CMMC AU.L2-3.3.1; EO 14028 §4
- SXC: NIST SC-8, SC-28; CMMC SC.L2-3.13.8; FIPS 197
- LCH: NIST AU-3, SI-7; CMMC AU.L2-3.3.2; NIST SP 800-92

**Why:** The four local sovereignty families (LNA/LAG/SXC/LCH) generate events and posture independently but had no unified view. Auditors need a single pane of truth; operators need one score to know if the stack is healthy. SGG closes that gap without adding a new data store — it reads directly from the existing four tables.
