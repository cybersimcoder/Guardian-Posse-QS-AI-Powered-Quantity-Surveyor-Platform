---
name: FAM-LSOA Local Sovereign Operator Agent
description: GP-#2250–#2259; 10-module local desktop agent — local models, M365, Zapier, MCP, inside-LAN Pi scanner, CRTA attestation on every action; GP-NP-134 preparing.
---

## FAM-LSOA — Local Sovereign Operator Agent

**GP Numbers:** GP-#2250 – GP-#2259  
**Patent application:** GP-NP-134 · preparing (concept date 2026-08-15)  
**Page:** `/sovereign-desktop-agent` in guardian-qs  
**File:** `artifacts/guardian-qs/src/pages/SovereignDesktopAgent.tsx`  
**Nav:** ⌘ Command → Operations → "Sovereign Desktop Agent"  
**Status:** Concept · Early Access Q4 2026

## The Core Insight (patentable differentiator)
Two-perspective Pi network security:
- Cloud Hub sees Pi fleet from **outside** the LAN (what devices expose to internet)
- Desktop Agent sees the same fleet from **inside** the LAN (ARP, LAN-side ports, subnet traffic)
- Cross-referencing both views catches threats neither can see alone

## 10 Modules
| Code    | GP#    | Title                           |
|---------|--------|---------------------------------|
| LSOAL   | #2250  | Local AI Engine (Ollama/LM Studio/GPT4All; cloud opt-in only) |
| LSOAM   | #2251  | Microsoft 365 Sovereignty (Graph API, delegated consent; Outlook/Teams/SharePoint/OneDrive/Calendar) |
| LSOAZ   | #2252  | Zapier Automation Relay (natural language → Zap creation; trigger/monitor existing Zaps) |
| LSOAC   | #2253  | MCP Command Bridge (local MCP server + client; mDNS autodiscovery; confirmation gate on destructive tools) |
| LSOAP   | #2254  | Pi Network Scanner — Inside View (LAN-side ARP + mDNS; inside port fingerprint; cross-ref with Hub outside view; rogue device flagging) |
| LSOAG   | #2255  | Local Machine Governance (filesystem read/write; process monitor; clipboard; script runner; every action confirmed then CRTA-sealed) |
| LSOAUI  | #2256  | Sovereign Desktop Console (Electron/Tauri; pinnable sidebar; tool execution visualizer; local model status) |
| LSOAD   | #2257  | Attestation & Audit Chain (pre-execution CRTA seal; sha256 chain links; NIST SP 800-53 AU export) |
| LSOAR   | #2258  | GP Platform Relay Bridge (Pi scan → Hub merges inside+outside; audit receipts → compliance vault; dormant by default) |
| LSOAQ   | #2259  | Agent Qualification Receipt (model provenance + hash at startup; tool catalog snapshot; MCP server fingerprints; M365 permission scope; CRTA-signed on every update) |

**Why:** Local models is what the market wants. The two-perspective Pi security model is a genuine architectural novelty — no existing desktop agent combines inside-LAN network sovereignty with CRTA-attested action trails and cloud hub cross-reference.

**How to apply:** Next free GP# after this family is GP-#2260. Patent spec should emphasize the inside/outside cross-reference claim and the pre-execution attestation chain as the core claims.
