---
name: CMMC AT+IR L1 rung evidence
description: How AT and IR families reached L1; SecurityPostureBriefing page design; pg query type-flow gotcha.
---

## AT family — L1 evidence artifact
- `/security-briefing` page (atombeam-grid) is the AT.L2-3.2.1 awareness activity artifact.
- 8 collapsible control cards (AC/AU/MP/CM/IR/SC/SI/AT), §2 threat-indicator table, §3 reg-scope table, §4 browser-only acknowledgment.
- `evidencedBy: ["doc-security-posture-briefing"]` in readiness.ts.
- AT.L2-3.2.2 (supply-chain threat) satisfied by dep-audit gate surfacing CVEs.
- **Gap preventing L2:** no formal training plan, completion records, role-based curriculum, or periodic refresh cadence.

## IR family — L1 evidence artifact
- `GET /api/verigate/nuclear/incidents` in verigate-nuclear.ts: surfaces every verdict=FAIL/REJECTED VeriGate anchor as a structured IR record with irLifecyclePhase, severity, CMMC tags, NQA-1 Req 16, 10 CFR 73.77 applicability note.
- `evidencedBy: ["machine-verigate-chain", "machine-audit-chain"]` in readiness.ts.
- **Gap preventing L2:** no incident testing exercises, escalation procedures, or response team roles.

## Linac page regulatory mapping (§4)
- Added 11-row table mapping VeriGate families A/B/C/D/E to ASTM E2807, NQA-1, ASME Sec XI App VIII, NRC Reg Guide 1.162, 10 CFR 50 App B, 10 CFR 50 App J.
- Sections renumbered: old §4 Honesty → §5, old §5 Cross-links → §6.

## pg pool.query<T> type-flow gotcha
- `pool.query<T>()` generic does NOT reliably flow into `.map()` or `.filter()` callback params in this project's pg setup.
- **Fix:** declare the row type at **file scope** (not inside try block), then `const rows: T[] = qr.rows` explicitly; also annotate the map callback param `(r: T)`.
- Any future endpoint with typed rows should follow this same pattern.
