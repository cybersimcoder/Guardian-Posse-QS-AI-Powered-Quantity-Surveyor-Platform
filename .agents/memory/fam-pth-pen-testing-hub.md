---
name: FAM-PTH Pen Testing Hub Sovereignty Suite
description: GP-#1776–#1785; 10-invention hub training tier; AI triage, broadcast, KB aggregation, engagement report; patent GP-NP-65; TOTAL_INVENTIONS=779
---

# FAM-PTH — Pen Testing Hub Sovereignty Suite

**GP numbers:** #1776–#1785 (10 inventions)  
**Patent:** GP-NP-65 (filed pending task completion of #962, #963, #964)  
**TOTAL_INVENTIONS:** 779 (769 prior + 10)  
**Next free:** GP-#1786

## Inventions

| GP-# | Code | Name | Status |
|---|---|---|---|
| GP-#1776 | LNXC-CR | Linux Desktop C2 Agent Receipt | Task #962 in-progress |
| GP-#1777 | MACC-CR | macOS M-series C2 Agent Receipt | Task #962 in-progress |
| GP-#1778 | PTHQ-CR | Hub Command Queue Persistence Receipt | Task #963 in-progress |
| GP-#1779 | PTHN-CR | Hub Node Registry Persistence Receipt | Task #963 in-progress |
| GP-#1780 | SCPB-CR | SpiderClaw Pen Test Bridge Receipt | Task #964 in-progress |
| GP-#1781 | SCRD-CR | SpiderClaw Reverse Dispatch Receipt | Task #964 in-progress |
| GP-#1782 | PTHA-CR | AI Finding Triage Receipt | LIVE |
| GP-#1783 | PTHK-CR | Hub KB Aggregation Receipt | LIVE |
| GP-#1784 | PTHE-CR | Engagement Evidence Report Receipt | LIVE |
| GP-#1785 | PTHL-CR | Hub Multi-Lateral Dispatch Receipt | LIVE |

## API Endpoints Added This Session (training tier)

| Endpoint | Invention | Description |
|---|---|---|
| `POST /api/pentest-pi/findings/ai-triage` | GP-#1782 | LLM analyzes finding → 3 next C2 commands + CVSS + urgency score |
| `GET /api/pentest-pi/kb/hub-summary` | GP-#1783 | Cross-engagement KB aggregation + tag frequency map |
| `GET /api/pentest-pi/engagement/report?engagementId=X` | GP-#1784 | Full engagement report from nodes/commands/KB/scopes |
| `POST /api/pentest-pi/c2/broadcast` | GP-#1785 | Fan-out same command to all online nodes simultaneously |

## UI Panels Added to PentestHub.tsx

- **AI Finding Triage panel** (violet) — paste finding title+severity → Run AI Triage → 3 one-click dispatch suggestions
- **Broadcast to All Nodes panel** (cyan) — pick command → Broadcast to N Online Nodes → PTHL-CR receipt
- **GP Invention Inventory** (full-width) — all 20 inventions (#1766–#1785) as live/building/planned badges with progress bar

## Architecture Notes

- AI triage uses `openai/gpt-4o-mini` via `AI_INTEGRATIONS_OPENAI_BASE_URL`; graceful rule-based fallback when key absent
- Broadcast requires at least one node registered via `POST /api/pentest-pi/node/checkin`; returns 404 if none online
- All four new receipt builders in `artifacts/api-server/src/services/pentestPiReceipts.ts` (end of file)

## FAM-PTI — Pen Testing Intelligence Suite (GP-#1786–#1795, GP-NP-66)

**TOTAL_INVENTIONS after PTI:** 789  
**Next free:** GP-#1796

| GP-# | Code | Name | Status |
|---|---|---|---|
| GP-#1786 | PTIC-CR | Campaign Chain Receipt | LIVE |
| GP-#1787 | PTIT-CR | Intelligence Timeline Receipt | QUEUED |
| GP-#1788 | PTIV-CR | Vulnerability Correlation Receipt | QUEUED |
| GP-#1789 | PTIA-CR | Attack Surface Map Receipt | LIVE |
| GP-#1790 | PTIM-CR | Multi-Vector Risk Score Receipt | QUEUED |
| GP-#1791 | PTIP-CR | Playbook Execution Receipt | LIVE |
| GP-#1792 | PTIS-CR | Sovereign Evidence Export Receipt | QUEUED |
| GP-#1793 | PTIN-CR | Node Isolation Receipt | LIVE |
| GP-#1794 | PTIX-CR | Cross-Engagement Learning Receipt | QUEUED |
| GP-#1795 | PTIF-CR | Federated Hub Receipt | QUEUED |

### FAM-PTI API Endpoints

| Endpoint | Invention | Description |
|---|---|---|
| `GET /api/pentest-pi/playbook/library` | GP-#1791 | List 5 built-in playbooks (WiFi Recon, LAN Survey, Quick Health, HAK5 Deploy, Full Recon) |
| `POST /api/pentest-pi/playbook/run` | GP-#1791 | Execute named playbook → queues all commands + PTIP-CR |
| `GET /api/pentest-pi/engagement/surface-map` | GP-#1789 | Aggregate scan results into attack surface map → PTIA-CR |
| `POST /api/pentest-pi/campaign/create` | GP-#1786 | Create Merkle-chained campaign from engagement IDs → PTIC-CR |
| `POST /api/pentest-pi/node/isolate` | GP-#1793 | Remote kill pending C2 + block new commands (duration optional) → PTIN-CR |

### Built-in Playbooks

- `wifi-recon`: wifi_scan → pineapple_scan → arp_harvest
- `lan-survey`: arp_harvest → nmap_scan → hak5_status
- `quick-health`: status_check → hak5_status
- `hak5-deploy`: hak5_status → bunny_run → sharkjack_capture
- `full-recon`: arp_harvest → nmap_scan → wifi_scan → l2_harvest → hak5_status

### Hub UI Panels (PentestHub.tsx)

Full panel stack (bottom of page):
1. AI Finding Triage (violet) — PTHA-CR GP-#1782
2. Broadcast to All Nodes (cyan) — PTHL-CR GP-#1785
3. Playbook Library (amber) — PTIP-CR GP-#1791
4. GP Invention Inventory (full-width, 30 entries, 3 families grouped) — GP-NP-64/65/66

**Why:** User said "I see this hub as super valuable so let's train it that way" — training means AI assistance, multi-node dispatch, named playbooks, and a permanent inventory that grows with each follow-up task completion.
