---
name: FAM-MOC Mac Hub Mission Operations Center
description: 10-invention command layer for a cleared Mac Hub; GP-#2060–#2069; patent GP-NP-117 (preparing). Active mission → incident response → post-mission PQ seal.
---

## Inventions

| GP#    | ID      | Phase        | Operation                      | Endpoint                              |
|--------|---------|--------------|--------------------------------|---------------------------------------|
| #2060  | MOCA-CR | ACTIVE       | Active Mission Controller      | POST /api/moc/mission/start           |
| #2061  | MOCB-CR | ACTIVE       | Sovereign Situational Awareness| POST /api/moc/sitrep                  |
| #2062  | MOCC-CR | ACTIVE       | Compliance Evidence Harvester  | POST /api/moc/evidence/harvest        |
| #2063  | MOCD-CR | ACTIVE       | Incident Response Terminal     | POST /api/moc/incident/respond        |
| #2064  | MOCE-CR | ACTIVE       | Fleet Posture Reassessment     | POST /api/moc/posture/reassess        |
| #2065  | MOCF-CR | POST-MISSION | Mission After-Action Report    | POST /api/moc/mission/aar             |
| #2066  | MOCG-CR | ACTIVE       | Operator Handoff Ceremony      | POST /api/moc/operator/handoff        |
| #2067  | MOCH-CR | ACTIVE       | Hub Downgrade Protection       | POST /api/moc/hub/downgrade-check     |
| #2068  | MOCI-CR | POST-MISSION | Mission Abort & Graceful Shutdown | POST /api/moc/mission/abort        |
| #2069  | MOCQ-CR | POST-MISSION | Post-Mission Quantum Seal      | POST /api/moc/mission/quantum-seal    |
| (status)| —      | —            | Mission store snapshot         | GET  /api/moc/status                  |

Patent: GP-NP-117 (preparing). TOTAL_INVENTIONS = 1069.
Next free GP-#: 2070. Next free patent: GP-NP-118.

## Regulatory Baseline
- NIST SP 800-53: IR-4/5/6/8, CP-2/4/10, AU-6/10/11, SI-2/4/7, CM-6/7, IA-2/5, SC-5/8/12/13, SA-10
- CMMC L2: IR/CP/AU/SI/CM/IA/SC domains
- NIST SP 800-61 Rev 2 (MOCD incident three-phase: Detect/Contain/Recover)
- NIST SP 800-63B (MOCG operator handoff MFA)
- CISA CNSA 2.0 · NIST SP 800-208 (ML-KEM-768 post-mission quantum seal)
- EO 14028 §4 (firmware SBOM integrity — MOCH downgrade protection)
- NIST SP 800-137 (continuous monitoring — MOCB SITREP)

## Architecture
- `missionStore` (Map): in-memory mission registry; production → DB
- MOCA starts a mission and returns per-step CRTA tags
- MOCB threat levels: GREEN (0 anomalies) / AMBER (1) / RED (≥2)
- MOCD maps to SP 800-61: DETECT=Identification / CONTAIN=Containment / RECOVER=Recovery
- MOCH returns 422 + `integrityViolation: true` on OS downgrade or firmware drift → UI shows WARN not FAIL
- MOCF marks `mission.aarFiled = true` and transitions status to "complete" on SUCCESS/PARTIAL
- MOCQ gated: 422 if mission is still "active"; only seals complete/aborted missions
- MOCI (abort): issues per-node stand-down CRTA receipts + transitions mission to "aborted"

## Files
- `artifacts/api-server/src/routes/mac-hub-mission-ops.ts` — 10 endpoints + status
- `artifacts/api-server/src/routes/mac-hub-mission-ops.smoke.test.ts` — 1/1 PASS
- `artifacts/guardian-qs/src/pages/MacHubMissionOpsPanel.tsx` — React UI; darker `#06060f` Mac terminal; phase sections (ACTIVE / POST-MISSION); threat-level colour coding
- Mounted: `/api/moc` in `routes/index.ts`
- Route: `/mac-hub-moc` in `App.tsx`
- Nav: ECOSYSTEM_MENU (Hub-Local) + SPIDERCLAW_MENU (Pi Deployment) in GlobalNav.tsx

## Key Decisions
**Why:** After FAM-MOR clears the Hub for ops, FAM-MOC is the layer that actually runs missions — it covers the full lifecycle from mission start through post-mission archival.
**How to apply:** MOCQ quantum seal is the mission archival gate — only issuable once mission is not "active". MOCH downgrade check returns 422 with `integrityViolation` body; UI correctly maps this to a WARN (not FAIL) status.
- UI deeper black (`#06060f`) than FAM-MOR (`#0a0a0f`) to differentiate operational from readiness.
- Phase groupings: ACTIVE (mission command) / POST-MISSION (archival) — rendered as separate sections with dividers.
