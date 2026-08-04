---
name: FAM-PTH Pen Testing Hub Sovereignty Suite + FAM-PTI Intelligence Suite
description: GP-#1776–#1795; 20-invention hub+intelligence stack; all 30 pen testing inventions LIVE; patent GP-NP-65/66 filed; TOTAL_INVENTIONS=795
---

# FAM-PTH — Pen Testing Hub Sovereignty Suite (GP-#1776–#1785)

**GP numbers:** #1776–#1785 (10 inventions)  
**Patent:** GP-NP-65  
**TOTAL_INVENTIONS after PTH:** 779  

| GP-# | Code | Name | Status |
|---|---|---|---|
| GP-#1776 | LNXC-CR | Linux Desktop C2 Agent Receipt | LIVE |
| GP-#1777 | MACC-CR | macOS M-series C2 Agent Receipt | LIVE |
| GP-#1778 | PTHQ-CR | Hub Command Queue Persistence Receipt | LIVE (task agents) |
| GP-#1779 | PTHN-CR | Hub Node Registry Persistence Receipt | LIVE (task agents) |
| GP-#1780 | SCPB-CR | SpiderClaw Pen Test Bridge Receipt | LIVE (task agents) |
| GP-#1781 | SCRD-CR | SpiderClaw Reverse Dispatch Receipt | LIVE (task agents) |
| GP-#1782 | PTHA-CR | AI Finding Triage Receipt | LIVE |
| GP-#1783 | PTHK-CR | Hub KB Aggregation Receipt | LIVE |
| GP-#1784 | PTHE-CR | Engagement Evidence Report Receipt | LIVE |
| GP-#1785 | PTHL-CR | Hub Multi-Lateral Dispatch Receipt | LIVE |

## API Endpoints (FAM-PTH)

| Endpoint | Invention |
|---|---|
| `POST /api/pentest-pi/findings/ai-triage` | GP-#1782 |
| `GET /api/pentest-pi/kb/hub-summary` | GP-#1783 |
| `GET /api/pentest-pi/engagement/report` | GP-#1784 |
| `POST /api/pentest-pi/c2/broadcast` | GP-#1785 |

## Architecture Notes

- AI triage uses `openai/gpt-4o-mini` via `AI_INTEGRATIONS_OPENAI_BASE_URL`; graceful rule-based fallback when key absent
- Broadcast requires at least one node registered via `POST /api/pentest-pi/node/checkin`
- `POST /node/checkin` is intentionally public (no requirePentestKey) — agents must register BEFORE they have a key configured

---

# FAM-PTI — Pen Testing Intelligence Suite (GP-#1786–#1795, GP-NP-66)

**GP numbers:** #1786–#1795 (10 inventions)  
**Patent:** GP-NP-66  
**TOTAL_INVENTIONS after PTI:** 795  
**Next free:** GP-#1796

| GP-# | Code | Name | Status |
|---|---|---|---|
| GP-#1786 | PTIC-CR | Campaign Chain Receipt | LIVE |
| GP-#1787 | PTIT-CR | Intelligence Timeline Receipt | LIVE |
| GP-#1788 | PTIV-CR | Vulnerability Correlation Receipt | LIVE |
| GP-#1789 | PTIA-CR | Attack Surface Map Receipt | LIVE |
| GP-#1790 | PTIM-CR | Multi-Vector Risk Score Receipt | LIVE |
| GP-#1791 | PTIP-CR | Playbook Execution Receipt | LIVE |
| GP-#1792 | PTIS-CR | Sovereign Evidence Export Receipt | LIVE |
| GP-#1793 | PTIN-CR | Node Isolation Receipt | LIVE |
| GP-#1794 | PTIX-CR | Cross-Engagement Learning Receipt | LIVE |
| GP-#1795 | PTIF-CR | Federated Hub Receipt | LIVE |

## API Endpoints (FAM-PTI)

| Endpoint | Invention | Description |
|---|---|---|
| `GET /api/pentest-pi/playbook/library` | GP-#1791 | 5 built-in playbooks |
| `POST /api/pentest-pi/playbook/run` | GP-#1791 | Execute named playbook → PTIP-CR |
| `GET /api/pentest-pi/engagement/surface-map` | GP-#1789 | Attack surface map → PTIA-CR |
| `POST /api/pentest-pi/campaign/create` | GP-#1786 | Merkle-chained campaign → PTIC-CR |
| `POST /api/pentest-pi/node/isolate` | GP-#1793 | Remote node kill → PTIN-CR |
| `GET /api/pentest-pi/intelligence/timeline` | GP-#1787 | Ordered deduped finding feed → PTIT-CR |
| `POST /api/pentest-pi/vulnerability/correlate` | GP-#1788 | CVE/CWE cross-node clusters → PTIV-CR |
| `POST /api/pentest-pi/risk/score` | GP-#1790 | Weighted CVSS composite → PTIM-CR |
| `POST /api/pentest-pi/evidence/export` | GP-#1792 | Signed manifest of all receipts → PTIS-CR |
| `POST /api/pentest-pi/learning/cross-engage` | GP-#1794 | Pattern extraction across campaigns → PTIX-CR |
| `POST /api/pentest-pi/hub/federate` | GP-#1795 | Signed bundle → peer hub → PTIF-CR |
| `POST /api/pentest-pi/hub/receive` | — | Peer ingestion (validates PTIF bundle hash) |
| `POST /api/pentest-pi/verigate/submit` | GP-#1774 | Push evidence bundle to VeriGate → VGPT-CR |

## Built-in Playbooks

- `wifi-recon`: wifi_scan → pineapple_scan → arp_harvest
- `lan-survey`: arp_harvest → nmap_scan → hak5_status
- `quick-health`: status_check → hak5_status
- `hak5-deploy`: hak5_status → bunny_run → sharkjack_capture
- `full-recon`: arp_harvest → nmap_scan → wifi_scan → l2_harvest → hak5_status

## Bridge Connections

- **VeriGate bridge** (`/verigate/submit`): pulls all findings for an engagement, computes severity, mints VGPT-CR, returns evidenceHash to anchor at /verigate
- **Federated hub** (`/hub/federate` + `/hub/receive`): HMAC-signed bundle exchange; peer validates X-GP-Bundle-Hash header; ingests findings + KB entries
- **SpiderClaw bridge**: findings fan out to SpiderClaw C2 via `pushFinding()` on every `/findings/ingest` call — live at `/neurpac/c2/pentest/findings`

## Hub UI Panels (PentestHub.tsx)

Full panel stack:
1. AI Finding Triage (violet) — PTHA-CR GP-#1782
2. Broadcast to All Nodes (cyan) — PTHL-CR GP-#1785
3. Playbook Library (amber) — PTIP-CR GP-#1791
4. GP Invention Inventory (full-width, 30 entries, 3 families, all LIVE) — GP-NP-64/65/66

**Why:** User said "I see this hub as super valuable so let's train it that way" — all 30 inventions now have live endpoints, receipts, and chain anchors.
