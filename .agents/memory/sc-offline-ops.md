---
name: SpiderClaw Offline Business Ops — Agentic Automation Hub
description: Offline-first N8N-style workflow automation on a Pi. Local Ollama offline; Zapier + GP MCP online. Passive network security scan with human-approval-only remediation.
---

## What was built

### API Route: `artifacts/api-server/src/routes/sc-offline-ops.ts`
Mounted at `/api/spiderclaw/offline-ops/*` via the existing `router.use("/spiderclaw", scOfflineOpsRouter)` in `routes/index.ts`.

**DB tables (auto-created on first request):**
- `offline_ops_tasks` — task queue; status: queued / pending_approval / queued_online_only / running / done / failed / rejected
- `offline_ops_workflows` — N8N-style workflow definitions (trigger + steps JSONB)
- `network_scan_findings` — passive ARP + TCP-connect probe results; status: pending / approved_fix / ignored / mitigated
- `zapier_webhook_configs` — named Zapier webhook registry with event_type mapping

**Online/Offline detection:** 3-second HEAD to `https://gpcybersecurity.com/api/healthz`. All Zapier + MCP routes degrade gracefully: offline tasks are inserted with `status='queued_online_only'` and flushed when connectivity restores.

**Five default workflows seeded on first use:**
1. Network Security Baseline Scan (trigger: online_restore)
2. Daily Compliance Briefing (trigger: schedule 08:00)
3. New Device Quarantine Check (trigger: network_event)
4. Zapier Inbound → Local Task (trigger: zapier_inbound)
5. MCP Tool Execution (trigger: manual, with local AI fallback)

**Network scan design:**
- Reads `/proc/net/arp` passively (Linux/Pi only; returns empty array on non-Linux)
- TCP SYN connect probe on 8 known-risky ports (23 Telnet, 21 FTP, 80 HTTP, 8080 HTTP-alt, 445 SMB, 3389 RDP, 5900 VNC, 161 SNMP)
- No data ever sent beyond the TCP SYN; no network changes made
- Every finding queued for human approval; no auto-remediation

**Zapier trigger:** POST to registered webhook URL with `Authorization: Bearer MARKETING_API_KEY`.
**MCP invoke:** POST to `https://gpcybersecurity.com/api/mcp/invoke` with same Bearer.

### Frontend: `artifacts/guardian-qs/src/pages/SpiderclawOfflineOps.tsx`
- Route: `/spiderclaw-offline-ops`
- Sidebar: "Offline Business Ops" under Pi Deployment section
- Online/Offline banner auto-updates every 20s
- 4 tabs: Overview | Workflows | Network Security | Approvals
- Overview: mode cards (Local AI / Zapier / GP MCP), Zapier hook registry, recent tasks
- Workflows: N8N-style cards with step pipeline visualization, toggle active, run button
- Network: findings by severity, passive-scan note, approve/ignore per finding
- Approvals: unified queue for both pending tasks + pending findings

## Key design rules
- **Why:** Pi plugs into any network; must work without internet; nothing on the network changes without a human approving it first.
- **Offline-first:** every route checks connectivity before attempting Zapier/MCP; failed online calls queue to DB.
- **Network security is passive:** ARP table read + TCP SYN probe only; never ARP poisons, never sends packets beyond SYN, never modifies firewall rules.
- **Human approval gate:** task_type in [network_change, firewall, device_block] automatically sets requires_approval=true; all network findings start status=pending.
- **MARKETING_API_KEY** is the single Bearer token for both Zapier outbound and GP MCP.
