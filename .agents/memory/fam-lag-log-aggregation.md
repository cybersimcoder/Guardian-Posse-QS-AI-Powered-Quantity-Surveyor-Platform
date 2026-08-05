---
name: FAM-LAG Log Aggregation Suite
description: 30-invention sovereign log intelligence suite — GP-#1854–#1883, TOTAL_INVENTIONS=882, next free GP-#1884.
---

## Patent Family
- Family: FAM-LAG — Log Aggregation, Search & Sift Suite
- GP range: GP-#1854–#1883 (30 inventions)
- TOTAL_INVENTIONS: 882
- Next free GP: GP-#1884

## Receipt Types (all 30)
| #  | GP-#  | Receipt     | Name                     |
|----|-------|-------------|--------------------------|
| 1  | 1854  | LGSR-CR     | Log Stream Router        |
| 2  | 1855  | LGES-CR     | Log Event Schema         |
| 3  | 1856  | LGBD-CR     | Log Batch Deduplicator   |
| 4  | 1857  | LGMR-CR     | Log Merkle Root          |
| 5  | 1858  | LGSB-CR     | Log Sovereignty Bundle   |
| 6  | 1859  | LGTF-CR     | Log Timeframe Filter     |
| 7  | 1860  | LGEF-CR     | Log Effect Filter        |
| 8  | 1861  | LGPF-CR     | Log Pattern Filter       |
| 9  | 1862  | LGFS-CR     | Log Full-Text Search     |
| 10 | 1863  | LGVS-CR     | Log Vector Search        |
| 11 | 1864  | LGCX-CR     | Log Cross-Correlation    |
| 12 | 1865  | LGSH-CR     | Log Shard Handler        |
| 13 | 1866  | LGAI-CR     | Log AI Query             |
| 14 | 1867  | LGCA-CR     | Log Causal Analyzer      |
| 15 | 1868  | LGIM-CR     | Log Impact Mapper        |
| 16 | 1869  | LGML-CR     | Log ML Anomaly           |
| 17 | 1870  | LGSP-CR     | Log Signature Profile    |
| 18 | 1871  | LGRE-CR     | Log Replay Engine        |
| 19 | 1872  | LGCM-CR     | Log Compliance Mapper    |
| 20 | 1873  | LGNE-CR     | Log NERC CIP Evidence    |
| 21 | 1874  | LGNR-CR     | Log NRC Evidence         |
| 22 | 1875  | LGCL-CR     | Log CMMC Evidence        |
| 23 | 1876  | LGFR-CR     | Log FedRAMP Evidence     |
| 24 | 1877  | LGOT-CR     | Log OT Protocol          |
| 25 | 1878  | LGAL-CR     | Log Alert Engine         |
| 26 | 1879  | LGWH-CR     | Log Webhook Bridge       |
| 27 | 1880  | LGSC-CR     | Log SIEM Connector       |
| 28 | 1881  | LGEX-CR     | Log OSCAL Export         |
| 29 | 1882  | LGRT-CR     | Log Retention Tier       |
| 30 | 1883  | LGDV-CR     | Log Dashboard Oracle     |

## Files
- `lib/db/src/schema/log-agg.ts` — log_agg_events + log_agg_alerts + log_agg_baselines tables
- `artifacts/api-server/src/routes/log-agg.ts` — all 10 endpoints + 30 receipt types
- `artifacts/guardian-qs/src/pages/LogAggPage.tsx` — 6-tab frontend (Search, AI, Compliance, Anomalies, Alerts, Stats)
- Route mounted in routes/index.ts after piTelemetryRouter; page at /log-agg in App.tsx

## API Endpoints
| Method | Path                        | Inventions                  |
|--------|-----------------------------|-----------------------------|
| POST   | /api/log-agg/ingest         | LGSR/LGES/LGBD/LGMR         |
| GET    | /api/log-agg/search         | LGTF/LGEF/LGPF/LGFS/LGSH   |
| POST   | /api/log-agg/query          | LGAI/LGCA/LGIM              |
| GET    | /api/log-agg/anomalies      | LGML/LGSP                   |
| GET    | /api/log-agg/causal/:id     | LGCX/LGRE                   |
| GET    | /api/log-agg/compliance     | LGCM/LGNE/LGNR/LGCL/LGFR/LGOT |
| GET    | /api/log-agg/stats          | LGDV/LGRT                   |
| GET    | /api/log-agg/alerts         | LGAL                        |
| POST   | /api/log-agg/alerts         | LGAL                        |
| POST   | /api/log-agg/alerts/webhook-test | LGWH                  |
| GET    | /api/log-agg/export/oscal   | LGEX/LGSC/LGSB              |
| POST   | /api/log-agg/replay         | LGRE                        |

## Compliance Mapping
Static COMPLIANCE_MAP covers 10 event types × up to 4 citations each across:
- NERC CIP (CIP-007/CIP-008/CIP-005/CIP-010)
- NRC (10 CFR 73.54)
- CMMC L2 (AU/IA/SI/CM/IR/SC domains)
- FedRAMP (AU-2/AU-3/AU-6/IA-5/SI-3/IR-4/SC-8/SC-13/CA-7)
- IEC 62443 (SR 6.1/SR 6.2/SR 3.1/SR 7.6)
- NIST SP 800-53 (AU-9/SI-4)

## DB Tables (created via ensureTables() on first request)
- `log_agg_events` — main event log with CRTA chain (nodeId, source, eventType, severity, effect[], message, metadata, batchId, crtaHash, prevCrtaHash, ts)
- `log_agg_alerts` — alert rules (name, eventType, severity, effect, nodeId, threshold, windowMin, action, webhookUrl)
- `log_agg_baselines` — per-node anomaly baselines (node_id, event_type, mean_rate, stddev_rate, sample_days)

## Key Implementation Notes
- CRTA chain: each event's hash = sha256("LGES" + nodeId + eventType + message + ts + prevCrtaHash); first event uses "GENESIS" as prevCrtaHash.
- Batch Merkle root: binary tree collapse over batch CRTA hashes (LGMR-CR GP-#1857).
- Anomaly detection: Z-score (z = abs(count - mean) / stddev) per node+eventType per hour; threshold default 2.5σ; requires ≥3 hourly samples.
- AI query: fetch to AI_INTEGRATIONS_OPENAI_BASE_URL with gpt-4o-mini; mode=qa|causal|impact selects system prompt; graceful "AI unavailable" fallback.
- OSCAL export: assessment-results bundle with observations for each event; LGEX-CR receipt in attestations.
- SIEM export: NDJSON in Elastic/Splunk format; each line has guardian_posse.crta_hash field.

**Why:** Compliance auditors at nuclear/OT/federal sites need provable log evidence chains. Standard log aggregators (ELK, Splunk) don't emit CRTA receipts or produce OSCAL bundles. FAM-LAG closes this gap for GP-protected Pi fleets.
